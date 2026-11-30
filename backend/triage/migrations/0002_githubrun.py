import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("triage", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="GitHubRun",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("repository", models.CharField(max_length=100)),
                ("run_id", models.PositiveBigIntegerField()),
                ("run_attempt", models.PositiveIntegerField()),
                ("analysis_id", models.UUIDField(blank=True, null=True)),
                ("build", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="github_run", to="triage.build")),
            ],
            options={
                "constraints": [models.UniqueConstraint(fields=("repository", "run_id", "run_attempt"), name="github_run_attempt_unique")],
            },
        ),
    ]
