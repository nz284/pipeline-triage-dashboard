from io import StringIO
from unittest.mock import patch

from django.core.management import call_command, CommandError
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import Build, BuildStatus, GitHubRun, LogLine


REPOSITORY = "nz284/pipeline-triage-dashboard"
ANALYSIS_ID = "9d290637-c6d5-41d2-b690-1bce109b1494"
RUN_ID = 47353628862
RUN_ATTEMPT = 2
FIXTURE_TOKEN = "fixture-agent-access-token-longer-than-32"
RUN_ATTEMPT_PAYLOAD = {
    "repository": {"full_name": REPOSITORY},
    "id": RUN_ID,
    "run_attempt": RUN_ATTEMPT,
    "status": "completed",
    "conclusion": "failure",
    "run_started_at": "2026-11-29T14:00:00Z",
    "head_sha": "a" * 40,
    "head_branch": "main",
    "display_title": "Failed test fixture",
}
AGENT_PAYLOAD = {
    "id": ANALYSIS_ID, "repository": REPOSITORY, "runId": RUN_ID, "runAttempt": RUN_ATTEMPT,
    "status": "PENDING", "report": None, "evidence": None, "errorCode": None,
}


@override_settings(CI_AGENT_URL="http://agent:8090", CI_AGENT_API_TOKEN=FIXTURE_TOKEN, CI_AGENT_REPOSITORY=REPOSITORY, CI_AGENT_GITHUB_TOKEN="", TRIAGE_MONGO_URL="")
class BuildAnalysisTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", stdout=StringIO())
        cls.demo = Build.objects.get(title="Integration tests time out")

    def import_run(self):
        output = StringIO()
        call_command("import_github_run", RUN_ID, attempt=RUN_ATTEMPT, stdout=output)
        return output.getvalue()

    def test_sample_report_cites_an_actual_dashboard_log_line(self):
        url = f"/api/builds/{self.demo.id}/analysis/"
        self.assertEqual(self.client.get(url).data, {"mode": "demo", "status": "NOT_STARTED"})
        response = self.client.post(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["mode"], "demo")
        evidence = response.data["evidence"][0]
        line = LogLine.objects.get(step_id=evidence["step_id"], number=evidence["line"])
        self.assertEqual(line.step.build_id, self.demo.id)
        self.assertEqual(line.text, evidence["data"]["text"])

    @patch("triage.agent_client.request_object", return_value=RUN_ATTEMPT_PAYLOAD)
    def test_import_is_idempotent_and_rejects_a_successful_run(self, remote):
        self.assertIn("Imported:", self.import_run())
        self.assertIn("Already imported:", self.import_run())
        remote.assert_called_with(
            f"https://api.github.com/repos/{REPOSITORY}/actions/runs/{RUN_ID}/attempts/{RUN_ATTEMPT}", "",
        )
        linked = GitHubRun.objects.get()
        self.assertEqual(Build.objects.filter(title="Failed test fixture", status=BuildStatus.FAILED).count(), 1)
        detail = self.client.get(f"/api/builds/{linked.build_id}/").data
        self.assertEqual(detail["github_run_url"], linked.url)
        remote.return_value = {**RUN_ATTEMPT_PAYLOAD, "conclusion": "success"}
        with self.assertRaisesMessage(CommandError, "completed GitHub Actions attempt that failed"):
            self.import_run()

    @patch("triage.agent_client.request_object")
    def test_submits_and_reloads_the_same_analysis_with_cited_evidence(self, remote):
        remote.return_value = RUN_ATTEMPT_PAYLOAD
        self.import_run()
        linked = GitHubRun.objects.get()
        url = f"/api/builds/{linked.build_id}/analysis/"
        self.assertEqual(self.client.get(url).data["status"], "NOT_STARTED")
        remote.return_value = AGENT_PAYLOAD
        response = self.client.post(url)
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.data["mode"], "agent")
        remote.assert_called_with("http://agent:8090/api/analyses", FIXTURE_TOKEN, {
            "repository": REPOSITORY, "runId": RUN_ID, "runAttempt": RUN_ATTEMPT,
        })
        linked.refresh_from_db()
        self.assertEqual(str(linked.analysis_id), ANALYSIS_ID)

        report = {
            "category": "TEST", "certainty": "SUPPORTED", "summary": "A test timed out.",
            "evidenceIds": ["E3"], "recommendations": ["Check the database."],
        }
        evidence = {"id": "E3", "kind": "log", "location": "job:41", "data": {"text": "L20: ERROR timeout\n"}}
        remote.return_value = {**AGENT_PAYLOAD, "status": "COMPLETED", "report": report, "evidence": [evidence]}
        result = self.client.get(url)
        self.assertEqual(result.data["report"], report)
        self.assertEqual(result.data["evidence"], [evidence])
        remote.assert_called_with(f"http://agent:8090/api/analyses/{ANALYSIS_ID}", FIXTURE_TOKEN, None)

    @patch("triage.agent_client.request_object")
    def test_does_not_store_an_analysis_for_a_different_attempt(self, remote):
        remote.return_value = RUN_ATTEMPT_PAYLOAD
        self.import_run()
        linked = GitHubRun.objects.get()
        remote.return_value = {**AGENT_PAYLOAD, "runAttempt": RUN_ATTEMPT + 1}
        response = self.client.post(f"/api/builds/{linked.build_id}/analysis/")
        self.assertEqual(response.status_code, 502)
        linked.refresh_from_db()
        self.assertIsNone(linked.analysis_id)
