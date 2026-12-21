
"use client";

import { useState, type FormEvent } from "react";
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

type AssistantResponse = {
  question: string;
  answer: string;
  model: string;
  total_inspections: number;
  total_images: number;
  analyzed_images: number;
  total_predicted_defects: number;
  disclaimer: string;
};

type HistoryItem = {
  id: number;
  question: string;
  response: AssistantResponse;
};

// ============================================================
// EXAMPLE QUESTIONS
// ============================================================

const SUGGESTED_QUESTIONS = [
  "Which inspection has the most predicted cracks?",
  "Summarize all the inspection findings.",
  "How many images have not been analyzed?",
  "Compare spalling and moisture predictions.",
];

// ============================================================
// ERROR HELPER
// ============================================================

async function getApiError(response: Response) {
  try {
    const result = await response.json();

    if (typeof result.detail === "string") {
      return result.detail;
    }
  } catch {
    // Ignore non-JSON response bodies.
  }

  return `Request failed: HTTP ${response.status}`;
}

// ============================================================
// MAIN ASSISTANT PAGE
// ============================================================

export default function AssistantPage() {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ----------------------------------------------------------
  // SUBMIT QUESTION
  // ----------------------------------------------------------

  async function askAssistant(event: FormEvent) {
    event.preventDefault();

    const trimmedQuestion = question.trim();

    if (trimmedQuestion.length < 3 || loading) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/v1/assistant/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            question: trimmedQuestion,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const result: AssistantResponse =
        await response.json();

      setHistory((previous) => [
        {
          id: Date.now(),
          question: trimmedQuestion,
          response: result,
        },
        ...previous,
      ]);

      setQuestion("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The AI assistant could not answer."
      );
    } finally {
      setLoading(false);
    }
  }

  // ----------------------------------------------------------
  // UI
  // ----------------------------------------------------------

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

          <nav className="flex gap-5 text-sm">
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
              className="font-semibold text-cyan-400"
            >
              AI Assistant
            </Link>
          </nav>
        </div>
      </header>

      {/* CONTENT */}

      <div className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-cyan-400">
            Inspection Intelligence
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            AI Inspection Assistant
          </h1>

          <p className="mt-3 max-w-3xl text-slate-400">
            Ask questions about inspection records,
            analyzed drone images, and AI-predicted
            infrastructure defects.
          </p>
        </div>

        {/* MODEL INFORMATION */}

        <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                Local LLM Intelligence
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                PostgreSQL-backed answers using Ollama.
              </p>
            </div>

            <span className="rounded-full border border-cyan-800 bg-cyan-950/40 px-3 py-1 text-xs text-cyan-300">
              Read-only database access
            </span>
          </div>
        </section>

        {/* SUGGESTED QUESTIONS */}

        <section className="mb-7">
          <h2 className="mb-3 text-sm font-semibold text-slate-300">
            Suggested questions
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            {SUGGESTED_QUESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setQuestion(suggestion)}
                disabled={loading}
                className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-4 text-left text-sm text-slate-300 transition hover:border-cyan-700 hover:text-white disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </section>

        {/* QUESTION FORM */}

        <form
          onSubmit={askAssistant}
          className="rounded-2xl border border-slate-800 bg-slate-900 p-6"
        >
          <label
            htmlFor="assistant-question"
            className="mb-3 block text-lg font-semibold"
          >
            Ask about your inspection data
          </label>

          <textarea
            id="assistant-question"
            value={question}
            onChange={(event) =>
              setQuestion(event.target.value)
            }
            placeholder="e.g. Which bridge has the highest number of predicted cracks?"
            maxLength={500}
            rows={4}
            disabled={loading}
            className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm text-white outline-none focus:border-cyan-500 disabled:opacity-50"
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Questions are answered independently using
              the current database snapshot.
            </p>

            <button
              type="submit"
              disabled={
                loading || question.trim().length < 3
              }
              className="rounded-lg bg-cyan-500 px-6 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading
                ? "Generating answer..."
                : "Ask AeroInspect AI"}
            </button>
          </div>
        </form>

        {/* ERRORS */}

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-800 bg-red-950/40 p-5 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {/* ANSWER HISTORY */}

        {history.length > 0 && (
          <section className="mt-8 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-semibold">
                Answers
              </h2>

              <button
                type="button"
                onClick={() => setHistory([])}
                className="text-sm text-slate-400 hover:text-white"
              >
                Clear answers
              </button>
            </div>

            {history.map((item) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"
              >
                <div className="border-b border-slate-800 bg-slate-950 p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    Your question
                  </p>

                  <p className="mt-2 font-medium text-white">
                    {item.question}
                  </p>
                </div>

                <div className="space-y-5 p-6">
                  <div>
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                      AI response
                    </p>

                    <div className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
                      {item.response.answer}
                    </div>
                  </div>

                  <div className="grid gap-3 border-t border-slate-800 pt-5 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        Inspections
                      </p>
                      <p className="mt-1 font-semibold">
                        {item.response.total_inspections}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Images
                      </p>
                      <p className="mt-1 font-semibold">
                        {item.response.total_images}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Analyzed images
                      </p>
                      <p className="mt-1 font-semibold">
                        {item.response.analyzed_images}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Predicted defects
                      </p>
                      <p className="mt-1 font-semibold">
                        {item.response.total_predicted_defects}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500">
                    Model: {item.response.model}
                  </div>

                  <p className="rounded-lg border border-amber-900/50 bg-amber-950/20 p-3 text-xs text-amber-200">
                    {item.response.disclaimer}
                  </p>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* FOOTER */}

        <footer className="mt-12 border-t border-slate-800 pt-5 text-center text-xs text-slate-500">
          AeroInspect AI · Local LLM Inspection Intelligence
        </footer>
      </div>
    </main>
  );
}
