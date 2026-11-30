from django.urls import path

from .analysis_views import BuildAnalysis
from .views import BuildDetail, BuildList, BuildNotes, Overview, StepLogs

urlpatterns = [
    path("overview/", Overview.as_view()),
    path("builds/", BuildList.as_view()),
    path("builds/<int:build_id>/", BuildDetail.as_view()),
    path("builds/<int:build_id>/steps/<int:step_id>/logs/", StepLogs.as_view()),
    path("builds/<int:build_id>/notes/", BuildNotes.as_view()),
    path("builds/<int:build_id>/analysis/", BuildAnalysis.as_view()),
]
