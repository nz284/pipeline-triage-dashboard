from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Build, BuildStatus, Step
from .serializers import (
    BuildDetailSerializer, BuildFilters, BuildSerializer, LogFilters,
    LogLineSerializer, NoteSerializer, TriageStatusSerializer,
)

BUILDS_PER_PAGE = 8
LOGS_PER_PAGE = 30
NOTES_PER_PAGE = 20


def paginated(queryset, page, page_size, serializer):
    offset = (page - 1) * page_size
    return {
        "items": serializer(queryset[offset:offset + page_size], many=True).data,
        "page": page,
        "page_size": page_size,
        "total": queryset.count(),
    }


class BuildList(APIView):
    def get(self, request):
        filters = BuildFilters(data=request.query_params)
        filters.is_valid(raise_exception=True)
        params = filters.validated_data
        builds = Build.objects.all()
        if params.get("status"):
            builds = builds.filter(status=params["status"])
        if params.get("branch"):
            builds = builds.filter(branch=params["branch"])
        if keyword := params.get("q"):
            builds = builds.filter(
                Q(title__icontains=keyword) | Q(workflow__icontains=keyword)
                | Q(repository__icontains=keyword) | Q(commit_sha__icontains=keyword)
            )
        return Response(paginated(builds, params["page"], BUILDS_PER_PAGE, BuildSerializer))


class Overview(APIView):
    def get(self, request):
        counts = Build.objects.aggregate(
            total=Count("id"),
            passed=Count("id", filter=Q(status=BuildStatus.PASSED)),
            failed=Count("id", filter=Q(status=BuildStatus.FAILED)),
            running=Count("id", filter=Q(status=BuildStatus.RUNNING)),
        )
        branches = Build.objects.order_by("branch").values_list("branch", flat=True).distinct()
        return Response({**counts, "branches": list(branches)})


class BuildDetail(APIView):
    def get(self, request, build_id):
        build = get_object_or_404(Build.objects.select_related("github_run").prefetch_related("steps"), pk=build_id)
        return Response(BuildDetailSerializer(build).data)

    def patch(self, request, build_id):
        build = get_object_or_404(Build, pk=build_id)
        update = TriageStatusSerializer(data=request.data)
        update.is_valid(raise_exception=True)
        build.triage_status = update.validated_data["triage_status"]
        build.save(update_fields=["triage_status"])
        return Response(update.validated_data)


class StepLogs(APIView):
    def get(self, request, build_id, step_id):
        step = get_object_or_404(Step, pk=step_id, build_id=build_id)
        filters = LogFilters(data=request.query_params)
        filters.is_valid(raise_exception=True)
        params = filters.validated_data
        lines = step.lines.all()
        if params["q"]:
            lines = lines.filter(text__icontains=params["q"])
        page = params["page"]
        if number := params.get("line"):
            if not lines.filter(number=number).exists():
                raise NotFound("This log line does not exist in the selected results.")
            page = 1 + lines.filter(number__lt=number).count() // LOGS_PER_PAGE
        return Response(paginated(lines, page, LOGS_PER_PAGE, LogLineSerializer))


class BuildNotes(APIView):
    def get(self, request, build_id):
        build = get_object_or_404(Build, pk=build_id)
        filters = BuildFilters(data={"page": request.query_params.get("page", 1)})
        filters.is_valid(raise_exception=True)
        return Response(paginated(build.notes.all(), filters.validated_data["page"], NOTES_PER_PAGE, NoteSerializer))

    def post(self, request, build_id):
        build = get_object_or_404(Build, pk=build_id)
        note = NoteSerializer(data=request.data)
        note.is_valid(raise_exception=True)
        note.save(build=build)
        return Response(note.data, status=status.HTTP_201_CREATED)
