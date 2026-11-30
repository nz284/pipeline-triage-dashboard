from django.core.management import call_command
from rest_framework.test import APITestCase

from .models import Build, LogLine


class TriageApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)
        cls.build = Build.objects.get(title="Integration tests time out")
        cls.step = cls.build.steps.get(name="Test")

    def test_build_list_filters_and_paginates(self):
        response = self.client.get("/api/builds/", {"status": "failed", "branch": "main", "q": "API CI"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total"], 2)
        self.assertTrue(all(item["status"] == "failed" for item in response.data["items"]))
        first = self.client.get("/api/builds/").data
        second = self.client.get("/api/builds/", {"page": 2}).data
        self.assertEqual(first["total"], 12)
        self.assertEqual(len(first["items"]), 8)
        self.assertEqual(len(second["items"]), 4)
        self.assertEqual(self.client.get("/api/builds/", {"page": 0}).status_code, 400)

    def test_log_search_and_direct_line_link(self):
        url = f"/api/builds/{self.build.id}/steps/{self.step.id}/logs/"
        results = self.client.get(url, {"q": "timeout"}).data
        self.assertEqual([line["number"] for line in results["items"]], [43])
        response = self.client.get(url, {"line": 43})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["page"], 2)
        self.assertIn(43, [line["number"] for line in response.data["items"]])
        self.assertEqual(self.client.get(url, {"line": 999}).status_code, 404)
        different_build = Build.objects.exclude(pk=self.build.pk).first()
        wrong_url = f"/api/builds/{different_build.id}/steps/{self.step.id}/logs/"
        self.assertEqual(self.client.get(wrong_url).status_code, 404)

    def test_note_and_status_persist_after_seeding_again(self):
        url = f"/api/builds/{self.build.id}/"
        self.assertEqual(self.client.post(url + "notes/", {"body": "  "}, format="json").status_code, 400)
        response = self.client.post(url + "notes/", {"body": "Inspect database startup time."}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.client.patch(url, {"triage_status": "investigating"}, format="json").status_code, 200)
        call_command("seed_demo", verbosity=0)
        self.assertEqual(Build.objects.count(), 12)
        self.assertEqual(LogLine.objects.filter(step=self.step).count(), 45)
        self.assertEqual(self.client.get(url).data["triage_status"], "investigating")
        notes = self.client.get(url + "notes/").data
        self.assertEqual(notes["items"][0]["body"], "Inspect database startup time.")
