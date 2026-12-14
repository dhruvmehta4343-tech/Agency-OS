import type { ContentItem } from "@/types/database";
import { getContentMetadata } from "@/types/database";
import { PIPELINE_STAGES, getPlatformLabel } from "@/lib/constants";

export function exportScriptsToPDF(items: ContentItem[], brandName: string) {
  if (typeof window === "undefined" || !items || items.length === 0) return;

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Please allow pop-ups to generate and view script PDFs.");
    return;
  }

  const currentDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const getStageMeta = (status: string) => {
    return PIPELINE_STAGES.find((s) => s.value === status) ?? {
      label: status,
      badgeClass: "bg-slate-100 text-slate-800",
    };
  };

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${brandName} Scripts Export - ${currentDate}</title>
  <style>
    @page {
      size: A4;
      margin: 18mm 15mm 18mm 15mm;
    }
    *, *:before, *:after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 13px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 24px;
    }
    .brand-title {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #0f172a;
      margin: 0;
    }
    .subtitle {
      font-size: 12px;
      color: #64748b;
      margin-top: 2px;
    }
    .export-meta {
      text-align: right;
      font-size: 11px;
      color: #64748b;
    }
    .script-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 18px;
      margin-bottom: 24px;
      page-break-inside: avoid;
      background: #ffffff;
    }
    .script-card:last-child {
      margin-bottom: 0;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 12px;
      padding-bottom: 10px;
      border-bottom: 1px solid #e2e8f0;
    }
    .script-title {
      font-size: 16px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 4px 0;
    }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 600;
      text-transform: capitalize;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      white-space: nowrap;
    }
    .badge-approved { background: #ecfdf5; color: #065f46; border-color: #a7f3d0; }
    .badge-shooting { background: #fff7ed; color: #9a3412; border-color: #fed7aa; }
    .badge-editing { background: #faf5ff; color: #6b21a8; border-color: #e9d5ff; }
    .badge-client_review { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
    .badge-drafting { background: #fffbeb; color: #92400e; border-color: #fde68a; }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      background: #f8fafc;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 14px;
      font-size: 11px;
    }
    .meta-item strong {
      display: block;
      color: #64748b;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .meta-item span {
      color: #1e293b;
      font-weight: 600;
    }

    .section-box {
      margin-top: 12px;
    }
    .section-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #475569;
      margin-bottom: 4px;
    }
    .hook-box {
      background: #ecfdf5;
      border-left: 4px solid #10b981;
      padding: 10px 14px;
      border-radius: 0 6px 6px 0;
      font-size: 13px;
      font-weight: 600;
      color: #064e3b;
    }
    .script-body {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11.5px;
      line-height: 1.6;
      white-space: pre-wrap;
      word-break: break-word;
      color: #1e293b;
    }
    .caption-box, .notes-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px;
      font-size: 12px;
      color: #334155;
    }
    .footer-stamp {
      margin-top: 30px;
      text-align: center;
      font-size: 10px;
      color: #94a3b8;
      border-top: 1px solid #e2e8f0;
      padding-top: 12px;
    }
    @media print {
      .no-print { display: none !important; }
      body { background: #fff; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="position: sticky; top: 0; background: #0f172a; color: #fff; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; z-index: 999;">
    <div>
      <strong>Ready to Print / Save as PDF</strong> — ${items.length} script${items.length > 1 ? "s" : ""} prepared.
    </div>
    <button onclick="window.print()" style="background: #10b981; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; cursor: pointer;">
      Print / Save to PDF
    </button>
  </div>

  <div style="padding: 20px;">
    <div class="header">
      <div>
        <h1 class="brand-title">${brandName}</h1>
        <div class="subtitle">TAThouse Production Pipeline & Script Sheet</div>
      </div>
      <div class="export-meta">
        <div><strong>Exported:</strong> ${currentDate}</div>
        <div><strong>Total Scripts:</strong> ${items.length}</div>
      </div>
    </div>

    ${items
      .map((item) => {
        const stage = getStageMeta(item.status);
        const platformLabel = getPlatformLabel(item.platform);
        const badgeClass =
          item.status === "approved"
            ? "badge-approved"
            : item.status === "shooting"
            ? "badge-shooting"
            : item.status === "editing"
            ? "badge-editing"
            : item.status === "client_review"
            ? "badge-client_review"
            : item.status === "drafting"
            ? "badge-drafting"
            : "";

        return `
      <div class="script-card">
        <div class="card-header">
          <div>
            <h2 class="script-title">${escapeHtml(item.title)}</h2>
          </div>
          <span class="badge ${badgeClass}">${escapeHtml(stage.label)}</span>
        </div>

        <div class="meta-grid">
          <div class="meta-item">
            <strong>Platform</strong>
            <span>${escapeHtml(platformLabel)}</span>
          </div>
          <div class="meta-item">
            <strong>Content Type</strong>
            <span>${escapeHtml(item.content_type || "N/A")}</span>
          </div>
          <div class="meta-item">
            <strong>Scheduled Date</strong>
            <span>${item.scheduled_date ? escapeHtml(item.scheduled_date) : "Unscheduled"}</span>
          </div>
          <div class="meta-item">
            <strong>Pillar</strong>
            <span>${item.metadata ? escapeHtml(getContentMetadata(item.metadata).pillar ?? "General") : "General"}</span>
          </div>
        </div>

        ${
          item.hook
            ? `
        <div class="section-box">
          <div class="section-label">Hook</div>
          <div class="hook-box">${escapeHtml(item.hook)}</div>
        </div>
        `
            : ""
        }

        ${
          item.script_body
            ? `
        <div class="section-box">
          <div class="section-label">Script Body / Dialogue</div>
          <div class="script-body">${escapeHtml(item.script_body)}</div>
        </div>
        `
            : ""
        }

        ${
          item.caption
            ? `
        <div class="section-box">
          <div class="section-label">Caption / Post Text</div>
          <div class="caption-box">${escapeHtml(item.caption)}</div>
        </div>
        `
            : ""
        }

        ${
          item.visual_notes
            ? `
        <div class="section-box">
          <div class="section-label">Visual & Shooting Notes</div>
          <div class="notes-box">${escapeHtml(item.visual_notes)}</div>
        </div>
        `
            : ""
        }
      </div>
      `;
      })
      .join("")}

    <div class="footer-stamp">
      Generated by TAThouse Creative Operations Platform • ${brandName} Workspace
    </div>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 400);
    };
  </script>
</body>
</html>`;

  printWindow.document.write(htmlContent);
  printWindow.document.close();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
