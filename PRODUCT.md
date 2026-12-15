# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: the agency team behind TAThouse (roles `agency_admin`, `agency_member`), who manage every brand's content pipeline day-to-day: planning, drafting, review, scheduling, reporting, and running the AI chatbot. Situation: a working dashboard, used daily across many brands, where scanability of the pipeline tracker and calendar matters more than presentation.
Secondary: client users (role `client`), each bound to exactly one brand, who use the client portal to read production progress, approve or request edits on scripts, and view reports. The client portal is a read/approve surface, not a workspace.

## Product Purpose

TAThouse (Agency OS) is a multi-tenant social media production, approval, reporting, and AI orchestration platform. It gives an agency one place to run each client brand's content pipeline end-to-end (idea → drafting → client_review → approved → shooting → editing → scheduled → published), share a strictly scoped view with the client, and attach AI assistants (Gemini) and automation agents to the workflow. Success means the agency can run a brand's full content operation here, and the client can track and approve production without email threads.

## Positioning

The mechanism that separates it: a single Supabase backend with per-brand Row-Level Security isolates every operational table by `brand_id`, and database-level guards hide `status = 'idea'` items from clients while restricting client writes to approval/feedback fields only. The agency works in one system that also exposes a client-safe read/approve surface of the same data — the client never sees in-house pipeline states like "idea". No neighboring product copies this split truthfully without its tenant guardrails.

## Operating Context

- Content lifecycle tracked as the 8-stage pipeline above; stages carry semantic labels and are shown as status badges everywhere.
- Brand "Brand Brain" files (`brands/<brand-slug>/` — positioning.md, products.json, skills/*.md) are synced into Supabase `brand_docs` and feed the AI chatbots and per-brand AI training (pillars/compliance rules).
- Internal surfaces: pipeline tracker, content calendar, reports viewer, read/write Gemini chat, integrations (Google Calendar/Drive, Meta/Instagram), per-brand settings.
- Client surfaces (portal): script previewer with Approve / Request Edits, live production tracker (idea-hidden), client-visible reports, read-only scoped Gemini chat.
- Automation layer: Python FastMCP server (`packages/mcp-server/`) and Paperclip worker agents (researcher, scriptwriter, analytics) run on a schedule with human approval gates; they write through the same Supabase tools.
- Hosting: Vercel (root directory `apps/web`, Mumbai region `bom1`), Supabase in `ap-south-1`. Live site is `tathouse-studio.vercel.app`.

## Capabilities and Constraints

- Roles: `agency_admin` and `agency_member` span all brands; `client` is bound to one `brand_id`.
- Tenant isolation via RLS on every operational table is a hard invariant; it must be preserved by any change.
- The `idea` status is never exposed to the client portal (query `.neq("status", "idea")` plus a post-filter on safe items); client updates are restricted to approval/feedback fields.
- First live brand is Better Nutrition (naturally biofortified staples, XRF lab-verified claims); the system is built to scale to more brands.
- No-emoji rule in UI copy; no violet/purple in the UI palette (design constraint from the approved redesign spec).
- AI chat: internal chat may read and write; the client chat is strictly read-only and scoped to its brand's public-safe data.
- No test infrastructure existed until recently; vitest + Testing Library has been added (`apps/web/tests/`) alongside the modernization plan.
- Undecided: how far automation (agent triggers, report digests) is considered part of the web product versus the ops layer.

## Brand Commitments

- Product name TAThouse (workspace "Agency OS"); Better Nutrition is the seeded reference brand with fixed factual claims ("naturally biofortified at the seed/soil level", "XRF lab-verified") that must never be overwritten by UI or AI copy.
- Better Nutrition short-form captions follow intentional brand formatting: lowercase style, noun-only capitalization, no trailing punctuation, 2–5 word frames — UI copy must not "fix" these.

## Evidence on Hand

- `README.md` (architecture, phases, setup), `GEMINI.md` (workspace rules), `brands/better-nutrition/positioning.md` (brand positioning and claims), `docs/superpowers/specs/2026-12-14-redesign-design.md` and `docs/superpowers/plans/2026-12-14-modernization-plan.md` (approved UI direction).
- No marketing assets, testimonials, or case studies exist yet; do not fabricate any.

## Product Principles

1. Client truth is bounded: clients see a scoped, guarded view of the same data the agency works in — never raw pipeline states or internal fields.
2. One system of record per brand; UI, agents, and AI all read and write the same tenant-scoped Supabase tables.
3. Operate-mode surfaces: internal screens are work tools — scanability, consistency, and the real daily usage scene beat novelty.
4. Constraints are load-bearing: RLS isolation, idea-status hiding, and client write-scoping survive every refactor.

## Accessibility & Inclusion

No explicit requirements recorded. Default to WCAG-grade contrast and keyboard-reachable controls in the UI; the agency dashboard and client portal are used on desktop and mobile web (responsive targets 375/768/1024/1440px).
