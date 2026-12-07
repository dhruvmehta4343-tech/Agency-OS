# Agency OS — Workspace Rules

## Project Overview
We are building a multi-tenant **Super Social Media Manager (Agency OS)** starting with **Better Nutrition** (India's biofortified staples brand: 2X zinc/iron/protein atta, Low GI rice, unpolished dals, millets, XRF lab-verified). It must scale cleanly to future agency clients.

## Tech Stack & Constraints
- **Frontend & API:** Next.js (App Router, TypeScript, Tailwind CSS) inside `apps/web`, hosted on Vercel.
- **Database & Auth:** Supabase (PostgreSQL + Supabase Auth + Row-Level Security). Do NOT use GitHub Markdown files as a live database.
- **AI Backend:** Official `@google/genai` SDK (Node.js) using Gemini models (`gemini-2.5-flash` for routine chat/formatting/tool-calling). Never expose `GEMINI_API_KEY` on the client side.
- **Agent Orchestration:** Paperclip (`paperclipai/paperclip`) for org charts, scheduled routines, budget caps, and human approval gates.
- **MCP Server:** Python `fastmcp` inside `packages/mcp-server/` exposing database read/write tools to Paperclip agents.
- **Resource Constraint:** Target machine has 16GB RAM. Do NOT introduce heavy local Docker stacks or local LLMs. Offload DB to Supabase and AI to Gemini API.

## Multi-Tenant Security Invariants (STRICT)
- Every operational table (`brand_docs`, `content_items`, `reports`, `chat_messages`) MUST include `brand_id`.
- Every Supabase query in the Client Portal and `/api/chat/client` MUST enforce `brand_id` isolation via Supabase RLS and explicit server-side checks.
- Clients have **Read + Comment + Approve** access only. Never expose `status = 'idea'` items to clients.
- Agency team (`agency_admin`, `agency_member`) has **Read + Write + Trigger** access across brands.

## Better Nutrition Brand Guardrails
- Always describe products as **naturally biofortified at the seed/soil level** and **XRF lab-verified**.
- NEVER claim products are "artificially fortified" or "chemically enriched."
- Hinglish short-form captions must be lowercase (capitalizing only nouns/key words), stripped of punctuation, and broken into 2–5 word frames.

## Verification Loop
- Before marking any phase complete, run `npm run build` and `npx tsc --noEmit` inside `apps/web` to verify zero TypeScript or build errors.
- Always present an implementation plan artifact before making multi-file edits.