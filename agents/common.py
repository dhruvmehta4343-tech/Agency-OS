"""Shared utilities for TAThouse Paperclip worker scripts."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
MCP_SERVER_DIR = REPO_ROOT / "packages" / "mcp-server"
if str(MCP_SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(MCP_SERVER_DIR))

from supabase_helpers import (  # noqa: E402
    check_brand_compliance,
    get_supabase_client,
    load_repo_env,
    read_local_brand_brain,
    resolve_brand,
)


def get_gemini_model() -> str:
    """Return configured Gemini model, defaulting to gemini-2.5-flash for low-cost worker runs."""
    return (os.getenv("GEMINI_MODEL") or "").strip() or "gemini-2.5-flash"


def add_common_worker_args(parser: argparse.ArgumentParser) -> None:
    """Attach standard Paperclip CLI options to a worker parser."""
    load_repo_env()
    default_brand = (os.getenv("DEFAULT_BRAND_SLUG") or "better-nutrition").strip()
    parser.add_argument(
        "--brand",
        default=default_brand,
        help=f"Target brand slug (default: {default_brand})",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run generation and validation without writing records to Supabase.",
    )
    parser.add_argument(
        "--internal-only",
        action="store_true",
        help="Mark generated reports with is_client_visible=false.",
    )


def load_brand_bundle(client: Any, brand_slug: str) -> dict[str, Any]:
    """Load brand metadata and Brand Brain docs (with local file fallback)."""
    brand = resolve_brand(client, brand_slug)
    docs_res = (
        client.table("brand_docs")
        .select("slug, title, doc_type, content, metadata")
        .eq("brand_id", brand["id"])
        .order("doc_type")
        .execute()
    )
    docs = docs_res.data or []
    source = "supabase"

    if not docs:
        docs = read_local_brand_brain(brand["slug"])
        source = "local_fallback"

    return {
        "brand": brand,
        "docs": docs,
        "docs_source": source,
    }


def format_brand_context_text(bundle: dict[str, Any]) -> str:
    """Serialize brand metadata, guardrails, and Brand Brain snippets for prompts."""
    brand = bundle["brand"]
    docs = bundle["docs"]

    doc_sections = "\n\n".join(
        f"### [{d.get('doc_type', 'other')}] {d.get('title', d.get('slug', 'Doc'))}\n{d.get('content', '')}"
        for d in docs
    )

    bn_guardrails = ""
    if brand["slug"] == "better-nutrition":
        bn_guardrails = (
            "\nSTRICT BETTER NUTRITION GUARDRAILS:\n"
            "- Always describe products as naturally biofortified at the seed/soil level and XRF lab-verified.\n"
            "- NEVER use 'artificially fortified', 'chemically enriched', 'nutrients added in factory', "
            "'sprayed with vitamins', or disease cure claims.\n"
            "- Hinglish short-form captions MUST be lowercase (capitalizing only key nouns/terms), "
            "stripped of trailing punctuation, and broken into 2-5 word frames.\n"
        )

    return (
        f"Brand: {brand['name']} (slug: {brand['slug']})\n"
        f"Industry: {brand.get('industry') or 'N/A'}\n"
        f"Website: {brand.get('website_url') or 'N/A'}\n"
        f"{bn_guardrails}\n"
        f"Brand Brain Documents (source: {bundle['docs_source']}):\n{doc_sections}"
    )


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    fence_match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL)
    if fence_match:
        return fence_match.group(1).strip()
    return cleaned


def _resolve_freellmapi_config() -> tuple[str, str, str]:
    """Return (base_url, api_key, model) for local FreeLLMAPI gateway."""
    base_url = (os.getenv("FREELLMAPI_BASE_URL") or "http://127.0.0.1:31415/v1").strip().rstrip("/")
    model = (os.getenv("FREELLMAPI_MODEL") or "auto").strip() or "auto"
    api_key = (os.getenv("FREELLMAPI_API_KEY") or "").strip()
    if not api_key:
        claude_settings = Path.home() / ".claude" / "settings.json"
        if claude_settings.exists():
            try:
                cfg = json.loads(claude_settings.read_text(encoding="utf-8"))
                api_key = str(cfg.get("env", {}).get("ANTHROPIC_AUTH_TOKEN", "")).strip()
            except Exception:
                api_key = ""
    return base_url, api_key, model


def _generate_freellmapi_json(
    system_instruction: str,
    user_prompt: str,
    response_schema: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Call local FreeLLMAPI OpenAI-compatible endpoint and parse JSON object."""
    import urllib.request

    base_url, api_key, model = _resolve_freellmapi_config()
    if not api_key:
        raise RuntimeError(
            "FREELLMAPI_API_KEY is missing and no token was found in ~/.claude/settings.json."
        )

    schema_note = ""
    if response_schema is not None:
        schema_note = (
            "\n\nReturn ONLY a valid JSON object matching this schema:\n"
            f"{json.dumps(response_schema)}"
        )

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_instruction + schema_note},
            {"role": "user", "content": user_prompt},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.4,
    }
    req = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        body = json.loads(resp.read().decode("utf-8"))

    choices = body.get("choices") or []
    if not choices:
        raise ValueError(f"Empty choices from FreeLLMAPI: {body}")
    text = str(choices[0].get("message", {}).get("content") or "")
    parsed = json.loads(_strip_json_fences(text))
    if not isinstance(parsed, dict):
        raise ValueError("Expected JSON object response from FreeLLMAPI.")
    return parsed


def generate_gemini_json(
    system_instruction: str,
    user_prompt: str,
    response_schema: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Call Google GenAI Interactions API (with optional FreeLLMAPI local fallback)."""
    load_repo_env()
    provider = (os.getenv("LLM_PROVIDER") or "gemini").strip().lower()
    fallback_enabled = (os.getenv("FREELLMAPI_FALLBACK") or "true").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }

    if provider == "freellmapi":
        return _generate_freellmapi_json(system_instruction, user_prompt, response_schema)

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        if fallback_enabled:
            return _generate_freellmapi_json(system_instruction, user_prompt, response_schema)
        raise RuntimeError(
            "GEMINI_API_KEY is missing. Set it in .env before executing agent generation."
        )

    from google import genai

    genai_client = genai.Client(api_key=api_key)
    kwargs: dict[str, Any] = {
        "model": get_gemini_model(),
        "system_instruction": system_instruction,
        "input": user_prompt,
        "store": False,
    }
    if response_schema is not None:
        kwargs["response_format"] = response_schema

    try:
        interaction = genai_client.interactions.create(**kwargs)
    except Exception as exc:
        if not fallback_enabled:
            raise
        print(f"[agents/common] Gemini call failed ({exc}); falling back to FreeLLMAPI...")
        return _generate_freellmapi_json(system_instruction, user_prompt, response_schema)

    text = getattr(interaction, "output_text", None) or ""
    if not text and getattr(interaction, "steps", None):
        for step in interaction.steps:
            if getattr(step, "type", None) == "model_output":
                for block in getattr(step, "content", []) or []:
                    if getattr(block, "type", None) == "text":
                        text += getattr(block, "text", "")

    parsed = json.loads(_strip_json_fences(text))
    if not isinstance(parsed, dict):
        raise ValueError("Expected JSON object response from Gemini.")
    return parsed


__all__ = [
    "add_common_worker_args",
    "check_brand_compliance",
    "format_brand_context_text",
    "generate_gemini_json",
    "get_gemini_model",
    "get_supabase_client",
    "load_brand_bundle",
]
