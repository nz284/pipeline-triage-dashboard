from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from . import archive


class HistoryFilters(serializers.Serializer):
    q = serializers.CharField(max_length=120, default="", allow_blank=True)
    mode = serializers.ChoiceField(choices=["agent", "demo"], required=False)
    page = serializers.IntegerField(min_value=1, max_value=1000, default=1)


class FeedbackInput(serializers.Serializer):
    verdict = serializers.ChoiceField(choices=["helpful", "needs_review"])
    note = serializers.CharField(max_length=1000, default="", allow_blank=True)


def storage_unavailable():
    return Response({"detail": "Analysis history is temporarily unavailable."}, status=503)


class AnalysisHistory(APIView):
    def get(self, request):
        filters = HistoryFilters(data=request.query_params)
        filters.is_valid(raise_exception=True)
        args = filters.validated_data
        try:
            return Response(archive.reports(args["q"], args.get("mode"), args["page"]))
        except archive.ARCHIVE_ERRORS:
            return storage_unavailable()


class ArchivedReport(APIView):
    def get(self, request, report_id):
        try:
            result = archive.report_by_id(report_id)
        except archive.ARCHIVE_ERRORS:
            return storage_unavailable()
        if result is None:
            raise NotFound("This archived report does not exist.")
        return Response(result)


class ReportFeedback(APIView):
    def put(self, request, report_id):
        review = FeedbackInput(data=request.data)
        review.is_valid(raise_exception=True)
        try:
            result = archive.save_feedback(report_id, review.validated_data)
        except archive.ARCHIVE_ERRORS:
            return storage_unavailable()
        if result is None:
            raise NotFound("This archived report does not exist.")
        return Response(result)
