import json
from datetime import datetime
from collections import defaultdict

from django.db import connection
from django.shortcuts import render
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_page
from rest_framework import viewsets
from rest_framework.response import Response
from rest_framework.reverse import reverse

from django.db.models import Count
from django.db.models.functions import ExtractMonth, ExtractYear

from apps.acsurvey.models import RenterOccupiedZip
from apps.cases.models import DailyEvents, LatestOverview
from apps.cases.serializers import DailyEventsSerializer


# Create your views here.


def index(request):
    return render(request,"cases/index.html")
def code(request):
    return render(request,"cases/code.html")
def about(request):
    return render(request,"cases/about.html")
def current_work(request):
    return render(request,"cases/current_work.html")

class DailyEventsViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only endpoint for daily case filings and docket event metrics.
    """
    queryset = DailyEvents.objects.all()
    serializer_class = DailyEventsSerializer

    @method_decorator(cache_page(60 * 60 * 12))
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class DismissalsByDateViewSet(viewsets.ViewSet):
    """
    Read-only endpoint for latest case dismissals grouped by disposition date.
    """

    @method_decorator(cache_page(60 * 60 * 12))
    def list(self, request):
        dismissals = (
            LatestOverview.objects
            .filter(date__isnull=False, code__icontains="DISMISS")
            .values("date")
            .annotate(dismissals=Count("pk"))
            .order_by("date")
        )
        return Response(list(dismissals))



class HexGridView(viewsets.ViewSet):

    def list(self, request):
        current_year = datetime.now().year
        years = [
            {
                "year": year,
                "url": reverse(
                    "cases:hexgrids-detail",
                    kwargs={"pk": year},
                ),
                "format": "application/geo+json"
            }
            for year in range(2000, current_year + 1)
        ]

        return Response({
            "count": len(years),
            "results": years
        })

    @method_decorator(cache_page(60 * 60 *12))
    def retrieve(self, request, pk=None):
        year = int(pk)
        print("load year", year)
        sql = """
            WITH bounds AS (
                SELECT ST_Transform(
                    ST_MakeEnvelope(
                        -83.232, 39.800,
                        -82.730, 40.160,
                        4326
                    ),
                    32617
                ) AS geom
            ),
            hexagons AS (
                SELECT
                    h.i,
                    h.j,
                    h.geom AS hex_geom,
                    ST_Transform(h.geom, 4326) AS geom_4326
                FROM bounds b
                CROSS JOIN LATERAL ST_HexagonGrid(500, b.geom) h
            )
            SELECT
                h.i,
                h.j,
                COUNT(mv.rooftop) AS total,
                ST_AsGeoJSON(h.geom_4326) AS geometry
            FROM hexagons h
            LEFT JOIN latest_overview mv
                ON mv.rooftop && h.geom_4326
                AND ST_Contains(h.geom_4326, mv.rooftop)
                AND mv.earliest_docket >= make_date(%s, 1, 1)
                AND mv.earliest_docket < make_date(%s + 1, 1, 1)
            GROUP BY h.i, h.j, h.geom_4326;
        """

        with connection.cursor() as cursor:
            cursor.execute(sql, (year, year))

            rows = cursor.fetchall()

        features = []

        for i, j, total, geometry in rows:
            features.append({
                "type": "Feature",
                "geometry": json.loads(geometry),
                "properties": {
                    "i": i,
                    "j": j,
                    "count": total
                }
            })

        return Response({
            "type": "FeatureCollection",
            "features": features
        })






class CasesPerMonthByDefendantZipViewSet(viewsets.ViewSet):

    @method_decorator(cache_page(60 * 60 * 12))
    def list(self, request):
        queryset = (
            LatestOverview.objects
            .exclude(date__isnull=True)
            .exclude(stdef_zip_code__isnull=True)
            .exclude(stdef_zip_code="")
        )

        data = (
            queryset
            .annotate(
                year=ExtractYear("date"),
                month=ExtractMonth("date"),
            )
            .values("year", "month", "stdef_zip_code")
            .annotate(case_count=Count("pk"))
            .order_by("year", "stdef_zip_code", "month")
        )

        years = defaultdict(lambda: defaultdict(lambda: [0] * 12))

        for item in data:
            year = item["year"]
            zip_code = item["stdef_zip_code"]
            month = item["month"]

            years[year][zip_code][month - 1] = item["case_count"]

        result = []

        acs_years = list(RenterOccupiedZip.objects.values_list("year", flat=True).distinct())

        for year, zips in sorted(years.items()):
            zip_results = []

            acs_dict = {}
            if len(acs_years):
                closest_year = min(acs_years, key=lambda y: abs(y - year))

                acs_zips = RenterOccupiedZip.objects.filter(year=closest_year, zip_code__in=list(zips.keys())).values_list('zip_code', 'estimate', 'margin')
                acs_dict = {
                    zip_code: (estimate, margin)
                    for zip_code, estimate, margin in acs_zips
                }

            for zip_code, months in zips.items():
                zip_res = {
                    "zip_code": zip_code,
                    "total": sum(months),
                    "months": months,
                }
                if renters := acs_dict.get(zip_code):
                    zip_res.update({"acs_year": closest_year,
                                    "acs_renters_estimate": renters[0],
                                    "acs_renters_margin": renters[1]})
                zip_results.append(zip_res)

            zip_results.sort(
                key=lambda item: (-item["total"], item["zip_code"])
            )

            result.append({
                "year": year,
                "zips": zip_results,
            })

        return Response(result)