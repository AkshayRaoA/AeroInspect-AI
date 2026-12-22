"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type HealthResponse = {
  status: string;
  service: string;
  version: string;
};

const API_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://127.0.0.1:8000";

const modules = [
  {
    title: "Inspections & AI Detection",
    description:
      "Manage inspections, upload images and detect cracks, spalling and moisture damage.",
    icon: "\u{1F50D}",
    href: "/inspections",
    action: "Open Inspections",
  },
  {
    title: "Inspection Analytics",
    description:
      "Explore predicted defect distributions, analysis coverage and inspection activity.",
    icon: "\u{1F4CA}",
    href: "/analytics",
    action: "View Analytics",
  },
  {
    title: "Inspection Reports",
    description:
      "Download PDF reports containing AI findings, confidence scores and annotated images.",
    icon: "\u{1F4C4}",
    href: "/reports",
    action: "Generate Reports",
  },
  {
    title: "AI Inspection Assistant",
    description:
      "Ask questions about recorded inspections and AI predictions using a local language model.",
    icon: "\u{1F916}",
    href: "/assistant",
    action: "Open Assistant",
  },
];

export default function Home() {
  const [health, setHealth] =
    useState<HealthResponse | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const checkBackend = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_URL}/api/v1/health`,
        {
          cache: "no-store",
        }
      );

      if (!response.ok) {
        throw new Error(
          `API returned HTTP ${response.status}`
        );
      }

      const data: HealthResponse =
        await response.json();

      if (data.status !== "healthy") {
        throw new Error(
          "Backend reported an unhealthy status"
        );
      }

      setHealth(data);
    } catch (err) {
      setHealth(null);

      setError(
        err instanceof Error
          ? err.message
          : "Connection failed"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  return (
    <main className="min-h-screen bg-slate-950 text-white">

      <header className="border-b border-slate-800 px-6 py-5">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-2xl font-bold tracking-tight">
            AeroInspect{" "}
            <span className="text-cyan-400">
              AI
            </span>
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-12">

        <section className="mb-10">

          <h2 className="mb-4 text-4xl font-bold">
            Infrastructure Inspection Dashboard
          </h2>

          <p className="max-w-3xl leading-relaxed text-slate-400">
            AI-powered infrastructure inspection,
            automated defect detection, inspection
            analytics and intelligent reporting.
          </p>

        </section>

        <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900 p-6">

          <div className="flex flex-wrap items-center justify-between gap-4">

            <div>
              <h3 className="text-xl font-semibold">
                Backend Status
              </h3>

              <p className="mt-1 text-sm text-slate-400">
                Live FastAPI health-check connection
              </p>
            </div>

            <button
              onClick={() => void checkBackend()}
              disabled={loading}
              className="rounded-lg bg-cyan-500 px-4 py-2 font-medium text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading
                ? "Checking..."
                : "Refresh Status"}
            </button>

          </div>

          <div
            role="status"
            aria-live="polite"
            className="mt-6 rounded-xl bg-slate-950 p-5"
          >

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

                <div className="flex items-center gap-2 font-semibold text-emerald-400">

                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />

                  Backend Connected

                </div>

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

              <Link
                key={module.href}
                href={module.href}
                className="group flex flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6 transition hover:border-cyan-500 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-cyan-400"
              >

                <div
                  aria-hidden="true"
                  className="mb-4 text-3xl"
                >
                  {module.icon}
                </div>

                <h4 className="mb-2 text-lg font-semibold">
                  {module.title}
                </h4>

                <p className="mb-6 flex-1 text-sm leading-relaxed text-slate-400">
                  {module.description}
                </p>

                <span className="inline-flex items-center gap-2 font-medium text-cyan-400">

                  {module.action}

                  <span
                    aria-hidden="true"
                    className="transition group-hover:translate-x-1"
                  >
                    {"\u2192"}
                  </span>

                </span>

              </Link>

            ))}

          </div>

        </section>

        <footer className="mt-14 border-t border-slate-800 pt-6 text-center text-sm text-slate-500">

          <p>
            AeroInspect AI - Drone Inspection &amp;
            Intelligence Platform
          </p>

          <p className="mt-2 text-xs">
            AI predictions require qualified human review.
          </p>

        </footer>

      </div>

    </main>
  );
}
