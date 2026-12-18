from datetime import date
from unittest.mock import patch

from django.db.models import Count
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIRequestFactory

from apps.cases.views import DismissalsByDateViewSet, HexGridView


@override_settings(CACHES={
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    }
})
class DismissalsByDateViewSetTests(SimpleTestCase):
    def test_returns_dismissal_counts_grouped_by_disposition_date(self):
        rows = [
            {"date": date(2024, 1, 5), "dismissals": 2},
            {"date": date(2024, 2, 12), "dismissals": 1},
        ]
        factory = APIRequestFactory()
        request = factory.get("/api/dismissals-by-date/")

        with patch("apps.cases.views.LatestOverview.objects.filter") as filter_cases:
            queryset = filter_cases.return_value
            queryset.values.return_value = queryset
            queryset.annotate.return_value = queryset
            queryset.order_by.return_value = rows

            response = DismissalsByDateViewSet.as_view({"get": "list"})(request)

        self.assertEqual(response.data, rows)
        filter_cases.assert_called_once_with(
            date__isnull=False,
            code__icontains="DISMISS",
        )
        queryset.values.assert_called_once_with("date")
        queryset.annotate.assert_called_once_with(dismissals=Count("pk"))
        queryset.order_by.assert_called_once_with("date")


class HexGridViewTests(SimpleTestCase):
    def test_available_year_urls_are_relative_paths(self):
        request = APIRequestFactory().get("/api/hexgrids/")

        response = HexGridView.as_view({"get": "list"})(request)

        urls = [item["url"] for item in response.data["results"]]
        self.assertEqual(urls[0], "/api/hexgrids/2000/")
        self.assertTrue(all(url.startswith("/api/") for url in urls))
