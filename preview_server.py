from datetime import date
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from django.conf import settings


ROOT = Path(__file__).resolve().parent

settings.configure(
    DEBUG=True,
    SECRET_KEY="local-preview-only",
    INSTALLED_APPS=["django.contrib.staticfiles"],
    STATIC_URL="/apps/cases/static/",
    STATIC_ROOT=ROOT / "staticfiles",
    TEMPLATES=[
        {
            "BACKEND": "django.template.backends.django.DjangoTemplates",
            "DIRS": [str(ROOT / "apps" / "cases" / "templates")],
            "APP_DIRS": False,
            "OPTIONS": {"context_processors": []},
        }
    ],
)

import django

django.setup()

from django.template.loader import get_template


TODAY = date.today()
CURRENT_YEAR = TODAY.year


def build_sample_events():
    events = []
    first_month = 2002 * 12
    current_month = TODAY.year * 12 + TODAY.month - 1

    for month_number in range(first_month, current_month + 1):
        year, month_index = divmod(month_number, 12)
        month = month_index + 1
        event_date = date(year, month, 15)
        months_since_start = month_number - first_month
        cases_filed = 70 + months_since_start * 2 + month % 4 * 3
        events.append(
            {
                "date": event_date.isoformat(),
                "cases_filed": cases_filed,
                "writs_issued": round(cases_filed * 0.62),
                "setouts_processed": round(cases_filed * 0.34),
                "setouts_completed": round(cases_filed * 0.27),
            }
        )

    return events


SAMPLE_EVENTS = build_sample_events()
SAMPLE_DISMISSALS = [
    {
        "date": event["date"],
        "dismissals": round(event["cases_filed"] * 0.31),
    }
    for event in SAMPLE_EVENTS
]


def build_sample_zip_counts():
    zip_codes = [("43215", 48), ("43201", 72), ("43207", 61)]
    results = []

    for year in range(CURRENT_YEAR - 2, CURRENT_YEAR + 1):
        years_back = CURRENT_YEAR - year
        zips = []

        for zip_code, base_count in zip_codes:
            months = [
                max(0, base_count + month * 2 - years_back * 8)
                for month in range(12)
            ]
            if year == CURRENT_YEAR:
                for month_index in range(TODAY.month, 12):
                    months[month_index] = 0

            zips.append(
                {
                    "zip_code": zip_code,
                    "total": sum(months),
                    "months": months,
                }
            )

        results.append({"year": year, "zips": zips})

    return results


SAMPLE_ZIP_COUNTS = build_sample_zip_counts()
SAMPLE_HEXGRID = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "geometry": {
                "type": "Polygon",
                "coordinates": [
                    [
                        [-82.98, 40.00],
                        [-82.96, 40.00],
                        [-82.96, 40.02],
                        [-82.98, 40.02],
                        [-82.98, 40.00],
                    ]
                ],
            },
            "properties": {"i": 1, "j": 1, "count": 42},
        }
    ],
}

PAGE_HTML = get_template("cases/index.html").render()
PREVIEW_NOTICE = (
    '<aside role="status" style="padding:10px 16px;background:#fff3cd;'
    'color:#332701;text-align:center;">'
    "<strong>Local preview:</strong> charts use generated sample data, "
    "not official case records.</aside>"
)
PAGE_HTML = PAGE_HTML.replace(
    '<body class="has-guide">',
    '<body class="has-guide">' + PREVIEW_NOTICE,
    1,
)


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_json(self, payload):
        content = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def send_html(self, content):
        encoded = content.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        path = urlsplit(self.path).path

        if path in {"/", "/index.html"}:
            self.send_html(PAGE_HTML)
        elif path == "/api/daily-events/":
            self.send_json(SAMPLE_EVENTS)
        elif path == "/api/dismissals-by-date/":
            self.send_json(SAMPLE_DISMISSALS)
        elif path == "/api/zip-counts/":
            self.send_json(SAMPLE_ZIP_COUNTS)
        elif path == "/api/hexgrids/":
            self.send_json(
                {
                    "count": 1,
                    "results": [
                        {
                            "year": CURRENT_YEAR,
                            "url": f"/api/hexgrids/{CURRENT_YEAR}/",
                            "format": "application/geo+json",
                        }
                    ],
                }
            )
        elif re.fullmatch(r"/api/hexgrids/\d{4}/", path):
            self.send_json(SAMPLE_HEXGRID)
        else:
            super().do_GET()


if __name__ == "__main__":
    address = ("127.0.0.1", 8000)
    with ThreadingHTTPServer(address, PreviewHandler) as server:
        print("Preview ready at http://127.0.0.1:8000/")
        print("Press Ctrl+C to stop.")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nPreview stopped.")
