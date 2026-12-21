
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// ============================================================
// AEROINSPECT AI - INSPECTION REPORTS PAGE
// ============================================================

const API =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://127.0.0.1:8000";

// ============================================================
// TYPES
// ============================================================

type Inspection = {
  id: number;
  asset_name: string;
  location: string | null;
  status: string;
};

async function getApiError(response: Response) {
  try {
    const body = await response.json();

    if (typeof body.detail === "string") {
      return body.detail;
    }
  } catch {
    // Ignore non-JSON errors.
  }

  return `HTTP ${response.status}`;
}

// ============================================================
// REPORTS PAGE
// ============================================================

export default function ReportsPage() {
  const [inspections, setInspections] =
    useState<Inspection[]>([]);

  const [selectedId, setSelectedId] =
    useState<string>("");

  const [maxPreviews, setMaxPreviews] =
    useState<number>(8);

  const [loading, setLoading] =
    useState(true);

  const [downloading, setDownloading] =
    useState(false);

  const [error, setError] =
    useState("");

  // ==========================================================
  // LOAD INSPECTIONS
  // ==========================================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadInspections() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API}/api/v1/inspections?limit=100`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error(await getApiError(response));
        }

        const data: Inspection[] =
          await response.json();

        if (!controller.signal.aborted) {
          setInspections(data);
          setSelectedId(
            data.length > 0 ? String(data[0].id) : ""
          );
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load inspections"
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadInspections();

    return () => controller.abort();
  }, []);

  // ==========================================================
  // SELECTED INSPECTION
  // ==========================================================

  const selectedInspection = inspections.find(
    (inspection) =>
      String(inspection.id) === selectedId
  );

  // ==========================================================
  // GENERATE AND DOWNLOAD PDF
  // ==========================================================

  async function downloadReport() {
    if (!selectedInspection || downloading) return;

    setDownloading(true);
    setError("");

    const inspectionId = selectedInspection.id;

    try {
      const url =
        `${API}/api/v1/reports/inspections/` +
        `${inspectionId}.pdf?max_previews=${maxPreviews}`;

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const blob = await response.blob();

      if (!blob.type.includes("pdf")) {
        throw new Error(
          "The server did not return a PDF file."
        );
      }

      const objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = objectUrl;

      link.download =
        `AeroInspect_Inspection_${inspectionId}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      // Give the browser time to start the download
      // before releasing the temporary object URL.
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 60000);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Report generation failed."
      );
    } finally {
      setDownloading(false);
    }
  }

  // ==========================================================
  // USER INTERFACE
  // ==========================================================

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">

      {/* HEADER */}

      <header className="border-b border-slate-800 px-6 py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">

          <Link
            href="/"
            className="text-2xl font-bold text-white"
          >
            AeroInspect{" "}
            <span className="text-cyan-400">AI</span>
          </Link>

          <nav className="flex flex-wrap gap-5 text-sm">

            <Link
              href="/inspections"
              className="text-slate-300 hover:text-white"
            >
              Inspections
            </Link>

            <Link
              href="/analytics"
              className="text-slate-300 hover:text-white"
            >
              Analytics
            </Link>

            <Link
              href="/assistant"
              className="text-slate-300 hover:text-white"
            >
              AI Assistant
            </Link>

            <Link
              href="/reports"
              className="font-semibold text-cyan-400"
            >
              Reports
            </Link>

          </nav>
        </div>
      </header>

      {/* MAIN CONTENT */}

      <div className="mx-auto max-w-5xl px-6 py-10">

        {/* PAGE TITLE */}

        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-cyan-400">
            Inspection Intelligence
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Inspection Reports
          </h1>

          <p className="mt-3 text-slate-400">
            Generate professional PDF reports containing
            inspection details, AI-predicted defects,
            and annotated image evidence.
          </p>
        </div>

        {/* ERROR */}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-800 bg-red-950/40 p-5 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {/* REPORT GENERATOR */}

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">

          <h2 className="text-xl font-semibold">
            Generate Inspection Report
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            Select an existing inspection and choose
            how many images to include.
          </p>

          <div className="mt-7 space-y-6">

            {/* INSPECTION SELECTOR */}

            <div>
              <label
                htmlFor="inspection"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Select Inspection
              </label>

              <select
                id="inspection"
                value={selectedId}
                disabled={loading || downloading}
                onChange={(event) =>
                  setSelectedId(event.target.value)
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm text-white"
              >

                {loading && (
                  <option value="">
                    Loading inspections...
                  </option>
                )}

                {!loading && inspections.length === 0 && (
                  <option value="">
                    No inspections found
                  </option>
                )}

                {inspections.map((inspection) => (
                  <option
                    key={inspection.id}
                    value={String(inspection.id)}
                  >
                    #{inspection.id} — {inspection.asset_name}
                  </option>
                ))}

              </select>
            </div>

            {/* IMAGE COUNT */}

            <div>
              <label
                htmlFor="previews"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Maximum Image Previews
              </label>

              <select
                id="previews"
                value={maxPreviews}
                disabled={downloading}
                onChange={(event) =>
                  setMaxPreviews(Number(event.target.value))
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm text-white"
              >
                <option value={4}>
                  4 — Short Report
                </option>

                <option value={8}>
                  8 — Standard Report
                </option>

                <option value={12}>
                  12 — Detailed Report
                </option>
              </select>
            </div>

            {/* ASSET INFORMATION */}

            {selectedInspection && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-5">

                <p className="text-xs font-semibold uppercase tracking-wide text-cyan-400">
                  Selected Infrastructure Asset
                </p>

                <h3 className="mt-2 text-lg font-semibold">
                  {selectedInspection.asset_name}
                </h3>

                <div className="mt-4 space-y-2 text-sm text-slate-400">
                  <p>
                    Inspection ID: {selectedInspection.id}
                  </p>

                  <p>
                    Location:{" "}
                    {selectedInspection.location || "Not specified"}
                  </p>

                  <p>
                    Status: {selectedInspection.status}
                  </p>
                </div>

              </div>
            )}

            {/* DOWNLOAD BUTTON */}

            <button
              type="button"
              onClick={() => void downloadReport()}
              disabled={!selectedInspection || downloading}
              className="w-full rounded-xl bg-cyan-500 px-6 py-4 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {downloading
                ? "Generating PDF..."
                : "Download PDF Report"}
            </button>

          </div>

        </section>

        {/* REPORT CONTENTS */}

        <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-900 p-6">

          <h2 className="text-lg font-semibold">
            Report Contents
          </h2>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">

            {[
              "Infrastructure asset details",
              "Inspection information",
              "AI-predicted defect counts",
              "Crack, spalling and moisture breakdown",
              "Annotated inspection imagery",
              "Detection confidence scores",
              "Bounding-box coordinates",
              "Model limitations and review notes",
            ].map((item) => (
              <div
                key={item}
                className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm text-slate-300"
              >
                <span className="mr-2 text-cyan-400">
                  ✓
                </span>
                {item}
              </div>
            ))}

          </div>
        </section>

        {/* DISCLAIMER */}

        <p className="mt-6 text-xs leading-6 text-slate-500">
          Reports contain preliminary AI predictions
          from stored inspection data. They are not
          certified structural engineering assessments.
        </p>

      </div>

    </main>
  );
}
