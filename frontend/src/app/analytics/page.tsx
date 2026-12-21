
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

// ============================================================
// API CONFIGURATION
// ============================================================

const API =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://127.0.0.1:8000";

// ============================================================
// TYPES
// ============================================================

type Summary = {
  total_inspections: number;
  total_uploaded_images: number;
  analyzed_images: number;
  unanalyzed_images: number;
  analysis_coverage_percent: number;
  total_predicted_defects: number;
  total_analysis_runs: number;
  average_confidence: number | null;
  average_processing_ms: number | null;
  last_analysis_at: string | null;
};

type DefectCount = {
  defect_type: string;
  count: number;
  percentage: number;
};

type InspectionComparison = {
  inspection_id: number;
  asset_name: string;
  uploaded_images: number;
  analyzed_images: number;
  predicted_defects: number;
  defects_per_analyzed_image: number;
};

type ActivityPoint = {
  date: string;
  runs: number;
};

type AnalyticsData = {
  summary: Summary;
  defect_distribution: DefectCount[];
  inspection_comparison: InspectionComparison[];
  analysis_activity: ActivityPoint[];
};

// ============================================================
// HELPERS
// ============================================================

function formatNumber(value: number): string {
  return value.toLocaleString("en-IN");
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString("en-IN");
}

function shortDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString(
    "en-IN",
    {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }
  );
}

const DEFECT_COLORS: Record<string, string> = {
  crack: "#fb7185",
  spalling: "#fbbf24",
  moisture: "#22d3ee",
};

function getDefectColor(defectType: string): string {
  return (
    DEFECT_COLORS[defectType.toLowerCase()] ||
    "#a78bfa"
  );
}

// ============================================================
// SUMMARY CARD COMPONENT
// ============================================================

function SummaryCard({
  title,
  value,
  description,
}: {
  title: string;
  value: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <p className="text-sm text-slate-400">
        {title}
      </p>

      <h3 className="mt-3 text-3xl font-bold text-white">
        {value}
      </h3>

      <p className="mt-2 text-xs text-slate-500">
        {description}
      </p>
    </div>
  );
}

// ============================================================
// DEFECT DISTRIBUTION COMPONENT
// ============================================================

function DefectDistribution({
  items,
}: {
  items: DefectCount[];
}) {
  const total = items.reduce(
    (sum, item) => sum + item.count,
    0
  );

  const maximum = Math.max(
    1,
    ...items.map((item) => item.count)
  );

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <h2 className="text-xl font-semibold">
        Defect Distribution
      </h2>

      <p className="mt-2 text-sm text-slate-400">
        Latest AI predictions grouped by defect type.
      </p>

      {total === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-slate-700 p-8 text-center text-slate-400">
          No AI defect predictions available yet.
        </div>
      ) : (
        <div className="mt-8 space-y-7">
          {items.map((item) => (
            <div key={item.defect_type}>
              <div className="mb-3 flex items-center justify-between">
                <span className="capitalize font-medium">
                  {item.defect_type}
                </span>

                <span className="text-sm text-slate-400">
                  {formatNumber(item.count)}
                  {" · "}
                  {item.percentage.toFixed(1)}%
                </span>
              </div>

              <div className="h-4 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${
                      (item.count / maximum) * 100
                    }%`,
                    backgroundColor: getDefectColor(
                      item.defect_type
                    ),
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="mt-6 text-xs text-slate-500">
        Uses the latest analysis for each uploaded image.
        Repeated analyses are not double-counted.
      </p>
    </section>
  );
}

// ============================================================
// ANALYSIS ACTIVITY CHART
// ============================================================

function ActivityChart({
  items,
}: {
  items: ActivityPoint[];
}) {
  const maximum = Math.max(
    1,
    ...items.map((item) => item.runs)
  );

  const total = items.reduce(
    (sum, item) => sum + item.runs,
    0
  );

  const labelInterval = Math.max(
    1,
    Math.ceil(items.length / 7)
  );

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">
            AI Analysis Activity
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            Number of AI inference runs per day.
          </p>
        </div>

        <span className="rounded-full bg-cyan-950 px-3 py-1 text-sm text-cyan-400">
          {total} runs
        </span>
      </div>

      <div className="mt-8 overflow-x-auto">
        <div className="min-w-[500px]">
          <div className="flex h-48 items-end gap-1 border-b border-slate-700">
            {items.map((item) => (
              <div
                key={item.date}
                title={`${item.date}: ${item.runs} runs`}
                className="flex h-full min-w-0 flex-1 items-end"
              >
                <div
                  className={`w-full rounded-t-sm ${
                    item.runs > 0
                      ? "bg-cyan-500 hover:bg-cyan-400"
                      : "bg-transparent"
                  }`}
                  style={{
                    height:
                      item.runs > 0
                        ? `${Math.max(
                            4,
                            (item.runs / maximum) * 100
                          )}%`
                        : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex gap-1">
            {items.map((item, index) => (
              <span
                key={item.date}
                className="min-w-0 flex-1 text-center text-[10px] text-slate-500"
              >
                {index % labelInterval === 0
                  ? shortDate(item.date)
                  : ""}
              </span>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-5 text-xs text-slate-500">
        Displays inference activity, not changes in
        infrastructure condition. Dates use UTC.
      </p>
    </section>
  );
}

// ============================================================
// INSPECTION COMPARISON TABLE
// ============================================================

function InspectionTable({
  items,
}: {
  items: InspectionComparison[];
}) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
      <h2 className="text-xl font-semibold">
        Inspection Comparison
      </h2>

      <p className="mt-2 text-sm text-slate-400">
        Compare image coverage and predicted defects
        across different infrastructure inspections.
      </p>

      {items.length === 0 ? (
        <p className="mt-6 text-slate-400">
          No inspection records available.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="border-b border-slate-700 bg-slate-950 text-slate-400">
              <tr>
                <th className="p-4">Inspection</th>
                <th className="p-4 text-right">
                  Uploaded
                </th>
                <th className="p-4 text-right">
                  Analyzed
                </th>
                <th className="p-4 text-right">
                  Predictions
                </th>
                <th className="p-4 text-right">
                  Per Image
                </th>
              </tr>
            </thead>

            <tbody>
              {items.map((item) => (
                <tr
                  key={item.inspection_id}
                  className="border-b border-slate-800 hover:bg-slate-800/40"
                >
                  <td className="p-4">
                    <p className="font-medium">
                      {item.asset_name}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      ID: {item.inspection_id}
                    </p>
                  </td>

                  <td className="p-4 text-right">
                    {formatNumber(item.uploaded_images)}
                  </td>

                  <td className="p-4 text-right">
                    {formatNumber(item.analyzed_images)}
                  </td>

                  <td className="p-4 text-right font-semibold text-cyan-400">
                    {formatNumber(item.predicted_defects)}
                  </td>

                  <td className="p-4 text-right">
                    {item.defects_per_analyzed_image.toFixed(
                      2
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-5 text-xs text-slate-500">
        Prediction counts are not verified structural
        severity ratings.
      </p>
    </section>
  );
}

// ============================================================
// MAIN ANALYTICS PAGE
// ============================================================

export default function AnalyticsPage() {
  // ----------------------------------------------------------
  // STATE
  // ----------------------------------------------------------

  const [data, setData] =
    useState<AnalyticsData | null>(null);

  const [days, setDays] = useState(30);

  const [refreshKey, setRefreshKey] = useState(0);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  // ----------------------------------------------------------
  // FETCH ANALYTICS
  // ----------------------------------------------------------

  const loadAnalytics = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API}/api/v1/analytics/overview?days=${days}`,
          {
            cache: "no-store",
            signal,
          }
        );

        if (!response.ok) {
          throw new Error(
            `Failed to load analytics: HTTP ${response.status}`
          );
        }

        const result: AnalyticsData =
          await response.json();

        if (!signal.aborted) {
          setData(result);
        }
      } catch (err) {
        if (!signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Analytics request failed"
          );
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [days]
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadAnalytics(controller.signal);

    return () => controller.abort();
  }, [loadAnalytics, refreshKey]);

  // ----------------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------------

  const summary = data?.summary;

  // ----------------------------------------------------------
  // UI
  // ----------------------------------------------------------

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      {/* ============================================== */}
      {/* HEADER */}
      {/* ============================================== */}

      <header className="border-b border-slate-800 px-6 py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="text-2xl font-bold text-white"
          >
            AeroInspect{" "}
            <span className="text-cyan-400">AI</span>
          </Link>

          <nav className="flex items-center gap-5 text-sm">
            <Link
              href="/inspections"
              className="text-slate-300 hover:text-white"
            >
              Inspections
            </Link>

            <Link
              href="/analytics"
              className="font-semibold text-cyan-400"
            >
              Analytics
            </Link>
          </nav>
        </div>
      </header>

      {/* ============================================== */}
      {/* MAIN CONTENT */}
      {/* ============================================== */}

      <div className="mx-auto max-w-7xl space-y-7 px-6 py-10">
        {/* PAGE TITLE */}

        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-cyan-400">
              Inspection Intelligence
            </p>

            <h1 className="mt-2 text-3xl font-bold">
              Analytics Dashboard
            </h1>

            <p className="mt-3 text-slate-400">
              Monitor inspection coverage, AI predictions,
              and defect analysis across infrastructure
              assets.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <select
              aria-label="Analysis activity time period"
              value={days}
              onChange={(event) =>
                setDays(Number(event.target.value))
              }
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
            </select>

            <button
              type="button"
              disabled={loading}
              onClick={() =>
                setRefreshKey((previous) => previous + 1)
              }
              className="rounded-lg bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading ? "Loading..." : "Refresh"}
            </button>
          </div>
        </div>

        {/* ============================================== */}
        {/* ERROR */}
        {/* ============================================== */}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-800 bg-red-950/40 p-5 text-red-300"
          >
            {error}

            <p className="mt-2 text-sm">
              Check that FastAPI is running on port 8000
              and the analytics endpoint is registered.
            </p>
          </div>
        )}

        {/* ============================================== */}
        {/* INITIAL LOADING */}
        {/* ============================================== */}

        {loading && !data && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
            Loading analytics data...
          </div>
        )}

        {/* ============================================== */}
        {/* DASHBOARD */}
        {/* ============================================== */}

        {data && summary && (
          <>
            {/* SUMMARY CARDS */}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryCard
                title="Total Inspections"
                value={formatNumber(
                  summary.total_inspections
                )}
                description="Infrastructure inspection records"
              />

              <SummaryCard
                title="Uploaded Images"
                value={formatNumber(
                  summary.total_uploaded_images
                )}
                description="Total stored inspection images"
              />

              <SummaryCard
                title="AI Analyzed Images"
                value={formatNumber(
                  summary.analyzed_images
                )}
                description="Distinct images processed by AI"
              />

              <SummaryCard
                title="Predicted Defects"
                value={formatNumber(
                  summary.total_predicted_defects
                )}
                description="Predictions from latest image analyses"
              />
            </div>

            {/* ========================================== */}
            {/* ANALYSIS COVERAGE */}
            {/* ========================================== */}

            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">
                    AI Analysis Coverage
                  </h2>

                  <p className="mt-2 text-sm text-slate-400">
                    Percentage of uploaded images analyzed
                    using the trained YOLO model.
                  </p>
                </div>

                <span className="text-3xl font-bold text-cyan-400">
                  {summary.analysis_coverage_percent.toFixed(
                    1
                  )}
                  %
                </span>
              </div>

              <div className="mt-6 h-4 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-cyan-500"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        0,
                        summary.analysis_coverage_percent
                      )
                    )}%`,
                  }}
                />
              </div>

              <p className="mt-4 text-sm text-slate-400">
                {formatNumber(summary.analyzed_images)}
                {" analyzed · "}
                {formatNumber(summary.unanalyzed_images)}
                {" pending"}
              </p>
            </section>

            {/* ========================================== */}
            {/* CHARTS */}
            {/* ========================================== */}

            <div className="grid gap-6 lg:grid-cols-2">
              <DefectDistribution
                items={data.defect_distribution}
              />

              <ActivityChart
                items={data.analysis_activity}
              />
            </div>

            {/* ========================================== */}
            {/* AI PERFORMANCE METRICS */}
            {/* ========================================== */}

            <div className="grid gap-4 sm:grid-cols-3">
              <SummaryCard
                title="Total AI Analysis Runs"
                value={formatNumber(
                  summary.total_analysis_runs
                )}
                description="Includes repeated image analyses"
              />

              <SummaryCard
                title="Mean Prediction Confidence"
                value={
                  summary.average_confidence === null
                    ? "—"
                    : `${(
                        summary.average_confidence * 100
                      ).toFixed(1)}%`
                }
                description="Prediction confidence, not model accuracy"
              />

              <SummaryCard
                title="Average Processing Time"
                value={
                  summary.average_processing_ms === null
                    ? "—"
                    : `${summary.average_processing_ms.toFixed(
                        0
                      )} ms`
                }
                description="Backend inference and processing time"
              />
            </div>

            {/* ========================================== */}
            {/* INSPECTION COMPARISON */}
            {/* ========================================== */}

            <InspectionTable
              items={data.inspection_comparison}
            />

            {/* ========================================== */}
            {/* LAST ANALYSIS */}
            {/* ========================================== */}

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 text-sm text-slate-400">
              Last AI analysis:{" "}
              <span className="text-white">
                {summary.last_analysis_at
                  ? formatDate(
                      summary.last_analysis_at
                    )
                  : "No analyses performed yet"}
              </span>
            </div>

            {/* DISCLAIMER */}

            <p className="pb-8 text-xs text-slate-500">
              AI detections are preliminary predictions
              and should be independently reviewed before
              making structural safety or maintenance
              decisions.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
