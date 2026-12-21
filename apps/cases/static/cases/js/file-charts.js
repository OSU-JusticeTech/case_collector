const chartColors = {
    primary: "#ba0c2f",
    secondary: "#a7b1b7",
    text: "#000000",
    grid: "#E2E8F0",
    background: "#FFFFFF"
};

Chart.register(ChartDataLabels);

const chartFont = {
    family: "'BuckeyeSerif', 'Segoe UI', Helvetica, sans-serif",
    size: 12
};

const chartDefaults = {
    responsive: true,
    maintainAspectRatio: false,
    font: chartFont,
    color: chartColors.text,
};

let dailyEventsPromise = null;
let dailyDismissalsPromise = null;

function loadDailyEvents() {
    if (!dailyEventsPromise) {
        dailyEventsPromise = fetch(
            "/api/daily-events/"
        )
            .then(response => {
                if (!response.ok) {
                    throw new Error(`API request failed: ${response.status}`);
                }

                return response.json();
            })
            .catch(error => {
                dailyEventsPromise = null;
                throw error;
            });
    }

    return dailyEventsPromise;
}

function loadDailyDismissals() {
    if (!dailyDismissalsPromise) {
        dailyDismissalsPromise = fetch(
            "/api/dismissals-by-date/"
        )
            .then(response => {
                if (!response.ok) {
                    throw new Error(`API request failed: ${response.status}`);
                }

                return response.json();
            })
            .catch(error => {
                dailyDismissalsPromise = null;
                throw error;
            });
    }

    return dailyDismissalsPromise;
}

const formatNumber = value =>
    Number(value).toLocaleString("en-US");

const metrics = [
    "cases_filed",
    "writs_issued",
    "setouts_processed",
    "setouts_completed"
];

function getRollingComparison(data, endDate = new Date()) {
    const end = new Date(endDate);
    const currentStart = new Date(end);
    currentStart.setFullYear(currentStart.getFullYear() - 1);

    const previousEnd = new Date(currentStart);
    const previousStart = new Date(previousEnd);
    previousStart.setFullYear(previousStart.getFullYear() - 1);

    const formatDate = date => date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });

    const trendLabel = document.getElementById("trend-label");

    if (trendLabel) {
        trendLabel.textContent =
            `Current Period: ${formatDate(currentStart)} – ${formatDate(end)} | ` +
            `Previous Period: ${formatDate(previousStart)} – ${formatDate(previousEnd)}`;
    }

    function aggregate(startDate, endDate) {
        const totals = Object.fromEntries(
            metrics.map(metric => [metric, 0])
        );

        data.forEach(item => {
            const date = item.date;
            const start = startDate.toISOString().slice(0, 10);
            const end = endDate.toISOString().slice(0, 10);

            if (date >= start && date < end) {
                metrics.forEach(metric => {
                    totals[metric] += Number(item[metric] || 0);
                });
            }
        });

        return totals;
    }

    const current = aggregate(currentStart, end);
    const previous = aggregate(previousStart, currentStart);

    const comparison = {};

    metrics.forEach(metric => {
        const currentValue = current[metric];
        const previousValue = previous[metric];

        comparison[metric] = {
            current: currentValue,
            previous: previousValue,
            difference: currentValue - previousValue,
            percentChange: previousValue === 0
                ? null
                : ((currentValue - previousValue) / previousValue) * 100
        };
    });

    return {
        current_period: {
            start_date: currentStart.toISOString().slice(0, 10),
            end_date: end.toISOString().slice(0, 10),
            totals: current
        },
        previous_period: {
            start_date: previousStart.toISOString().slice(0, 10),
            end_date: previousEnd.toISOString().slice(0, 10),
            totals: previous
        },
        comparison
    };
}

async function createRollingChart() {
    const data = await loadDailyEvents();
    const results = getRollingComparison(data);

    const rollingMetrics = [
        { key: "cases_filed", label: "Cases Filed" },
        { key: "writs_issued", label: "Writs Issued" },
        { key: "setouts_processed", label: "Setouts Processed" },
        { key: "setouts_completed", label: "Setouts Completed" }
    ];

    const previousData = rollingMetrics.map(
        metric => results.comparison[metric.key].previous
    );

    const currentData = rollingMetrics.map(
        metric => results.comparison[metric.key].current
    );

    const percentChanges = rollingMetrics.map(
        metric => results.comparison[metric.key].percentChange
    );

    const formatPercent = value => {
        if (value === null) return "N/A";
        return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
    };

    const canvas = document.getElementById("comparisonChart");

    if (!canvas) return;

    const ctx = canvas.getContext("2d");

    new Chart(ctx, {
        type: "bar",

        data: {
            labels: rollingMetrics.map(metric => metric.label),
            datasets: [
                {
                    label: "Previous 12 Months",
                    data: previousData,
                    backgroundColor: chartColors.secondary,
                    borderRadius: 4,
                    borderSkipped: false,
                    categoryPercentage: 0.7,
                    barPercentage: 0.85
                },
                {
                    label: "Current 12 Months",
                    data: currentData,
                    backgroundColor: chartColors.primary,
                    borderRadius: 4,
                    borderSkipped: false,
                    categoryPercentage: 0.7,
                    barPercentage: 0.85
                }
            ]
        },

        options: {
            ...chartDefaults,

            layout: {
                padding: {
                    top: 30
                }
            },

            plugins: {
                legend: {
                    position: "top",
                    labels: {
                        font: chartFont,
                        color: chartColors.text,
                        usePointStyle: true,
                        pointStyle: "rectRounded",
                        padding: 16
                    }
                },

                datalabels: {
                    display: true,
                    anchor: "end",
                    align: "top",
                    offset: 3,
                    clamp: true,
                    color: chartColors.text,

                    font: {
                        family: chartFont.family,
                        weight: "600",
                        size: 11
                    },

                    formatter: value => formatNumber(value)
                },

                tooltip: {
                    callbacks: {
                        afterBody: context => {
                            if (context[0].datasetIndex !== 1) return "";

                            const index = context[0].dataIndex;

                            return `Year-over-year change: ${
                                formatPercent(percentChanges[index])
                            }`;
                        }
                    }
                }
            },

            scales: {
                x: {
                    title: {
                        display: false
                    }
                },

                y: {
                    title: {
                        display: true,
                        text: "Total Count",
                        font: {
                            ...chartFont,
                            weight: "600"
                        }
                    },
                    grace: "15%"
                }
            }
        }
    });

    const formatDate = date =>
        date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC"
        });

    const trendLabel = document.getElementById("trend-label");

    if (trendLabel) {
        trendLabel.textContent =
            `Current: ${formatDate(
                new Date(results.current_period.start_date + "T00:00:00Z")
            )} – ${formatDate(
                new Date(results.current_period.end_date + "T00:00:00Z")
            )} | ` +
            `Previous: ${formatDate(
                new Date(results.previous_period.start_date + "T00:00:00Z")
            )} – ${formatDate(
                new Date(results.previous_period.end_date + "T00:00:00Z")
            )}`;
    }
}

// Monthly filings charts. Both charts use the existing daily-events API.
const evictionMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let evictionChartInstances = {};

function evictionMonthlyData(events) {
    const totals = new Map();
    let latestDate = null;
    for (const event of events) {
        const match = String(event.date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!match) continue;
        const year = Number(match[1]), month = Number(match[2]) - 1;
        if (year < 2000 || month < 0 || month > 11) continue;
        const day = `${match[1]}-${match[2]}-${match[3]}`;
        if (!latestDate || day > latestDate) latestDate = day;
        if (!totals.has(year)) totals.set(year, Array(12).fill(null));
        const values = totals.get(year);
        values[month] = (values[month] ?? 0) + (Number(event.cases_filed) || 0);
    }
    // The latest month in the feed may be incomplete; never chart it as a full month.
    if (latestDate) {
        const [y, m, d] = latestDate.split('-').map(Number);
        const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
        if (d < lastDay && totals.has(y)) totals.get(y)[m - 1] = null;
    }
    return totals;
}
function evictionMedian(values) {
    const sorted = [...values].sort((a,b) => a-b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length ? (sorted.length % 2 ? sorted[mid] : (sorted[mid-1] + sorted[mid]) / 2) : null;
}
function replaceEvictionChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    if (evictionChartInstances[id]) evictionChartInstances[id].destroy();
    evictionChartInstances[id] = new Chart(canvas.getContext('2d'), config);
}
function evictionBaseOptions() {
    return {
        ...chartDefaults,
        interaction: {mode: 'index', intersect: false},
        plugins: {
            datalabels: {display: false},
            legend: {position: 'top', labels: {usePointStyle: true, boxWidth: 12}},
            tooltip: {callbacks: {label: ctx =>
                `${ctx.dataset.label}: ${ctx.parsed.y == null ? 'No data' : formatNumber(ctx.parsed.y) + ' filings'}`}}
        },
        scales: {
            x: {grid: {display: false}},
            y: {beginAtZero: true, title: {display: true, text: 'Eviction filings'}, ticks: {precision: 0}}
        }
    };
}
async function createCasesFiledChart() {
    const events = await loadDailyEvents();
    // Update the existing summary counters from the same API response.
    const counts = events.reduce((a, e) => {
        a.filings += Number(e.cases_filed) || 0;
        a.writs += Number(e.writs_issued) || 0;
        a.setouts += Number(e.setouts_completed) || 0;
        return a;
    }, {filings: 0, writs: 0, setouts: 0});
    for (const [id, count] of [
        ['total-filings', counts.filings],
        ['total-writs', counts.writs],
        ['total-setouts', counts.setouts]
    ]) {
        const el = document.getElementById(id);
        if (el) el.textContent = formatNumber(count);
    }
    const totals = evictionMonthlyData(events);
    const years = [...totals.keys()].sort((a,b) => a-b);
    if (!years.length) return;
    const currentYear = years[years.length-1];
    const baselineYears = years.filter(y => y >= 2022 && y < currentYear);
    const baseline = baselineYears.length ? baselineYears : years.filter(y => y < currentYear && y !== 2020 && y !== 2021);
    const stats = evictionMonths.map((_, month) => {
        const values = baseline.map(y => totals.get(y)[month]).filter(v => v !== null);
        return {min: values.length ? Math.min(...values) : null,
            max: values.length ? Math.max(...values) : null,
            median: evictionMedian(values)};
    });
    const current = totals.get(currentYear);
    const commonLine = {type: 'line', tension: 0.2, spanGaps: false, pointRadius: 3};
    replaceEvictionChart('casesFiledChart', {
        type: 'line',
        data: {labels: evictionMonths, datasets: [
            { ...commonLine, label: 'Historical minimum', data: stats.map(s=>s.min), borderColor: 'transparent',
                pointRadius: 0, borderWidth: 0, fill: false, tooltip: {callbacks: {label: ctx => `Historical minimum: ${formatNumber(ctx.parsed.y)}`}}},
            { ...commonLine, label: `Historical range (${baseline.join(', ')})`, data: stats.map(s=>s.max),
                borderColor: 'transparent', backgroundColor: 'rgba(130,140,150,0.25)',
                pointRadius: 0, borderWidth: 0, fill: '-1'},
            { ...commonLine, label: 'Historical median', data: stats.map(s=>s.median),
                borderColor: '#555555', borderDash: [6,4], pointRadius: 0, borderWidth: 2},
            { ...commonLine, label: String(currentYear), data: current,
                borderColor: '#70071c', backgroundColor: '#70071c', borderWidth: 3, pointRadius: 4}
        ]},
        options: {...evictionBaseOptions(), plugins: {
            ...evictionBaseOptions().plugins,
            legend: {position: 'top', labels: {filter: item => item.text !== 'Historical minimum', usePointStyle: true}},
            tooltip: {callbacks: {label: ctx => {
                const val = ctx.parsed.y;
                if (val == null) return '';
                const i = ctx.dataIndex;
                if (ctx.datasetIndex === 0) return '';
                if (ctx.datasetIndex === 1) return `Historical range: ${formatNumber(stats[i].min)}–${formatNumber(stats[i].max)}`;
                if (ctx.datasetIndex === 3 && stats[i].median != null && stats[i].median !== 0) {
                    const diff = (val / stats[i].median - 1) * 100;
                    return `${currentYear}: ${formatNumber(val)} (${diff >= 0 ? '+' : ''}${diff.toFixed(1)}% vs median)`;
                }
                return `${ctx.dataset.label}: ${formatNumber(val)}`;
            }}}
        }}
    });
    // Chronological series, with historical context and current year emphasized.
    const labels = [], historical = [], highlighted = [];
    for (const year of years) for (let m=0; m<12; m++) {
        labels.push(`${evictionMonths[m]} ${year}`);
        const value = totals.get(year)[m];
        historical.push(year < currentYear ? value : null);
        highlighted.push(year === currentYear ? value : null);
    }
    replaceEvictionChart('evictionHistoryChart', {
        type: 'line',
        data: {labels, datasets: [
            {label: `${years[0]}–${currentYear-1}`, data: historical, borderColor: '#a7b1b7',
                backgroundColor: '#a7b1b7', pointRadius: 0, borderWidth: 1.8, tension: 0.1, spanGaps: false},
            {label: String(currentYear), data: highlighted, borderColor: '#70071c',
                backgroundColor: '#70071c', pointRadius: 2, borderWidth: 3, tension: 0.1, spanGaps: false}
        ]},
        options: {...evictionBaseOptions(), scales: {
            ...evictionBaseOptions().scales,
            x: {grid: {display: false}, ticks: {maxTicksLimit: Math.min(years.length + 1, 12),
                callback: function(value) {const label = this.getLabelForValue(value); return label?.startsWith('Jan ') ? label.slice(-4) : '';}}}
        }}
    });
    const note = document.getElementById('evictionBaselineNote');
    if (note) note.textContent = `Historical range and median: ${baseline.join(', ')}. Latest year: ${currentYear}. Latest incomplete month excluded when identifiable from the data feed.`;
}

function getMonthlyTotals(data, valueKey) {
    const totals = new Map();
    for (const item of data) {
        const match = String(item.date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!match) continue;

        const year = Number(match[1]);
        const month = Number(match[2]) - 1;
        if (year < 2000 || month < 0 || month > 11) continue;

        const key = `${year}-${String(month + 1).padStart(2, "0")}`;
        totals.set(key, (totals.get(key) || 0) + (Number(item[valueKey]) || 0));
    }
    return totals;
}

async function createFilingsDismissalsChart() {
    const [events, dismissals] = await Promise.all([
        loadDailyEvents(),
        loadDailyDismissals()
    ]);

    const filingsByMonth = getMonthlyTotals(events, "cases_filed");
    const dismissalsByMonth = getMonthlyTotals(dismissals, "dismissals");
    const filingDates = events
        .map(event => String(event.date || "").match(/^(\d{4})-(\d{2})-(\d{2})/))
        .filter(Boolean)
        .map(match => `${match[1]}-${match[2]}-${match[3]}`)
        .sort();
    if (!filingDates.length) return;

    const latestFilingDate = filingDates[filingDates.length - 1];
    const [latestYear, latestMonth, latestDay] = latestFilingDate.split("-").map(Number);
    const lastDayOfMonth = new Date(Date.UTC(latestYear, latestMonth, 0)).getUTCDate();
    let endMonth = latestYear * 12 + latestMonth - 1;
    if (latestDay < lastDayOfMonth) endMonth -= 1;

    const allMonths = [...filingsByMonth.keys(), ...dismissalsByMonth.keys()];
    if (!allMonths.length) return;
    const firstAvailableMonth = Math.min(...allMonths.map(key => {
        const [year, month] = key.split("-").map(Number);
        return year * 12 + month - 1;
    }));
    const startMonth = Math.max(2002 * 12, firstAvailableMonth);
    if (endMonth < startMonth) return;

    const labels = [];
    const filingCounts = [];
    const dismissalCounts = [];
    for (let monthIndex = startMonth; monthIndex <= endMonth; monthIndex++) {
        const year = Math.floor(monthIndex / 12);
        const month = monthIndex % 12;
        const key = `${year}-${String(month + 1).padStart(2, "0")}`;
        labels.push(`${evictionMonths[month]} ${year}`);
        filingCounts.push(filingsByMonth.get(key) || 0);
        dismissalCounts.push(dismissalsByMonth.get(key) || 0);
    }

    replaceEvictionChart("filingsDismissalsChart", {
        type: "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Cases filed",
                    data: filingCounts,
                    borderColor: chartColors.primary,
                    backgroundColor: "rgba(186, 12, 47, 0.10)",
                    borderWidth: 2.5,
                    pointRadius: 1.5,
                    pointHoverRadius: 5,
                    fill: true,
                    tension: 0.4,
                    spanGaps: false
                },
                {
                    label: "Cases dismissed",
                    data: dismissalCounts,
                    borderColor: "#4b6470",
                    backgroundColor: "rgba(75, 100, 112, 0.10)",
                    borderWidth: 2.5,
                    pointRadius: 1.5,
                    pointHoverRadius: 5,
                    fill: true,
                    tension: 0.4,
                    spanGaps: false
                }
            ]
        },
        options: {
            ...evictionBaseOptions(),
            plugins: {
                ...evictionBaseOptions().plugins,
                zoom: {
                    limits: {
                        x: {min: 0, max: labels.length - 1}
                    },
                    pan: {
                        enabled: true,
                        mode: "x",
                        modifierKey: "shift"
                    },
                    zoom: {
                        wheel: {enabled: true},
                        pinch: {enabled: true},
                        drag: {
                            enabled: true,
                            backgroundColor: "rgba(186, 12, 47, 0.15)",
                            borderColor: "rgba(186, 12, 47, 0.6)",
                            borderWidth: 1
                        },
                        mode: "x"
                    }
                },
                tooltip: {
                    callbacks: {
                        label: ctx => `${ctx.dataset.label}: ${
                            ctx.parsed.y == null
                                ? "No data"
                                : `${formatNumber(ctx.parsed.y)} cases`
                        }`
                    }
                }
            },
            scales: {
                ...evictionBaseOptions().scales,
                x: {
                    grid: {display: false},
                    ticks: {maxTicksLimit: 12}
                },
                y: {
                    beginAtZero: true,
                    title: {display: true, text: "Cases"},
                    ticks: {precision: 0}
                }
            }
        }
    });

    document.getElementById("filings-dismissals-reset-zoom").onclick = () => {
        evictionChartInstances.filingsDismissalsChart.resetZoom();
    };
}
