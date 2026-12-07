"""Paperclip Monday Worker: Weekly AI Content Research & Idea Seeding."""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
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

RESEARCH_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "report_title": {"type": "string"},
        "summary": {"type": "string"},
        "content_markdown": {"type": "string"},
        "ideas": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "platform": {"type": "string"},
                    "content_type": {"type": "string"},
                    "hook": {"type": "string"},
                    "visual_notes": {"type": "string"},
                },
                "required": ["title", "platform", "content_type", "hook"],
            },
        },
    },
    "required": ["report_title", "summary", "content_markdown", "ideas"],
}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="TAThouse Researcher Worker — generates weekly research reports and internal content ideas."
    )
    add_common_worker_args(parser)
    parser.add_argument(
        "--seed-ideas",
        type=int,
        default=3,
        help="Number of status='idea' content concepts to seed into content_items (default: 3, 0 to skip).",
    )
    return parser


def main() -> int:
    args = build_parser().parse_args()
    client = get_supabase_client()
    bundle = load_brand_bundle(client, args.brand)
    brand = bundle["brand"]

    recent_res = (
        client.table("content_items")
        .select("title, platform, status, scheduled_date")
        .eq("brand_id", brand["id"])
        .order("created_at", desc=True)
        .limit(15)
        .execute()
    )
    recent_items = recent_res.data or []

    today = dt.date.today()
    week_start = today - dt.timedelta(days=today.weekday())
    week_end = week_start + dt.timedelta(days=6)

    system_instruction = (
        "You are the Lead Content Strategist & Researcher for TAThouse. "
        "Return strict JSON matching the requested schema. Never invent external numbers "
        "unless grounded in the provided Brand Brain context."
    )

    user_prompt = (
        f"{format_brand_context_text(bundle)}\n\n"
        f"Reporting Week: {week_start.isoformat()} to {week_end.isoformat()}\n"
        f"Recent Pipeline Titles (avoid repeating exact angles):\n"
        f"{json.dumps(recent_items, indent=2)}\n\n"
        f"Generate:\n"
        f"1. A concise weekly content research report (`report_title`, `summary`, rich `content_markdown` "
        f"covering audience pain points, repeatable hook archetypes, myth-busting angles, and seasonal themes).\n"
        f"2. Exactly {max(0, args.seed_ideas)} fresh short-form/carousel content concepts in `ideas` "
        f"ready for the agency scriptwriter."
    )

    generated = generate_gemini_json(system_instruction, user_prompt, RESEARCH_SCHEMA)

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
            f"Research output failed compliance check: {json.dumps(compliance)}"
        )

    report_payload = {
        "brand_id": brand["id"],
        "report_type": "weekly_research",
        "title": generated["report_title"].strip(),
        "period_start": week_start.isoformat(),
        "period_end": week_end.isoformat(),
        "summary": generated["summary"].strip(),
        "content_markdown": generated["content_markdown"].strip(),
        "metrics": {
            "ideas_generated": len(generated.get("ideas", [])),
            "docs_source": bundle["docs_source"],
        },
        "is_client_visible": not args.internal_only,
    }

    ideas_payload: list[dict[str, Any]] = []
    for idea in generated.get("ideas", [])[: max(0, args.seed_ideas)]:
        idea_compliance = check_brand_compliance(
            brand["slug"],
            [idea.get("title"), idea.get("hook"), idea.get("visual_notes")],
        )
        if idea_compliance["status"] != "PASS":
            continue
        ideas_payload.append(
            {
                "brand_id": brand["id"],
                "title": idea["title"].strip(),
                "platform": idea.get("platform", "instagram_reel").strip(),
                "content_type": idea.get("content_type", "short_video").strip(),
                "status": "idea",
                "hook": idea.get("hook", "").strip() or None,
                "visual_notes": idea.get("visual_notes", "").strip() or None,
                "metadata": {"source": "paperclip-researcher", "week": week_start.isoformat()},
            }
        )

    if args.dry_run:
        print(
            json.dumps(
                {
                    "dry_run": True,
                    "brand_slug": brand["slug"],
                    "report": report_payload,
                    "ideas": ideas_payload,
                },
                indent=2,
            )
        )
        return 0

    saved_report = (client.table("reports").insert(report_payload).execute()).data or []
    saved_ideas = (
        (client.table("content_items").insert(ideas_payload).execute()).data or []
        if ideas_payload
        else []
    )

    print(
        json.dumps(
            {
                "status": "ok",
                "brand_slug": brand["slug"],
                "report_id": saved_report[0]["id"] if saved_report else None,
                "seeded_ideas_count": len(saved_ideas),
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
