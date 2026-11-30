from django.conf import settings
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from . import archive
from .agent_client import ProviderError, configured_agent_origin, request_analysis
from .models import Build, BuildStatus, GitHubRun, LogLine


DEMO_ERROR = "ERROR CheckoutFlowTest: database connection timeout after 5000ms"


class BuildAnalysis(APIView):
    def get(self, request, build_id):
        return self.analysis(build_id, submit=False)

    def post(self, request, build_id):
        return self.analysis(build_id, submit=True)

    def analysis(self, build_id, submit):
        build = get_object_or_404(Build.objects.select_related("github_run"), pk=build_id)
        if build.status != BuildStatus.FAILED:
            return unavailable("Analysis is available for failed builds.", submit)
        try:
            saved = archive.snapshot(build)
        except archive.ARCHIVE_ERRORS:
            saved = None
        if saved:
            return Response({**saved["analysis"], "archive_id": saved["id"]})
        run = getattr(build, "github_run", None)
        if not run:
            return demo_analysis(build, submit)

        origin = configured_agent_origin()
        if not origin or settings.CI_AGENT_REPOSITORY != run.repository:
            return unavailable("Configure the CI agent for this repository to analyze this run attempt.", submit)
        if not submit and run.analysis_id is None:
            return Response({"mode": "agent", "status": "NOT_STARTED"})
        try:
            analysis_id, result = request_analysis(origin, run, submit=submit)
        except ProviderError as error:
            return Response({"detail": str(error)}, status=502)
        if submit:
            GitHubRun.objects.filter(pk=run.pk).update(analysis_id=analysis_id)
        if result["status"] == "COMPLETED":
            return archive_response(build, run, result)
        return Response(result, status=202 if submit and result["status"] in {"PENDING", "RUNNING"} else 200)


def archive_response(build, run, analysis):
    try:
        saved = archive.store_report(build, run, analysis)
    except archive.ARCHIVE_ERRORS:
        return Response({**analysis, "archive_available": False})
    return Response({**saved["analysis"], "archive_id": saved["id"]})


def unavailable(message, submit):
    if submit:
        return Response({"detail": message}, status=409)
    return Response({"mode": "unavailable", "status": "NOT_STARTED", "detail": message})


def demo_analysis(build, submit):
    line = LogLine.objects.filter(step__build=build, step__status=BuildStatus.FAILED, text=DEMO_ERROR).first()
    if not line:
        return unavailable("No GitHub run is linked to this build.", submit)
    if not submit:
        return Response({"mode": "demo", "status": "NOT_STARTED"})
    return archive_response(build, None, {
        "mode": "demo",
        "status": "COMPLETED",
        "report": {
            "category": "TEST",
            "certainty": "POSSIBLE",
            "summary": "CheckoutFlowTest timed out connecting to the database. The log shows the timeout, but the database's underlying failure needs confirmation.",
            "evidenceIds": ["E1"],
            "recommendations": [
                "Check the database service health and connectivity before the integration suite starts.",
                "Verify the test connection settings, then rerun the failed test.",
            ],
        },
        "evidence": [{
            "id": "E1",
            "kind": "log",
            "location": f"Test, line {line.number}",
            "data": {"text": line.text, "truncated": False},
            "step_id": line.step_id,
            "line": line.number,
        }],
        "error_code": None,
    })
