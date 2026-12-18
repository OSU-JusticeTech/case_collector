from django.urls import path, include
from rest_framework.routers import DefaultRouter

from apps.cases.views import (
    CasesPerMonthByDefendantZipViewSet,
    DailyEventsViewSet,
    DismissalsByDateViewSet,
    HexGridView,
    index,
)

app_name = "cases"

router = DefaultRouter()
router.register(r'daily-events', DailyEventsViewSet, basename='daily-events')
router.register(r'dismissals-by-date', DismissalsByDateViewSet, basename='dismissals-by-date')
router.register(r'hexgrids', HexGridView, basename='hexgrids')
router.register(r'zip-counts', CasesPerMonthByDefendantZipViewSet, basename='zips')

urlpatterns = [
    path('api/', include(router.urls)),
    path("", index)
]