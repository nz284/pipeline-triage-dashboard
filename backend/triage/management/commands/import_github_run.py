import re

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils.dateparse import parse_datetime

from triage.agent_client import ProviderError, github_attempt
from triage.models import Build, BuildStatus, GitHubRun


class Command(BaseCommand):
    help = "Import a completed failed GitHub Actions attempt for live CI agent analysis."

    def add_arguments(self, parser):
        parser.add_argument("run_id", type=int)
        parser.add_argument("--attempt", type=int, default=1)

    def handle(self, *args, **options):
        repository = settings.CI_AGENT_REPOSITORY
        run_id = options["run_id"]
        attempt = options["attempt"]
        try:
            data = github_attempt(repository, run_id, attempt)
            fields = build_fields(data, repository, run_id)
        except ProviderError as error:
            raise CommandError(str(error)) from None

        linked, created = GitHubRun.objects.get_or_create(
            repository=repository,
            run_id=run_id,
            run_attempt=attempt,
            defaults={"build": lambda: Build.objects.create(**fields)},
        )
        label = "Imported" if created else "Already imported"
        self.stdout.write(self.style.SUCCESS(f"{label}: /builds/{linked.build_id}"))


def build_fields(data, repository, run_id):
    timestamp = data.get("run_started_at") or data.get("created_at")
    try:
        started_at = parse_datetime(timestamp) if isinstance(timestamp, str) else None
    except ValueError:
        started_at = None
    sha = data.get("head_sha")
    if started_at is None or started_at.utcoffset() is None:
        raise ProviderError("GitHub did not return a timezone-aware run timestamp.")
    if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise ProviderError("GitHub did not return usable run metadata.")
    actor = data.get("actor")
    return {
        "workflow": short_text(data.get("name"), "GitHub Actions", 100),
        "title": short_text(data.get("display_title"), f"GitHub Actions run {run_id}", 180),
        "repository": repository,
        "branch": short_text(data.get("head_branch"), "detached", 100),
        "commit_sha": sha,
        "author": short_text(actor.get("login") if isinstance(actor, dict) else None, "GitHub Actions", 80),
        "status": BuildStatus.FAILED,
        "started_at": started_at,
    }


def short_text(value, fallback, maximum):
    return value.strip()[:maximum] if isinstance(value, str) and value.strip() else fallback
