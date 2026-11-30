from datetime import timedelta
from hashlib import sha1

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from triage.models import Build, BuildStatus, LogLine, Step

RUNS = [
    ("Integration tests time out", "API CI", "api-gateway", "main", "maya", BuildStatus.FAILED),
    ("Update production release notes", "Release", "platform", "release/1.8", "kai", BuildStatus.PASSED),
    ("Verify retry policy changes", "API CI", "api-gateway", "feature/retries", "alex", BuildStatus.RUNNING),
    ("Fix usage chart layout", "Web CI", "control-panel", "main", "jules", BuildStatus.PASSED),
    ("Rebuild authentication client", "Web CI", "control-panel", "feature/auth", "devon", BuildStatus.FAILED),
    ("Deploy staging configuration", "Release", "platform", "main", "kai", BuildStatus.PASSED),
    ("Run dependency update checks", "API CI", "api-gateway", "main", "alex", BuildStatus.PASSED),
    ("Add pagination contract checks", "API CI", "api-gateway", "main", "maya", BuildStatus.FAILED),
    ("Refresh accessibility snapshots", "Web CI", "control-panel", "main", "jules", BuildStatus.PASSED),
    ("Cut release candidate", "Release", "platform", "release/1.8", "kai", BuildStatus.PASSED),
    ("Verify idle connection cleanup", "API CI", "api-gateway", "feature/retries", "alex", BuildStatus.FAILED),
    ("Run nightly API smoke tests", "API CI", "api-gateway", "main", "maya", BuildStatus.PASSED),
]

FAILING_LOG = [
    "INFO Starting integration suite",
    "INFO Services started",
    *[f"PASS integration_case_{case:02d}" for case in range(1, 39)],
    "INFO Running CheckoutFlowTest",
    "WARN Database health check retry (1/3)",
    "ERROR CheckoutFlowTest: database connection timeout after 5000ms",
    "ERROR Expected response status 200, received 503",
    "FAIL 1 failed, 38 passed",
]


class Command(BaseCommand):
    help = "Insert reproducible example builds without overwriting investigation notes."

    @transaction.atomic
    def handle(self, *args, **options):
        now = timezone.now()
        for index in reversed(range(len(RUNS))):
            title, workflow, repository, branch, author, status = RUNS[index]
            build, created = Build.objects.get_or_create(
                commit_sha=sha1(f"build-triage-demo-{index}".encode()).hexdigest(),
                defaults={
                    "title": title, "workflow": workflow, "repository": repository,
                    "branch": branch, "author": author, "status": status,
                    "started_at": now - timedelta(minutes=index * 37 + 8),
                    "duration_seconds": None if status == BuildStatus.RUNNING else 118 + index * 13,
                },
            )
            if created:
                self.create_steps(build)
        self.stdout.write(self.style.SUCCESS("Demo builds are available."))

    def create_steps(self, build):
        test_status = build.status
        deploy_status = BuildStatus.PASSED if test_status == BuildStatus.PASSED else BuildStatus.SKIPPED
        steps = (
            ("Build", BuildStatus.PASSED, 47, ["INFO Installing dependencies", "INFO Compiling application", "PASS Build complete"]),
            ("Test", test_status, None if test_status == BuildStatus.RUNNING else 69, self.test_log(test_status)),
            ("Deploy", deploy_status, 21 if deploy_status == BuildStatus.PASSED else None,
             ["INFO Publishing artifact", "PASS Deployment complete"] if deploy_status == BuildStatus.PASSED else []),
        )
        for position, (name, status, elapsed, lines) in enumerate(steps, start=1):
            step = Step.objects.create(build=build, position=position, name=name, status=status, duration_seconds=elapsed)
            LogLine.objects.bulk_create(
                [LogLine(step=step, number=number, text=text) for number, text in enumerate(lines, start=1)]
            )

    def test_log(self, status):
        if status == BuildStatus.FAILED:
            return FAILING_LOG
        if status == BuildStatus.RUNNING:
            return ["INFO Starting integration suite", "RUN CheckoutFlowTest"]
        return ["INFO Starting integration suite", "PASS CheckoutFlowTest", "PASS 39 tests completed"]
