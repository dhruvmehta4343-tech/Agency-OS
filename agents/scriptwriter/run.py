"""Paperclip Worker: Compliant Script & Hinglish Caption Drafter."""

from __future__ import annotations

import argparse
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

SCRIPT_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "hook": {"type": "string"},
        "script_body": {"type": "string"},
        "caption": {"type": "string"},
        "visual_notes": {"type": "string"},
    },
    "required": ["title", "hook", "script_body", "caption", "visual_notes"],
}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="TAThouse Scriptwriter Worker — turns research/ideas into compliant scripts for approval."
    )
    add_common_worker_args(parser)
    parser.add_argument(
        "--topic",
        default=None,
        help="Optional explicit topic to draft instead of pulling status='idea' items.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=2,
        help="Maximum status='idea' items to draft in one run (default: 2).",
    )
    parser.add_argument(
        "--approved-for-client",
        action="store_true",
        help="Set status='client_review' instead of 'drafting' (use only after Paperclip approval gate).",
    )
    return parser


def main() -> int:
    args = build_parser().parse_args()
    client = get_supabase_client()
    bundle = load_brand_bundle(client, args.brand)
    brand = bundle["brand"]

    research_res = (
        client.table("reports")
        .select("title, summary, content_markdown")
        .eq("brand_id", brand["id"])
        .eq("report_type", "weekly_research")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    latest_research = (research_res.data or [None])[0]

    targets: list[dict[str, Any]] = []
    if args.topic:
        targets.append(
            {
                "id": None,
                "title": args.topic.strip(),
                "platform": "instagram_reel",
                "content_type": "short_video",
                "hook": None,
                "visual_notes": None,
            }
        )
    else:
        ideas_res = (
            client.table("content_items")
            .select("id, title, platform, content_type, hook, visual_notes")
            .eq("brand_id", brand["id"])
            .eq("status", "idea")
            .order("created_at", desc=False)
            .limit(max(1, args.limit))
            .execute()
        )
        targets = ideas_res.data or []

    if not targets:
        print(
            json.dumps(
                {
                    "status": "noop",
                    "brand_slug": brand["slug"],
                    "message": "No status='idea' items found and no --topic supplied.",
                },
                indent=2,
            )
        )
        return 0

    target_status = "client_review" if args.approved_for_client else "drafting"
    brand_context = format_brand_context_text(bundle)
    system_instruction = (
        "You are a Senior Short-Form Scriptwriter & Compliance Editor for TAThouse. "
        "Return strict JSON matching the requested schema. Obey all brand voice, Hinglish frame, "
        "and compliance guardrails."
    )

    results: list[dict[str, Any]] = []

    for item in targets:
        prompt = (
            f"{brand_context}\n\n"
            f"Latest Weekly Research Context:\n"
            f"{json.dumps(latest_research, indent=2) if latest_research else 'None cached'}\n\n"
            f"Draft a complete production-ready script for:\n"
            f"- Title/Concept: {item['title']}\n"
            f"- Platform: {item['platform']}\n"
            f"- Content Type: {item['content_type']}\n"
            f"- Existing Hook: {item.get('hook') or 'Generate a punchy 3-second hook'}\n"
            f"- Existing Visual Notes: {item.get('visual_notes') or 'Suggest clean kitchen/pack B-roll'}\n\n"
            f"Ensure `caption` follows all Hinglish short-form frame formatting rules if Better Nutrition."
        )

        draft = generate_gemini_json(system_instruction, prompt, SCRIPT_SCHEMA)
        compliance = check_brand_compliance(
            brand["slug"],
            [
                draft.get("title"),
                draft.get("hook"),
                draft.get("script_body"),
                draft.get("caption"),
                draft.get("visual_notes"),
            ],
        )

        if compliance["status"] != "PASS":
            results.append(
                {
                    "title": draft.get("title"),
                    "skipped": True,
                    "compliance": compliance,
                }
            )
            continue

        patch = {
            "title": draft["title"].strip(),
            "hook": draft["hook"].strip(),
            "script_body": draft["script_body"].strip(),
            "caption": draft["caption"].strip(),
            "visual_notes": draft["visual_notes"].strip(),
            "status": target_status,
        }

        if args.dry_run:
            results.append({"dry_run": True, "item_id": item["id"], "payload": patch})
            continue

        if item["id"]:
            updated = (
                client.table("content_items")
                .update(patch)
                .eq("brand_id", brand["id"])
                .eq("id", item["id"])
                .execute()
            ).data or []
            results.append({"updated": updated[0] if updated else None})
        else:
            insert_payload = {
                **patch,
                "brand_id": brand["id"],
                "platform": item["platform"],
                "content_type": item["content_type"],
                "metadata": {"source": "paperclip-scriptwriter"},
            }
            inserted = (
                client.table("content_items").insert(insert_payload).execute()
            ).data or []
            results.append({"inserted": inserted[0] if inserted else None})

    print(
        json.dumps(
            {
                "status": "ok",
                "brand_slug": brand["slug"],
                "target_status": target_status,
                "processed": len(results),
                "results": results,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
