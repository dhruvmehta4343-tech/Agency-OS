"use client";

import { useState } from "react";
import {
  ExternalLink,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import type { ContentReference } from "@/types/database";

interface ContentAssetsDisplayProps {
  references?: ContentReference[];
  rawDataUrl?: string | null;
  editedDraftUrl?: string | null;
  publishedUrl?: string | null;
  isClientView?: boolean;
  compact?: boolean;
}

export function ContentAssetsDisplay({
  references = [],
  rawDataUrl,
  editedDraftUrl,
  publishedUrl,
  isClientView = false,
  compact = false,
}: ContentAssetsDisplayProps) {
  const [lightboxImage, setLightboxImage] = useState<ContentReference | null>(
    null,
  );

  const visibleReferences = references;
  const hasLinks =
    Boolean(!isClientView && rawDataUrl) ||
    Boolean(editedDraftUrl) ||
    Boolean(publishedUrl);

  if (visibleReferences.length === 0 && !hasLinks) {
    return null;
  }

  return (
    <div className={compact ? "space-y-2.5" : "space-y-4"}>
      {hasLinks && (
        <div className="flex flex-wrap items-center gap-2">
          {!isClientView && rawDataUrl && (
            <a
              href={rawDataUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition"
            >
              <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
              Raw Data (Drive)
              <ExternalLink className="h-3 w-3 text-slate-400" />
            </a>
          )}

          {editedDraftUrl && (
            <a
              href={editedDraftUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-800 hover:bg-purple-100 transition"
            >
              <Film className="h-3.5 w-3.5 text-purple-600" />
              Edited Draft (Drive)
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {publishedUrl && (
            <a
              href={publishedUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
            >
              <Video className="h-3.5 w-3.5 text-emerald-600" />
              Instagram / Final Render
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {visibleReferences.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
            References ({visibleReferences.length})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {visibleReferences.map((ref) => {
              const isVisual = ref.type === "image" || ref.type === "ai_visual";
              if (isVisual) {
                return (
                  <button
                    key={ref.id}
                    type="button"
                    onClick={() => setLightboxImage(ref)}
                    className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 text-left hover:border-emerald-400 transition"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ref.url}
                      alt={ref.title}
                      className="h-12 w-12 rounded-lg object-cover shrink-0 bg-slate-100 border border-slate-100"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                        {ref.type === "ai_visual" ? (
                          <>
                            <Sparkles className="h-2.5 w-2.5" />
                            Gemini AI Visual
                          </>
                        ) : (
                          <>
                            <ImageIcon className="h-2.5 w-2.5" />
                            Photo Reference
                          </>
                        )}
                      </span>
                      <p className="text-xs font-medium text-slate-800 truncate group-hover:text-emerald-700">
                        {ref.title}
                      </p>
                    </div>
                  </button>
                );
              }

              return (
                <a
                  key={ref.id}
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 hover:border-emerald-400 hover:text-emerald-700 transition"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate font-medium">{ref.title}</span>
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                </a>
              );
            })}
          </div>
        </div>
      )}

      {lightboxImage && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/80 p-4 flex items-center justify-center"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-2xl w-full rounded-2xl bg-white p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900 truncate">
                {lightboxImage.title}
              </h4>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="max-h-[70vh] w-full rounded-xl object-contain bg-slate-100"
            />
            {lightboxImage.prompt && (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-lg p-2.5">
                <strong>Prompt:</strong> {lightboxImage.prompt}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
