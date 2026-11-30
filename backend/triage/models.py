from django.db import models


class BuildStatus(models.TextChoices):
    PASSED = "passed", "Passed"
    FAILED = "failed", "Failed"
    RUNNING = "running", "Running"
    SKIPPED = "skipped", "Skipped"


class TriageStatus(models.TextChoices):
    OPEN = "open", "Open"
    INVESTIGATING = "investigating", "Investigating"
    RESOLVED = "resolved", "Resolved"


class Build(models.Model):
    workflow = models.CharField(max_length=100)
    title = models.CharField(max_length=180)
    repository = models.CharField(max_length=100)
    branch = models.CharField(max_length=100, db_index=True)
    commit_sha = models.CharField(max_length=40)
    author = models.CharField(max_length=80)
    status = models.CharField(max_length=12, choices=BuildStatus.choices, db_index=True)
    triage_status = models.CharField(max_length=16, choices=TriageStatus.choices, default=TriageStatus.OPEN)
    started_at = models.DateTimeField()
    duration_seconds = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at", "-id"]


class Step(models.Model):
    build = models.ForeignKey(Build, on_delete=models.CASCADE, related_name="steps")
    name = models.CharField(max_length=100)
    position = models.PositiveIntegerField()
    status = models.CharField(max_length=12, choices=BuildStatus.choices)
    duration_seconds = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["position"]
        constraints = [models.UniqueConstraint(fields=["build", "position"], name="step_position_per_build")]


class LogLine(models.Model):
    step = models.ForeignKey(Step, on_delete=models.CASCADE, related_name="lines")
    number = models.PositiveIntegerField()
    text = models.TextField()

    class Meta:
        ordering = ["number"]
        constraints = [models.UniqueConstraint(fields=["step", "number"], name="line_number_per_step")]


class Note(models.Model):
    build = models.ForeignKey(Build, on_delete=models.CASCADE, related_name="notes")
    body = models.CharField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class GitHubRun(models.Model):
    build = models.OneToOneField(Build, on_delete=models.CASCADE, related_name="github_run")
    repository = models.CharField(max_length=100)
    run_id = models.PositiveBigIntegerField()
    run_attempt = models.PositiveIntegerField()
    analysis_id = models.UUIDField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["repository", "run_id", "run_attempt"], name="github_run_attempt_unique"),
        ]

    @property
    def url(self):
        return f"https://github.com/{self.repository}/actions/runs/{self.run_id}/attempts/{self.run_attempt}"
