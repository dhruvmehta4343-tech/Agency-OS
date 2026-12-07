"""Shared Supabase, Brand Brain, and compliance helpers for TAThouse MCP & workers."""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from supabase import Client, create_client

REPO_ROOT = Path(__file__).resolve().parents[2]
BRANDS_DIR = REPO_ROOT / "brands"

VALID_CONTENT_STATUSES = (
    "idea",
    "drafting",
    "client_review",
    "approved",
    "shooting",
    "editing",
    "scheduled",
    "published",
)

VALID_REPORT_TYPES = (
    "weekly_research",
    "weekly_analytics",
    "campaign",
    "audit",
)

VALID_DOC_TYPES = (
    "positioning",
    "products",
    "skill",
    "guideline",
    "other",
)

BETTER_NUTRITION_BANNED_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(
            r"\b(artificially\s+fortified|chemically\s+enriched|nutrients\s+added\s+in\s+factory|sprayed\s+with\s+vitamins)\b",
            re.IGNORECASE,
        ),
        "Fortification confusion: describe products as naturally biofortified at the seed and soil level and XRF lab-verified.",
    ),
    (
        re.compile(
            r"\b(cures\s+diabetes|reverses\s+diabetes|treats\s+anemia|prevents\s+disease|guaranteed\s+weight\s+loss|medicine\s+in\s+your\s+roti)\b",
            re.IGNORECASE,
        ),
        "Unapproved medical/disease claim: frame around daily energy, steady energy release, and bridging everyday micronutrient gaps.",
    ),
    (
        re.compile(
            r"\b(100%\s+disease-free|best\s+in\s+the\s+world|eliminates\s+all\s+deficiencies)\b",
            re.IGNORECASE,
        ),
        "Absolute/unverified superlative: use verifiable claims (up to 2X Zinc & Iron, XRF lab-verified, 24,000+ farmer network).",
    ),
]


def load_repo_env() -> None:
    """Load root .env and apps/web/.env.local (without overwriting explicit env vars)."""
    for candidate in (REPO_ROOT / ".env", REPO_ROOT / "apps" / "web" / ".env.local"):
        if candidate.exists():
            load_dotenv(candidate, override=False)


def get_supabase_client() -> Client:
    """Instantiate a Supabase service-role client for MCP & worker routines."""
    load_repo_env()
    url = (os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").strip()
    service_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()

    if not url or not service_key:
        raise RuntimeError(
            "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment/.env."
        )

    return create_client(url, service_key)


def resolve_brand(client: Client, brand_slug: str) -> dict[str, Any]:
    """Resolve a brand tenant row by slug or raise ValueError."""
    slug = (brand_slug or "").strip()
    if not slug:
        raise ValueError("brand_slug is required.")

    response = (
        client.table("brands")
        .select("id, slug, name, industry, website_url, settings")
        .eq("slug", slug)
        .limit(1)
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise ValueError(f"Brand '{slug}' was not found in public.brands.")
    return rows[0]


def check_brand_compliance(
    brand_slug: str,
    texts: list[str | None],
) -> dict[str, Any]:
    """Validate draft text against brand compliance rules before saving."""
    combined = " ".join(part.strip() for part in texts if part and part.strip())
    flags: list[dict[str, str]] = []

    if brand_slug == "better-nutrition" and combined:
        for pattern, guidance in BETTER_NUTRITION_BANNED_PATTERNS:
            for match in pattern.finditer(combined):
                flags.append(
                    {
                        "phrase": match.group(0),
                        "guidance": guidance,
                    }
                )

    return {
        "status": "PASS" if not flags else "NEEDS_REVISION",
        "flags": flags,
    }


def read_local_brand_brain(brand_slug: str) -> list[dict[str, Any]]:
    """Read local Brand Brain files under brands/<brand_slug>/ for seeding or fallback."""
    brand_dir = BRANDS_DIR / brand_slug
    if not brand_dir.exists():
        return []

    docs: list[dict[str, Any]] = []
    positioning_path = brand_dir / "positioning.md"
    if positioning_path.exists():
        docs.append(
            {
                "slug": "positioning",
                "title": f"{brand_slug} Brand Positioning",
                "doc_type": "positioning",
                "content": positioning_path.read_text(encoding="utf-8"),
                "metadata": {"source": f"brands/{brand_slug}/positioning.md"},
            }
        )

    products_path = brand_dir / "products.json"
    if products_path.exists():
        docs.append(
            {
                "slug": "products",
                "title": f"{brand_slug} Product Catalog & Nutrition Claims",
                "doc_type": "products",
                "content": products_path.read_text(encoding="utf-8"),
                "metadata": {"source": f"brands/{brand_slug}/products.json"},
            }
        )

    skills_dir = brand_dir / "skills"
    if skills_dir.exists():
        for skill_file in sorted(skills_dir.glob("*.md")):
            docs.append(
                {
                    "slug": f"skill-{skill_file.stem}",
                    "title": f"Skill: {skill_file.stem}",
                    "doc_type": "skill",
                    "content": skill_file.read_text(encoding="utf-8"),
                    "metadata": {
                        "source": f"brands/{brand_slug}/skills/{skill_file.name}"
                    },
                }
            )

    return docs
