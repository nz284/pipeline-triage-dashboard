import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = []
    operations = [
        migrations.CreateModel(
            name="Build",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("workflow", models.CharField(max_length=100)),
                ("title", models.CharField(max_length=180)),
                ("repository", models.CharField(max_length=100)),
                ("branch", models.CharField(db_index=True, max_length=100)),
                ("commit_sha", models.CharField(max_length=40)),
                ("author", models.CharField(max_length=80)),
                ("status", models.CharField(choices=[("passed", "Passed"), ("failed", "Failed"), ("running", "Running"), ("skipped", "Skipped")], db_index=True, max_length=12)),
                ("triage_status", models.CharField(choices=[("open", "Open"), ("investigating", "Investigating"), ("resolved", "Resolved")], default="open", max_length=16)),
                ("started_at", models.DateTimeField()),
                ("duration_seconds", models.PositiveIntegerField(blank=True, null=True)),
            ],
            options={"ordering": ["-started_at", "-id"]},
        ),
        migrations.CreateModel(
            name="Step",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=100)),
                ("position", models.PositiveIntegerField()),
                ("status", models.CharField(choices=[("passed", "Passed"), ("failed", "Failed"), ("running", "Running"), ("skipped", "Skipped")], max_length=12)),
                ("duration_seconds", models.PositiveIntegerField(blank=True, null=True)),
                ("build", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="steps", to="triage.build")),
            ],
            options={"ordering": ["position"], "constraints": [models.UniqueConstraint(fields=("build", "position"), name="step_position_per_build")]},
        ),
        migrations.CreateModel(
            name="LogLine",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("number", models.PositiveIntegerField()),
                ("text", models.TextField()),
                ("step", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="lines", to="triage.step")),
            ],
            options={"ordering": ["number"], "constraints": [models.UniqueConstraint(fields=("step", "number"), name="line_number_per_step")]},
        ),
        migrations.CreateModel(
            name="Note",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("body", models.CharField(max_length=2000)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("build", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="notes", to="triage.build")),
            ],
            options={"ordering": ["-created_at", "-id"]},
        ),
    ]
