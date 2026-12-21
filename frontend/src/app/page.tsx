
"use client";

import { useCallback, useEffect, useState } from "react";

type HealthResponse = {
  status: string;
  service: string;
  version: string;
};

const API_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://127.0.0.1:8000";

export default function Home() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkBackend = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_URL}/api/v1/health`, {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`API returned HTTP ${response.status}`);
      }

      const data: HealthResponse = await response.json();

      if (data.status !== "healthy") {
        throw new Error("Backend reported an unhealthy status");
      }

      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(
        err instanceof Error ? err.message : "Connection failed"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  const modules = [
    {
      title: "AI Defect Detection",
      description: "Analyze drone imagery using computer vision.",
      icon: "🔍",
    },
    {
      title: "Inspection Management",
      description: "Organize assets, inspections, and findings.",
      icon: "📋",
    },
    {
      title: "Geospatial Analytics",
      description: "Visualize defect locations and inspection trends.",
      icon: "🗺️",
    },
    {
      title: "AI Inspection Agent",
      description: "Ask questions and generate inspection reports.",
      icon: "🤖",
    },
  ];

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 px-6 py-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">
            AeroInspect <span className="text-cyan-400">AI</span>
          </h1>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">
            Development
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-12">
        <section className="mb-10">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-cyan-400">
            Inspection Intelligence Platform
          </p>
          <h2 className="mb-4 text-4xl font-bold">
            Infrastructure Inspection Dashboard
          </h2>
          <p className="max-w-2xl text-slate-400">
            AI-powered drone inspection, anomaly detection,
            geospatial analytics, and intelligent reporting.
          </p>
        </section>

        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-semibold">Backend Status</h3>
              <p className="mt-1 text-sm text-slate-400">
                Live FastAPI health-check connection
              </p>
            </div>

            <button
              onClick={() => void checkBackend()}
              disabled={loading}
              className="rounded-lg bg-cyan-500 px-4 py-2 font-medium text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading ? "Checking..." : "Refresh Status"}
            </button>
          </div>

          <div className="mt-6 rounded-xl bg-slate-950 p-5">
            {loading ? (
              <p className="text-amber-400">
                Connecting to backend...
              </p>
            ) : error ? (
              <div>
                <p className="font-semibold text-red-400">
                  Backend Disconnected
                </p>
                <p className="mt-2 text-sm text-slate-400">
                  {error}
                </p>
              </div>
            ) : (
              <div>
                <p className="font-semibold text-emerald-400">
                  ● Backend Connected
                </p>
                <p className="mt-2 text-slate-300">
                  Service: {health?.service}
                </p>
                <p className="text-slate-400">
                  Version: {health?.version}
                </p>
              </div>
            )}
          </div>
        </section>

        <section>
          <h3 className="mb-6 text-2xl font-bold">
            Platform Modules
          </h3>

          <div className="grid gap-6 md:grid-cols-2">
            {modules.map((module) => (
              <div
                key={module.title}
                className="rounded-2xl border border-slate-800 bg-slate-900 p-6"
              >
                <div className="mb-4 text-3xl">{module.icon}</div>

                <h4 className="mb-2 text-lg font-semibold">
                  {module.title}
                </h4>

                <p className="mb-5 text-sm text-slate-400">
                  {module.description}
                </p>

                <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-400">
                  Coming Soon
                </span>
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-14 border-t border-slate-800 pt-6 text-center text-sm text-slate-500">
          AeroInspect AI — Drone Inspection & Intelligence Platform
        </footer>
      </div>
    </main>
  );
}
