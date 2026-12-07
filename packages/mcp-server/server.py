"""TAThouse FastMCP Server exposing multi-tenant Supabase tools to Paperclip agents."""

from __future__ import annotations

import os
from typing import Any

from fastmcp import FastMCP

from supabase_helpers import (
    VALID_CONTENT_STATUSES,
    VALID_DOC_TYPES,
    VALID_REPORT_TYPES,
    check_brand_compliance,
    get_supabase_client,
    load_repo_env,
    read_local_brand_brain,
    resolve_brand,
)

load_repo_env()

mcp = FastMCP(
    name=os.getenv("MCP_SERVER_NAME", "tathouse-supabase"),
    instructions=(
        "Multi-tenant TAThouse MCP server backed by Supabase. "
        "Every tool strictly scopes reads and writes to the resolved brand_id. "
        "Respect Better Nutrition biofortification compliance (natural seed/soil level, "
        "XRF lab-verified; never artificially fortified or chemically enriched)."
    ),
)


@mcp.tool()
def get_brand_docs(
    brand_slug: str = "better-nutrition",
    doc_type: str | None = None,
    query: str | None = None,
) -> dict[str, Any]:
    """Read Brand Brain documents (positioning, products, skills, guidelines) for a brand."""
    client = get_supabase_client()
    brand = resolve_brand(client, brand_slug)

    db_query = (
        client.table("brand_docs")
        .select("id, slug, title, doc_type, content, metadata, updated_at")
        .eq("brand_id", brand["id"])
        .order("doc_type")
    )

    if doc_type:
        if doc_type not in VALID_DOC_TYPES:
            raise ValueError(f"Invalid doc_type '{doc_type}'. Must be one of {VALID_DOC_TYPES}.")
        db_query = db_query.eq("doc_type", doc_type)

    rows = (db_query.limit(25).execute()).data or []

    if query and query.strip():
        tokens = [tok.lower() for tok in query.strip().split() if len(tok) > 1]
        filtered = [
            row
            for row in rows
            if any(
                tok
                in f"{row.get('title', '')} {row.get('slug', '')} {row.get('content', '')}".lower()
                for tok in tokens
            )
        ]
        rows = filtered or rows

    return {
        "brand": {"id": brand["id"], "slug": brand["slug"], "name": brand["name"]},
        "count": len(rows),
        "docs": rows,
    }


@mcp.tool()
def sync_brand_docs_from_disk(
    brand_slug: str = "better-nutrition",
) -> dict[str, Any]:
    """Sync local brands/<brand_slug>/ files into public.brand_docs in Supabase."""
    client = get_supabase_client()
    brand = resolve_brand(client, brand_slug)
    local_docs = read_local_brand_brain(brand["slug"])
    if not local_docs:
        return {
            "brand_slug": brand["slug"],
            "synced": 0,
            "message": f"No files found under brands/{brand['slug']}/.",
        }

    payload = [{**doc, "brand_id": brand["id"]} for doc in local_docs]
    response = (
        client.table("brand_docs")
        .upsert(payload, on_conflict="brand_id,slug")
        .execute()
    )
    rows = response.data or []
    return {
        "brand_slug": brand["slug"],
        "synced": len(rows),
        "slugs": [doc["slug"] for doc in local_docs],
    }


@mcp.tool()
def get_content_calendar(
    brand_slug: str = "better-nutrition",
    status: str | None = None,
    limit: int = 20,
) -> dict[str, Any]:
    """Fetch content calendar & pipeline items for a brand."""
    client = get_supabase_client()
    brand = resolve_brand(client, brand_slug)
    bounded_limit = max(1, min(limit, 50))

    db_query = (
        client.table("content_items")
        .select(
            "id, title, platform, content_type, status, scheduled_date, hook, caption, client_feedback, updated_at"
        )
        .eq("brand_id", brand["id"])
        .order("scheduled_date", desc=False)
        .order("updated_at", desc=True)
        .limit(bounded_limit)
    )

    if status:
        if status not in VALID_CONTENT_STATUSES:
            raise ValueError(
                f"Invalid status '{status}'. Must be one of {VALID_CONTENT_STATUSES}."
            )
        db_query = db_query.eq("status", status)

    rows = (db_query.execute()).data or []
    return {
        "brand_slug": brand["slug"],
        "count": len(rows),
        "items": rows,
    }


@mcp.tool()
def add_script_draft(
    brand_slug: str,
    title: str,
    platform: str = "instagram_reel",
    content_type: str = "short_video",
    status: str = "drafting",
    hook: str | None = None,
    script_body: str | None = None,
    caption: str | None = None,
    visual_notes: str | None = None,
    scheduled_date: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Insert a compliant script draft or content concept into public.content_items."""
    if not title or not title.strip():
        raise ValueError("title is required.")
    if status not in VALID_CONTENT_STATUSES:
        raise ValueError(
            f"Invalid status '{status}'. Must be one of {VALID_CONTENT_STATUSES}."
        )

    client = get_supabase_client()
    brand = resolve_brand(client, brand_slug)

    compliance = check_brand_compliance(
        brand["slug"], [title, hook, script_body, caption, visual_notes]
    )
    if compliance["status"] != "PASS":
        raise ValueError(
            f"Compliance gate failed for {brand['slug']}: {compliance['flags']}"
        )

    row_payload = {
        "brand_id": brand["id"],
        "title": title.strip(),
        "platform": platform.strip(),
        "content_type": content_type.strip(),
        "status": status,
        "hook": hook.strip() if hook else None,
        "script_body": script_body.strip() if script_body else None,
        "caption": caption.strip() if caption else None,
        "visual_notes": visual_notes.strip() if visual_notes else None,
        "scheduled_date": scheduled_date.strip() if scheduled_date else None,
        "metadata": metadata or {"source": "fastmcp"},
    }

    response = client.table("content_items").insert(row_payload).execute()
    created = (response.data or [None])[0]
    return {
        "brand_slug": brand["slug"],
        "compliance": compliance,
        "item": created,
    }


@mcp.tool()
def update_content_status(
    brand_slug: str,
    content_id: str,
    status: str,
    client_feedback: str | None = None,
) -> dict[str, Any]:
    """Update the pipeline status (and optional feedback) for an existing content item."""
    if status not in VALID_CONTENT_STATUSES:
        raise ValueError(
            f"Invalid status '{status}'. Must be one of {VALID_CONTENT_STATUSES}."
        )

    client = get_supabase_client()
    brand = resolve_brand(client, brand_slug)

    patch: dict[str, Any] = {"status": status}
    if client_feedback is not None:
        patch["client_feedback"] = client_feedback.strip() or None

    response = (
        client.table("content_items")
        .update(patch)
        .eq("brand_id", brand["id"])
        .eq("id", content_id)
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise ValueError(
            f"Content item '{content_id}' not found for brand '{brand['slug']}'."
        )
    return {"brand_slug": brand["slug"], "updated": rows[0]}


@mcp.tool()
def save_report(
    brand_slug: str,
    report_type: str,
    title: str,
    content_markdown: str,
    summary: str | None = None,
    period_start: str | None = None,
    period_end: str | None = None,
    metrics: dict[str, Any] | None = None,
    is_client_visible: bool = True,
) -> dict[str, Any]:
    """Save a weekly research, analytics, campaign, or audit report to public.reports."""
    if report_type not in VALID_REPORT_TYPES:
        raise ValueError(
            f"Invalid report_type '{report_type}'. Must be one of {VALID_REPORT_TYPES}."
        )
    if not title.strip() or not content_markdown.strip():
        raise ValueError("Both title and content_markdown are required.")

    client = get_supabase_client()
    brand = resolve_brand(client, brand_slug)

    compliance = check_brand_compliance(
        brand["slug"], [title, summary, content_markdown]
    )
    if compliance["status"] != "PASS":
        raise ValueError(
            f"Compliance gate failed for {brand['slug']} report: {compliance['flags']}"
        )

    payload = {
        "brand_id": brand["id"],
        "report_type": report_type,
        "title": title.strip(),
        "period_start": period_start,
        "period_end": period_end,
        "summary": summary.strip() if summary else None,
        "content_markdown": content_markdown.strip(),
        "metrics": metrics or {},
        "is_client_visible": is_client_visible,
    }

    response = client.table("reports").insert(payload).execute()
    created = (response.data or [None])[0]
    return {"brand_slug": brand["slug"], "report": created}


@mcp.tool()
def get_latest_reports(
    brand_slug: str = "better-nutrition",
    report_type: str | None = None,
    limit: int = 5,
) -> dict[str, Any]:
    """Fetch recent reports for a brand."""
    client = get_supabase_client()
    brand = resolve_brand(client, brand_slug)
    bounded_limit = max(1, min(limit, 20))

    db_query = (
        client.table("reports")
        .select(
            "id, report_type, title, period_start, period_end, summary, content_markdown, metrics, is_client_visible, created_at"
        )
        .eq("brand_id", brand["id"])
        .order("period_end", desc=True)
        .order("created_at", desc=True)
        .limit(bounded_limit)
    )

    if report_type:
        if report_type not in VALID_REPORT_TYPES:
            raise ValueError(
                f"Invalid report_type '{report_type}'. Must be one of {VALID_REPORT_TYPES}."
            )
        db_query = db_query.eq("report_type", report_type)

    rows = (db_query.execute()).data or []
    return {"brand_slug": brand["slug"], "count": len(rows), "reports": rows}


def main() -> None:
    transport = os.getenv("MCP_TRANSPORT", "stdio").strip() or "stdio"
    mcp.run(transport=transport)


if __name__ == "__main__":
    main()
