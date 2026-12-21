
"use client";

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import AIImageAnalyzer from "@/components/AIImageAnalyzer";

// ============================================================
// API CONFIGURATION
// ============================================================

const API =
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://127.0.0.1:8000";

const MAX_FILE_SIZE = 15 * 1024 * 1024;

// ============================================================
// TYPES
// ============================================================

type Inspection = {
  id: number;
  asset_name: string;
  location: string | null;
  status: string;
  created_at: string;
};

type InspectionImage = {
  id: number;
  inspection_id: number;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  width: number;
  height: number;
  uploaded_at: string;
};

// ============================================================
// ERROR HANDLER
// ============================================================

async function getApiError(
  response: Response
): Promise<string> {
  try {
    const body = await response.json();

    if (typeof body.detail === "string") {
      return body.detail;
    }

    if (Array.isArray(body.detail)) {
      return body.detail
        .map((item: { msg?: string }) =>
          item.msg ?? "Validation error"
        )
        .join(", ");
    }
  } catch {
    // Non-JSON response
  }

  return `API returned HTTP ${response.status}`;
}

// ============================================================
// MAIN INSPECTIONS PAGE
// ============================================================

export default function InspectionsPage() {

  // ----------------------------------------------------------
  // INSPECTION STATE
  // ----------------------------------------------------------

  const [inspections, setInspections] =
    useState<Inspection[]>([]);

  const [selectedId, setSelectedId] =
    useState<number | null>(null);

  const [images, setImages] =
    useState<InspectionImage[]>([]);

  // ----------------------------------------------------------
  // FORM STATE
  // ----------------------------------------------------------

  const [assetName, setAssetName] = useState("");
  const [location, setLocation] = useState("");

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ----------------------------------------------------------
  // AI ANALYSIS STATE
  // ----------------------------------------------------------

  const [analysisImageId, setAnalysisImageId] =
    useState<number | null>(null);

  // ----------------------------------------------------------
  // LOADING STATES
  // ----------------------------------------------------------

  const [loading, setLoading] = useState(true);

  const [loadingImages, setLoadingImages] =
    useState(false);

  const [creating, setCreating] = useState(false);

  const [uploading, setUploading] = useState(false);

  // ----------------------------------------------------------
  // NOTIFICATIONS
  // ----------------------------------------------------------

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // ----------------------------------------------------------
  // SELECTED INSPECTION
  // ----------------------------------------------------------

  const selectedInspection = inspections.find(
    (inspection) => inspection.id === selectedId
  );

  // ==========================================================
  // LOAD EXISTING INSPECTIONS
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    async function loadInspections() {
      try {
        const response = await fetch(
          `${API}/api/v1/inspections?limit=100`,
          {
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error(
            await getApiError(response)
          );
        }

        const data: Inspection[] =
          await response.json();

        if (!cancelled) {
          setInspections(data);
          setSelectedId(data[0]?.id ?? null);
        }

      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load inspections"
          );
        }

      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadInspections();

    return () => {
      cancelled = true;
    };
  }, []);

  // ==========================================================
  // LOAD IMAGES FOR SELECTED INSPECTION
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    setImages([]);

    if (selectedId === null) {
      setLoadingImages(false);
      return;
    }

    async function loadImages() {
      setLoadingImages(true);

      try {
        const response = await fetch(
          `${API}/api/v1/inspections/${selectedId}/images`,
          {
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error(
            await getApiError(response)
          );
        }

        const data: InspectionImage[] =
          await response.json();

        if (!cancelled) {
          setImages(data);
        }

      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load images"
          );
        }

      } finally {
        if (!cancelled) {
          setLoadingImages(false);
        }
      }
    }

    void loadImages();

    return () => {
      cancelled = true;
    };

  }, [selectedId]);

  // ==========================================================
  // CREATE NEW INSPECTION
  // ==========================================================

  async function createInspection(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!assetName.trim()) {
      setError("Please enter an asset name.");
      return;
    }

    setCreating(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API}/api/v1/inspections`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            asset_name: assetName.trim(),
            location: location.trim() || null,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          await getApiError(response)
        );
      }

      const created: Inspection =
        await response.json();

      setInspections((previous) => [
        created,
        ...previous,
      ]);

      setSelectedId(created.id);

      // Clear previous AI analysis
      setAnalysisImageId(null);

      setAssetName("");
      setLocation("");

      setMessage(
        `Inspection #${created.id} created successfully.`
      );

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to create inspection"
      );

    } finally {
      setCreating(false);
    }
  }

  // ==========================================================
  // SELECT EXISTING INSPECTION
  // ==========================================================

  function selectInspection(inspectionId: number) {

    setSelectedId(inspectionId);

    // Remove previous AI analysis panel
    setAnalysisImageId(null);

    setSelectedFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    setError("");
    setMessage("");
  }

  // ==========================================================
  // UPLOAD DRONE IMAGE
  // ==========================================================

  async function uploadImage(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!selectedFile || selectedId === null) {
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError(
        "The selected image exceeds the 15 MB limit."
      );
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    const formData = new FormData();

    formData.append("file", selectedFile);

    try {
      const response = await fetch(
        `${API}/api/v1/inspections/${selectedId}/images`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.ok) {
        throw new Error(
          await getApiError(response)
        );
      }

      const uploaded: InspectionImage =
        await response.json();

      setImages((previous) => [
        uploaded,
        ...previous,
      ]);

      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setMessage(
        "Drone image uploaded successfully."
      );

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Image upload failed"
      );

    } finally {
      setUploading(false);
    }
  }

  // ==========================================================
  // IMAGE URL
  // ==========================================================

  function imageUrl(imageId: number) {
    return `${API}/api/v1/images/${imageId}/file`;
  }

  // ==========================================================
  // SELECT IMAGE FOR AI ANALYSIS
  // ==========================================================

  function selectImageForAnalysis(imageId: number) {

    setAnalysisImageId(imageId);

    setError("");
    setMessage("");
  }

  // ==========================================================
  // PAGE UI
  // ==========================================================

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">

      {/* ================================================== */}
      {/* HEADER */}
      {/* ================================================== */}

      <header className="border-b border-slate-800 px-6 py-5">

        <div className="mx-auto flex max-w-7xl items-center justify-between">

          <a
            href="/"
            className="text-2xl font-bold"
          >
            AeroInspect{" "}
            <span className="text-cyan-400">
              AI
            </span>
          </a>

          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">
            AI Inspection Platform
          </span>

        </div>

      </header>

      {/* ================================================== */}
      {/* MAIN CONTENT */}
      {/* ================================================== */}

      <div className="mx-auto max-w-7xl px-6 py-10">

        <div className="mb-8">

          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-cyan-400">
            Drone Inspection Intelligence
          </p>

          <h1 className="text-3xl font-bold">
            Inspection Workspace
          </h1>

          <p className="mt-3 text-slate-400">
            Create inspections, upload drone imagery,
            detect infrastructure defects, and review
            AI-generated predictions.
          </p>

        </div>

        {/* ================================================== */}
        {/* ERROR MESSAGE */}
        {/* ================================================== */}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-800 bg-red-950/50 p-4 text-red-300"
          >
            {error}
          </div>
        )}

        {/* ================================================== */}
        {/* SUCCESS MESSAGE */}
        {/* ================================================== */}

        {message && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-800 bg-emerald-950/40 p-4 text-emerald-300"
          >
            {message}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">

          {/* ============================================== */}
          {/* LEFT SIDEBAR */}
          {/* ============================================== */}

          <aside className="space-y-6">

            {/* CREATE INSPECTION */}

            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">

              <h2 className="mb-5 text-lg font-semibold">
                New Inspection
              </h2>

              <form
                onSubmit={createInspection}
                className="space-y-4"
              >

                <div>
                  <label
                    htmlFor="asset-name"
                    className="mb-2 block text-sm text-slate-300"
                  >
                    Asset Name
                  </label>

                  <input
                    id="asset-name"
                    required
                    minLength={2}
                    maxLength={150}
                    value={assetName}
                    onChange={(e) =>
                      setAssetName(e.target.value)
                    }
                    placeholder="e.g. Highway Bridge A"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="asset-location"
                    className="mb-2 block text-sm text-slate-300"
                  >
                    Location
                  </label>

                  <input
                    id="asset-location"
                    value={location}
                    onChange={(e) =>
                      setLocation(e.target.value)
                    }
                    placeholder="e.g. Bengaluru"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 outline-none focus:border-cyan-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full rounded-lg bg-cyan-500 px-4 py-3 font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  {creating
                    ? "Creating..."
                    : "+ Create Inspection"}
                </button>

              </form>

            </section>

            {/* ============================================== */}
            {/* EXISTING INSPECTIONS */}
            {/* ============================================== */}

            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">

              <h2 className="mb-4 text-lg font-semibold">
                Existing Inspections
              </h2>

              {loading ? (
                <p className="text-sm text-slate-400">
                  Loading inspections...
                </p>

              ) : inspections.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No inspections found.
                  Create your first inspection.
                </p>

              ) : (
                <div className="space-y-3">

                  {inspections.map((inspection) => (

                    <button
                      key={inspection.id}
                      type="button"
                      disabled={uploading}
                      onClick={() =>
                        selectInspection(inspection.id)
                      }
                      className={`w-full rounded-xl border p-4 text-left transition ${
                        selectedId === inspection.id
                          ? "border-cyan-500 bg-cyan-950/30"
                          : "border-slate-800 bg-slate-950 hover:border-slate-600"
                      }`}
                    >

                      <p className="font-medium">
                        {inspection.asset_name}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Inspection ID: {inspection.id}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {inspection.location || "No location"}
                      </p>

                      <span className="mt-3 inline-block rounded-full bg-slate-800 px-2 py-1 text-xs text-slate-300">
                        {inspection.status}
                      </span>

                    </button>

                  ))}

                </div>
              )}

            </section>

          </aside>

          {/* ============================================== */}
          {/* MAIN INSPECTION CONTENT */}
          {/* ============================================== */}

          <section className="space-y-6">

            {!selectedInspection ? (

              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
                Create or select an inspection to get started.
              </div>

            ) : (

              <>

                {/* ====================================== */}
                {/* INSPECTION DETAILS */}
                {/* ====================================== */}

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">

                  <p className="text-sm text-cyan-400">
                    Inspection #{selectedInspection.id}
                  </p>

                  <h2 className="mt-2 text-2xl font-bold">
                    {selectedInspection.asset_name}
                  </h2>

                  <p className="mt-2 text-sm text-slate-400">
                    Location:{" "}
                    {selectedInspection.location || "Not set"}
                  </p>

                  <p className="mt-1 text-sm text-slate-400">
                    Status: {selectedInspection.status}
                  </p>

                </div>

                {/* ====================================== */}
                {/* UPLOAD DRONE IMAGE */}
                {/* ====================================== */}

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">

                  <h2 className="mb-2 text-xl font-semibold">
                    Upload Drone Image
                  </h2>

                  <p className="mb-5 text-sm text-slate-400">
                    Supported formats: JPG, PNG and WebP.
                    Maximum size: 15 MB.
                  </p>

                  <form
                    onSubmit={uploadImage}
                    className="space-y-4"
                  >

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) =>
                        setSelectedFile(
                          event.target.files?.[0] ?? null
                        )
                      }
                      className="block w-full rounded-xl border border-dashed border-slate-600 bg-slate-950 p-5 text-sm text-slate-300 file:mr-4 file:rounded-md file:border-0 file:bg-slate-800 file:px-4 file:py-2 file:text-white"
                    />

                    {selectedFile && (

                      <p className="text-sm text-slate-400">
                        Selected: {selectedFile.name} (
                        {(
                          selectedFile.size /
                          1024 /
                          1024
                        ).toFixed(2)}{" "}
                        MB)
                      </p>

                    )}

                    <button
                      type="submit"
                      disabled={!selectedFile || uploading}
                      className="rounded-lg bg-cyan-500 px-6 py-3 font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                    >
                      {uploading
                        ? "Uploading..."
                        : "Upload Image"}
                    </button>

                  </form>

                </div>

                {/* ====================================== */}
                {/* INSPECTION GALLERY */}
                {/* ====================================== */}

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">

                  <div className="mb-6 flex items-center justify-between">

                    <h2 className="text-xl font-semibold">
                      Inspection Gallery
                    </h2>

                    <span className="rounded-full bg-slate-800 px-3 py-1 text-xs">
                      {images.length}{" "}
                      {images.length === 1
                        ? "image"
                        : "images"}
                    </span>

                  </div>

                  {loadingImages ? (

                    <p className="text-slate-400">
                      Loading images...
                    </p>

                  ) : images.length === 0 ? (

                    <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-slate-400">
                      No images uploaded for this inspection yet.
                    </div>

                  ) : (

                    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">

                      {images.map((image) => (

                        <div
                          key={image.id}
                          className={`overflow-hidden rounded-xl border bg-slate-950 ${
                            analysisImageId === image.id
                              ? "border-cyan-500"
                              : "border-slate-800"
                          }`}
                        >

                          {/* ORIGINAL IMAGE */}

                          <img
                            src={imageUrl(image.id)}
                            alt={image.original_filename}
                            loading="lazy"
                            className="h-44 w-full object-cover"
                          />

                          {/* IMAGE INFORMATION */}

                          <div className="space-y-2 p-4">

                            <p
                              title={image.original_filename}
                              className="truncate text-sm font-medium"
                            >
                              {image.original_filename}
                            </p>

                            <p className="text-xs text-slate-400">
                              Image ID: {image.id}
                            </p>

                            <p className="text-xs text-slate-400">
                              {image.width} × {image.height} px
                            </p>

                            <p className="text-xs text-slate-400">
                              {(
                                image.size_bytes /
                                1024
                              ).toFixed(1)}{" "}
                              KB
                            </p>

                            {/* VIEW ORIGINAL */}

                            <a
                              href={imageUrl(image.id)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block pt-2 text-sm font-medium text-cyan-400 hover:underline"
                            >
                              View Original Image →
                            </a>

                            {/* ================================== */}
                            {/* NEW: ANALYZE WITH AI BUTTON */}
                            {/* ================================== */}

                            <button
                              type="button"
                              onClick={() =>
                                selectImageForAnalysis(image.id)
                              }
                              className={`mt-3 block w-full rounded-lg px-4 py-3 text-sm font-semibold transition ${
                                analysisImageId === image.id
                                  ? "bg-emerald-500 text-slate-950"
                                  : "bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                              }`}
                            >
                              {analysisImageId === image.id
                                ? "✓ Selected for AI Analysis"
                                : "Analyze with AI"}
                            </button>

                          </div>

                        </div>

                      ))}

                    </div>

                  )}

                </div>

                {/* ====================================== */}
                {/* NEW: AI DEFECT ANALYSIS PANEL */}
                {/* ====================================== */}

                {analysisImageId !== null &&
                  images.some(
                    (image) =>
                      image.id === analysisImageId
                  ) && (

                    <AIImageAnalyzer
                      key={analysisImageId}
                      imageId={analysisImageId}
                    />

                  )}

              </>

            )}

          </section>

        </div>

        {/* ================================================== */}
        {/* FOOTER */}
        {/* ================================================== */}

        <footer className="mt-14 border-t border-slate-800 pt-6 text-center text-sm text-slate-500">

          AeroInspect AI — AI-Powered Drone Inspection
          & Intelligence Platform

        </footer>

      </div>

    </main>
  );
}
