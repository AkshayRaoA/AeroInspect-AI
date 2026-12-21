
"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";

const API =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://127.0.0.1:8000";

type Detection = {
  id: number;
  class_id: number;
  defect_type: string;
  confidence: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

type Analysis = {
  id: number;
  image_id: number;
  model_name: string;
  confidence_threshold: number;
  processing_ms: number;
  analyzed_at: string;
  annotated_url: string;
  detections: Detection[];
};

type Props = {
  imageId: number;
};

async function getError(response: Response): Promise<string> {
  try {
    const body = await response.json();

    if (typeof body.detail === "string") {
      return body.detail;
    }
  } catch {
    // Non-JSON error response
  }

  return `API returned HTTP ${response.status}`;
}

export default function AIImageAnalyzer({ imageId }: Props) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [confidence, setConfidence] = useState("0.25");

  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");

  // Retrieve the latest stored analysis for this image
  useEffect(() => {
    const controller = new AbortController();

    async function loadPreviousAnalysis() {
      setLoading(true);
      setAnalysis(null);
      setError("");

      try {
        const response = await fetch(
          `${API}/api/v1/images/${imageId}/analysis/latest`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        // 404 means this image has not been analyzed yet
        if (response.status === 404) return;

        if (!response.ok) {
          throw new Error(await getError(response));
        }

        const data: Analysis = await response.json();

        if (!controller.signal.aborted) {
          setAnalysis(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load previous analysis"
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadPreviousAnalysis();

    return () => controller.abort();
  }, [imageId]);

  // Run the trained YOLO model
  async function analyzeImage() {
    if (analyzing) return;

    setAnalyzing(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/v1/images/${imageId}/analyze?conf=${confidence}`,
        {
          method: "POST",
        }
      );

      if (!response.ok) {
        throw new Error(await getError(response));
      }

      const data: Analysis = await response.json();

      setAnalysis(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "AI analysis failed"
      );
    } finally {
      setAnalyzing(false);
    }
  }

  const originalUrl =
    `${API}/api/v1/images/${imageId}/file`;

  const annotatedUrl = analysis
    ? `${API}${analysis.annotated_url}`
    : null;

  return (
    <section className="rounded-2xl border border-cyan-900 bg-slate-900 p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-cyan-400">
            Computer Vision
          </p>

          <h2 className="mt-1 text-2xl font-bold text-white">
            AI Defect Analysis
          </h2>

          <p className="mt-2 text-sm text-slate-400">
            Image ID: {imageId}
          </p>
        </div>

        <span className="rounded-full bg-cyan-950 px-3 py-1 text-xs text-cyan-300">
          Custom YOLO26
        </span>
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label
            htmlFor="confidence"
            className="mb-2 block text-sm text-slate-300"
          >
            Confidence threshold
          </label>

          <select
            id="confidence"
            value={confidence}
            disabled={analyzing}
            onChange={(event) => setConfidence(event.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-white"
          >
            <option value="0.10">10% — Exploratory</option>
            <option value="0.25">25% — Default</option>
            <option value="0.50">50% — More selective</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void analyzeImage()}
          disabled={analyzing || loading}
          className="rounded-lg bg-cyan-500 px-6 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
        >
          {analyzing ? "Analyzing image..." : "Analyze with AI"}
        </button>
      </div>

      <p className="mb-6 text-xs text-slate-400">
        Lower thresholds can reveal more potential defects but may
        also increase false positives. Predictions require review.
      </p>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-red-800 bg-red-950/40 p-4 text-sm text-red-300"
        >
          {error}
        </div>
      )}

      {loading && (
        <p className="mb-6 text-sm text-slate-400">
          Checking previous analysis...
        </p>
      )}

      {!loading && !analysis && !error && (
        <div className="mb-6 rounded-lg border border-dashed border-slate-700 p-5 text-sm text-slate-400">
          No previous analysis found. Click Analyze with AI to
          process this image.
        </div>
      )}

      {analysis && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-950 p-5">
              <p className="text-sm text-slate-400">
                Predicted Defects
              </p>

              <p className="mt-2 text-3xl font-bold text-cyan-400">
                {analysis.detections.length}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950 p-5">
              <p className="text-sm text-slate-400">
                Analysis Time
              </p>

              <p className="mt-2 text-2xl font-bold text-white">
                {analysis.processing_ms.toFixed(0)} ms
              </p>
            </div>

            <div className="rounded-xl bg-slate-950 p-5">
              <p className="text-sm text-slate-400">
                Confidence Threshold
              </p>

              <p className="mt-2 text-2xl font-bold text-white">
                {(analysis.confidence_threshold * 100).toFixed(0)}%
              </p>
            </div>
          </div>

          <div className="mb-8 grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="mb-3 text-lg font-semibold">
                Original Image
              </h3>

              <img
                src={originalUrl}
                alt="Original inspection"
                className="w-full rounded-xl border border-slate-700"
              />
            </div>

            <div>
              <h3 className="mb-3 text-lg font-semibold">
                AI Annotated Image
              </h3>

              {annotatedUrl && (
                <a
                  href={annotatedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src={annotatedUrl}
                    alt="AI annotated defect predictions"
                    className="w-full rounded-xl border border-cyan-800"
                  />
                </a>
              )}
            </div>
          </div>

          <div>
            <h3 className="mb-4 text-lg font-semibold">
              Detection Results
            </h3>

            {analysis.detections.length === 0 ? (
              <p className="rounded-lg bg-slate-950 p-5 text-sm text-slate-400">
                No defects detected at this threshold.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950 text-slate-400">
                    <tr>
                      <th className="p-3">Defect</th>
                      <th className="p-3">Confidence</th>
                      <th className="p-3">Bounding Box (pixels)</th>
                    </tr>
                  </thead>

                  <tbody>
                    {analysis.detections.slice(0, 30).map((d) => (
                      <tr
                        key={d.id}
                        className="border-t border-slate-800"
                      >
                        <td className="p-3 capitalize">
                          {d.defect_type}
                        </td>

                        <td className="p-3">
                          {(d.confidence * 100).toFixed(1)}%
                        </td>

                        <td className="p-3 text-xs text-slate-400">
                          [{d.x1.toFixed(0)}, {d.y1.toFixed(0)},
                          {" "}{d.x2.toFixed(0)}, {d.y2.toFixed(0)}]
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {analysis.detections.length > 30 && (
                  <p className="p-3 text-xs text-slate-400">
                    Showing the first 30 predictions.
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="mt-5 text-xs text-slate-500">
            Analysis #{analysis.id} · Model: {analysis.model_name}
            {" · "}Results are AI predictions, not confirmed
            structural assessments.
          </p>
        </>
      )}
    </section>
  );
}
