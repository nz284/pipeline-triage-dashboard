from rest_framework import serializers

from .models import Build, BuildStatus, LogLine, Note, Step, TriageStatus


class BuildSerializer(serializers.ModelSerializer):
    class Meta:
        model = Build
        fields = (
            "id", "workflow", "title", "repository", "branch", "commit_sha", "author",
            "status", "triage_status", "started_at", "duration_seconds",
        )


class StepSerializer(serializers.ModelSerializer):
    class Meta:
        model = Step
        fields = ("id", "name", "position", "status", "duration_seconds")


class BuildDetailSerializer(BuildSerializer):
    steps = StepSerializer(many=True, read_only=True)
    github_run_url = serializers.SerializerMethodField()

    class Meta(BuildSerializer.Meta):
        fields = (*BuildSerializer.Meta.fields, "steps", "github_run_url")

    def get_github_run_url(self, build):
        run = getattr(build, "github_run", None)
        return run.url if run else None


class BuildFilters(serializers.Serializer):
    status = serializers.ChoiceField(choices=BuildStatus.choices, required=False)
    branch = serializers.CharField(max_length=100, required=False)
    q = serializers.CharField(max_length=120, required=False, allow_blank=True)
    page = serializers.IntegerField(min_value=1, max_value=100000, default=1)


class LogFilters(serializers.Serializer):
    q = serializers.CharField(max_length=120, default="", allow_blank=True)
    line = serializers.IntegerField(min_value=1, max_value=2147483647, required=False)
    page = serializers.IntegerField(min_value=1, max_value=100000, default=1)


class LogLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = LogLine
        fields = ("number", "text")


class NoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Note
        fields = ("id", "body", "created_at")
        read_only_fields = ("id", "created_at")


class TriageStatusSerializer(serializers.Serializer):
    triage_status = serializers.ChoiceField(choices=TriageStatus.choices)
