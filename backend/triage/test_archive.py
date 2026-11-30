from io import StringIO
from unittest import skipUnless
from unittest.mock import patch
from uuid import uuid4

from django.conf import settings
from django.core.management import call_command
from django.test import override_settings
from rest_framework.test import APITestCase

from . import archive
from .models import Build, GitHubRun
from .test_analysis import AGENT_PAYLOAD, ANALYSIS_ID, FIXTURE_TOKEN, REPOSITORY, RUN_ATTEMPT, RUN_ID


@skipUnless(settings.TRIAGE_MONGO_URL, "MongoDB is required for archive integration tests")
class ArchiveTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", stdout=StringIO())
        cls.build = Build.objects.get(title="Integration tests time out")

    def setUp(self):
        database = "test_triage_history_" + uuid4().hex
        self.enterContext(override_settings(TRIAGE_MONGO_DATABASE=database))
        client = archive.collection().database.client
        self.addCleanup(client.close)
        self.addCleanup(client.drop_database, database)
        self.analysis_url = f"/api/builds/{self.build.id}/analysis/"

    def test_demo_report_is_indexed_then_reopens_with_review(self):
        response = self.client.post(self.analysis_url)
        self.assertEqual(response.status_code, 200)
        report_id = response.data["archive_id"]
        path = f"/api/analysis-history/{report_id}/"
        history = self.client.get("/api/analysis-history/", {"q": "CheckoutFlowTest", "mode": "demo"}).data
        self.assertEqual([report["id"] for report in history["items"]], [report_id])
        self.assertNotIn("evidence", history["items"][0]["analysis"])
        self.assertEqual(self.client.get("/api/analysis-history/", {"mode": "agent"}).data["total"], 0)
        self.assertEqual(self.client.get("/api/analysis-history/", {"q": "nonexistent-signature"}).data["total"], 0)
        self.assertEqual(self.client.get(path).data["analysis"]["evidence"][0]["line"], 43)

        feedback = {"verdict": "needs_review", "note": "Check the service startup logs."}
        self.assertEqual(self.client.put(path + "feedback/", feedback, format="json").status_code, 200)
        self.assertEqual(self.client.put(path + "feedback/", {"verdict": "unknown"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(self.analysis_url).data["archive_id"], report_id)
        self.assertEqual(self.client.get(self.analysis_url).data["archive_id"], report_id)
        self.assertEqual(self.client.get(path).data["feedback"]["note"], feedback["note"])
        self.assertEqual(self.client.get("/api/analysis-history/").data["total"], 1)

    @override_settings(CI_AGENT_URL="http://agent:8090", CI_AGENT_API_TOKEN=FIXTURE_TOKEN, CI_AGENT_REPOSITORY=REPOSITORY)
    @patch("triage.agent_client.request_object")
    def test_completed_live_report_is_readable_with_the_agent_unavailable(self, remote):
        GitHubRun.objects.create(
            build=self.build, repository=REPOSITORY, run_id=RUN_ID, run_attempt=RUN_ATTEMPT, analysis_id=ANALYSIS_ID,
        )
        remote.return_value = {
            **AGENT_PAYLOAD, "status": "COMPLETED",
            "report": {
                "category": "TEST", "certainty": "SUPPORTED", "summary": "Payment test failed.",
                "evidenceIds": ["E3"], "recommendations": ["Check the test environment."],
            },
            "evidence": [{"id": "E3", "kind": "log", "location": "job:1", "data": {"text": "L17: connection refused"}}],
        }
        result = self.client.get(self.analysis_url)
        self.assertEqual(result.status_code, 200)
        report_id = result.data["archive_id"]
        with override_settings(CI_AGENT_URL=""):
            saved = self.client.get(self.analysis_url)
            self.assertEqual(saved.data["archive_id"], report_id)
            self.assertEqual(saved.data["report"]["summary"], "Payment test failed.")
        self.assertEqual(remote.call_count, 1)
        entry = self.client.get("/api/analysis-history/", {"q": "refused", "mode": "agent"}).data
        self.assertEqual(entry["items"][0]["id"], report_id)

    def test_report_still_loads_when_the_archive_is_disabled(self):
        with override_settings(TRIAGE_MONGO_URL=""):
            diagnosis = self.client.post(self.analysis_url)
            self.assertEqual(diagnosis.data["status"], "COMPLETED")
            self.assertFalse(diagnosis.data["archive_available"])
            self.assertEqual(self.client.get("/api/analysis-history/").status_code, 503)
