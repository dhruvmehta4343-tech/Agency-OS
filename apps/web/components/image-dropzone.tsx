"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { ImagePlus, Link2, Loader2, Trash2, UploadCloud } from "lucide-react";
import {
  convertImageFileToWebP,
  formatBytesCompact,
  type ConvertedWebPResult,
} from "@/lib/image-webp";

interface ImageDropzoneProps {
  value: string;
  onChange: (nextUrl: string, converted?: ConvertedWebPResult) => void;
  uploadToServer?: (converted: ConvertedWebPResult) => Promise<string>;
  maxDimension?: number;
  label?: string;
  helperText?: string;
  showUrlInput?: boolean;
  previewRounded?: "square" | "circle";
}

export function ImageDropzone({
  value,
  onChange,
  uploadToServer,
  maxDimension = 1024,
  label = "Image (auto-converted to WebP)",
  helperText = "PNG, JPG, GIF, SVG, or WebP supported. Optimized automatically to WebP.",
  showUrlInput = true,
  previewRounded = "square",
}: ImageDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statsLabel, setStatsLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showUrlField, setShowUrlField] = useState(false);

  async function processFile(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(file.name)) {
      setError("Please select a valid image file.");
      return;
    }

    setError(null);
    setIsProcessing(true);
    try {
      const converted = await convertImageFileToWebP(file, {
        maxDimension,
        quality: 0.85,
      });
      let finalUrl = converted.dataUrl;
      if (uploadToServer) {
        finalUrl = await uploadToServer(converted);
      }
      onChange(finalUrl, converted);
      setStatsLabel(
        `WebP • ${formatBytesCompact(converted.webpSize)} (${converted.width}×${converted.height})`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed converting image to WebP.",
      );
    } finally {
      setIsProcessing(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    void processFile(file);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    void processFile(file);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
        {showUrlInput && (
          <button
            type="button"
            onClick={() => setShowUrlField((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-600 dark:text-emerald-400"
          >
            <Link2 className="h-3 w-3" />
            {showUrlField ? "Hide URL field" : "Paste image URL instead"}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-3 sm:p-4 transition ${
          isDragging
            ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
            : "border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/50"
        }`}
      >
        {value ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={value}
                alt="Preview"
                className={`h-14 w-14 object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0 ${
                  previewRounded === "circle" ? "rounded-full" : "rounded-xl"
                }`}
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                  Image ready
                </p>
                {statsLabel && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    {statsLabel}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {isProcessing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                Replace
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setStatsLabel(null);
                }}
                aria-label="Remove image"
                className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center gap-2">
            {/* Mobile-first tap button (always works reliably on touch screens) */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => inputRef.current?.click()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-100 active:scale-[0.99] transition dark:bg-slate-800 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {isProcessing ? (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              ) : (
                <UploadCloud className="h-4 w-4 text-emerald-600" />
              )}
              {isProcessing ? "Converting to WebP..." : "Tap to Upload Image"}
            </button>

            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
              or drag &amp; drop an image here
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {helperText}
            </p>
          </div>
        )}
      </div>

      {showUrlField && showUrlInput && (
        <input
          type="url"
          value={value.startsWith("data:") ? "" : value}
          onChange={(e) => {
            setStatsLabel(null);
            onChange(e.target.value);
          }}
          placeholder="https://example.com/logo.webp"
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      )}

      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
