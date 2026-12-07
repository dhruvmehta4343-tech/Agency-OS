"""Paperclip Friday Worker: Weekly Pipeline & Performance Analytics Reporter."""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

AGENTS_DIR = Path(__file__).resolve().parents[1]
if str(AGENTS_DIR) not in sys.path:
    sys.path.insert(0, str(AGENTS_DIR))

from common import (  # noqa: E402
    add_common_worker_args,
    check_brand_compliance,
    format_brand_context_text,
    generate_gemini_json,
    get_supabase_client,
    load_brand_bundle,
)

ANALYTICS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "report_title": {"type": "string"},
        "summary": {"type": "string"},
        "content_markdown": {"type": "string"},
    },
    "required": ["report_title", "summary", "content_markdown"],
}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="TAThouse Analytics Worker — compiles weekly production & channel reports."
    )
    add_common_worker_args(parser)
    parser.add_argument(
        "--days",
        type=int,
        default=7,
        help="Lookback window in days (default: 7).",
    )
    parser.add_argument(
        "--metrics-file",
        default=None,
        help="Optional path to a JSON file containing verified social platform metrics (reach, views, saves, etc.).",
    )
    return parser


def main() -> int:
    args = build_parser().parse_args()
    client = get_supabase_client()
    bundle = load_brand_bundle(client, args.brand)
    brand = bundle["brand"]

    today = dt.date.today()
    period_start = today - dt.timedelta(days=max(1, args.days) - 1)

    items_res = (
        client.table("content_items")
        .select("id, title, platform, content_type, status, scheduled_date, approved_at, updated_at")
        .eq("brand_id", brand["id"])
        .execute()
    )
    all_items = items_res.data or []

    status_counts = dict(Counter(item["status"] for item in all_items))
    platform_counts = dict(Counter(item["platform"] for item in all_items))
    published_items = [item for item in all_items if item["status"] == "published"]
    awaiting_client_review = status_counts.get("client_review", 0)

    external_metrics: dict[str, Any] = {}
    if args.metrics_file:
        metrics_path = Path(args.metrics_file)
        external_metrics = json.loads(metrics_path.read_text(encoding="utf-8"))

    computed_metrics: dict[str, Any] = {
        "window_days": args.days,
        "total_pipeline_items": len(all_items),
        "published_total": len(published_items),
        "awaiting_client_review": awaiting_client_review,
        "status_breakdown": status_counts,
        "platform_breakdown": platform_counts,
        **external_metrics,
    }

    system_instruction = (
        "You are an Analytics Lead writing a clear, client-ready weekly report for TAThouse. "
        "ONLY cite numbers explicitly present in the supplied metrics JSON. Never invent reach, "
        "views, or engagement figures if external channel metrics were not provided."
    )

    user_prompt = (
        f"{format_brand_context_text(bundle)}\n\n"
        f"Reporting Period: {period_start.isoformat()} to {today.isoformat()}\n"
        f"Verified Computed & Channel Metrics JSON:\n{json.dumps(computed_metrics, indent=2)}\n\n"
        f"Published Titles Sample:\n"
        f"{json.dumps(published_items[:10], indent=2)}\n\n"
        f"Write a crisp executive report (`report_title`, `summary`, `content_markdown`) covering:\n"
        f"- Production velocity & client review queue status\n"
        f"- Channel performance (if external metrics were supplied) or content mix highlights\n"
        f"- Top 3 actionable next-week priorities aligned with brand guardrails."
    )

    generated = generate_gemini_json(system_instruction, user_prompt, ANALYTICS_SCHEMA)
    compliance = check_brand_compliance(
        brand["slug"],
        [
            generated.get("report_title"),
            generated.get("summary"),
            generated.get("content_markdown"),
        ],
    )
    if compliance["status"] != "PASS":
        raise RuntimeError(
            f"Analytics report failed compliance check: {json.dumps(compliance)}"
        )

    report_payload = {
        "brand_id": brand["id"],
        "report_type": "weekly_analytics",
        "title": generated["report_title"].strip(),
        "period_start": period_start.isoformat(),
        "period_end": today.isoformat(),
        "summary": generated["summary"].strip(),
        "content_markdown": generated["content_markdown"].strip(),
        "metrics": computed_metrics,
        "is_client_visible": not args.internal_only,
    }

    if args.dry_run:
        print(json.dumps({"dry_run": True, "report": report_payload}, indent=2))
        return 0

    saved = (client.table("reports").insert(report_payload).execute()).data or []
    print(
        json.dumps(
            {
                "status": "ok",
                "brand_slug": brand["slug"],
                "report_id": saved[0]["id"] if saved else None,
                "metrics": computed_metrics,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
