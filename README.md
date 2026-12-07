# TAThouse — Multi-Tenant Social Media Manager

**TAThouse** is a multi-tenant social media production, approval, reporting, and AI orchestration platform built first for **Better Nutrition** (naturally biofortified staples, XRF lab-verified) and designed to scale cleanly to future creative agency clients.

---

## Architecture (4 Connected Layers)

1. **Supabase Backend (`supabase/migrations/`):**
   - Multi-tenant PostgreSQL schema (`brands`, `profiles`, `brand_docs`, `content_items`, `reports`, `chat_messages`) with `brand_id` isolation on every operational table.
   - Strict Row-Level Security (RLS) separating `agency_admin` / `agency_member` from `client` users, plus database-level guards hiding `status = 'idea'` items from clients and restricting client updates to approval/feedback fields only.
2. **Next.js Web App (`apps/web/` — Phase 2 & 3):**
   - **Internal Agency Portal (`/[brandSlug]/...`):** Pipeline tracker (`idea` -> `drafting` -> `client_review` -> `approved` -> `shooting` -> `editing` -> `scheduled` -> `published`), content calendar, reports viewer, and read/write Gemini chatbot (`/api/chat/internal`).
   - **Client Portal (`/portal/[brandSlug]/...`):** Script previewer with **Approve** and **Request Edits** actions, live production progress tracker (`idea` hidden), client-visible reports, and strictly scoped read-only Gemini chatbot (`/api/chat/client`).
3. **Static Brand Brain (`brands/<brand-slug>/`):**
   - Versioned source files (`positioning.md`, `products.json`, `skills/*.md`) synced into `brand_docs` in Supabase.
4. **Agent & MCP Layer (`packages/mcp-server/`, `agents/` — Phase 4):**
   - Python `fastmcp` server (`packages/mcp-server/server.py`) exposing multi-tenant Supabase tools (`get_brand_docs`, `sync_brand_docs_from_disk`, `get_content_calendar`, `add_script_draft`, `update_content_status`, `save_report`, `get_latest_reports`) to Paperclip (`paperclipai/paperclip`) routines (`researcher`, `scriptwriter`, `analytics`).

---

## Monorepo Structure

```text
agency-os/
├── GEMINI.md                        # Workspace architectural & brand rules
├── README.md
├── .env.example
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql   # Multi-tenant tables, indexes, Better Nutrition seed
│       └── 002_rls_policies.sql     # is_agency() helper, RLS policies & update guards
├── brands/
│   └── better-nutrition/
│       ├── positioning.md
│       ├── products.json
│       └── skills/
│           ├── hinglish-captions.md
│           └── compliance-check.md
├── apps/
│   └── web/                         # Next.js App Router (Phase 2)
├── packages/
│   └── mcp-server/                  # Python FastMCP server (Phase 4)
└── agents/                          # Paperclip worker scripts (Phase 4)
    ├── researcher/
    ├── scriptwriter/
    └── analytics/
```

---

## Setup Instructions (Phase 1: Supabase & Environment)

### 1. Create a Supabase Project
1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. Copy `.env.example` to `.env` (and later to `apps/web/.env.local` in Phase 2) and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`

### 2. Apply Database Migrations
Run the SQL migrations in order using either the **Supabase SQL Editor** or the **Supabase CLI**:

**Option A — Supabase SQL Editor:**
1. Run `supabase/migrations/001_initial_schema.sql`.
2. Run `supabase/migrations/002_rls_policies.sql`.

**Option B — Supabase CLI:**
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Verify that `brands` contains the seeded `better-nutrition` tenant:
```sql
SELECT id, slug, name FROM public.brands;
```

### 3. Provision Initial Users & Profiles
After creating users in **Supabase Auth -> Users**, insert matching rows in `public.profiles`:

```sql
-- Example Agency Admin (brand_id is NULL because agency team spans all brands)
INSERT INTO public.profiles (id, email, full_name, role, brand_id)
VALUES ('<auth-user-uuid>', 'lead@agency.com', 'Agency Lead', 'agency_admin', NULL);

-- Example Client User (MUST have brand_id set to the target brand)
INSERT INTO public.profiles (id, email, full_name, role, brand_id)
SELECT '<client-auth-uuid>', 'founder@betternutrition.in', 'Better Nutrition Team', 'client', id
FROM public.brands
WHERE slug = 'better-nutrition';
```

---

## Setup Instructions (Phase 4: FastMCP Server & Paperclip Workers)

1. Create a Python virtual environment and install dependencies:
```bash
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate
pip install -r packages/mcp-server/requirements.txt -r agents/requirements.txt
```

2. Sync `brands/better-nutrition/` Brand Brain files into Supabase (`brand_docs`) via MCP or run the TAThouse FastMCP server directly:
```bash
python packages/mcp-server/server.py
```

3. Trigger Paperclip starter workers manually (supports `--dry-run`, `--brand <slug>`, `--internal-only`):
```bash
python agents/researcher/run.py --brand better-nutrition --seed-ideas 3
python agents/scriptwriter/run.py --brand better-nutrition --limit 2
python agents/analytics/run.py --brand better-nutrition --days 7
```
See `agents/paperclip.routines.example.json` for Monday/Friday routine scheduling and human approval gates.

---

## Hosting & Optional Integrations (Vercel, Google OAuth, Workspace & Meta)

- **Updating From This Device:** Run `.\scripts\update-app.ps1 -Message "describe your change"` in PowerShell. It verifies `tsc`, `npm run build`, and Python syntax, commits safely (keeping `.env*` ignored), and pushes to `https://github.com/dhruvmehta4343-tech/Agency-OS` (`main`) to trigger an automatic Vercel redeploy.
- **Vercel Web Hosting (`apps/web/vercel.json`):** Deploy with Vercel **Root Directory** set to `apps/web` (configured for Mumbai `bom1` to sit close to Supabase `ap-south-1`). Add the variables from `apps/web/.env.local` in Vercel Project Settings.
- **Google OAuth ("Continue with Google" / Client Corner Sign-In):** Enable the Google provider in **Supabase -> Authentication -> Providers -> Google**, and add `http://localhost:3000/auth/callback` (plus your Vercel domain `/auth/callback`) to **Redirect URLs**. Set `AGENCY_ADMIN_EMAILS` / `AGENCY_ALLOWED_DOMAIN` in `apps/web/.env.local` to control which Google accounts map to internal agency access.
- **Google Workspace & Meta Integrations (`/[brandSlug]/integrations`):** Set `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` in `apps/web/.env.local` for Calendar sync, Drive folder creation, and automated Gemini report email digests, or save a Meta Graph API token + Instagram Business Account ID in the Integrations panel.

---

## Phased Roadmap

- **Phase 1 (Complete):** Monorepo scaffold, Supabase schema & RLS migrations, Better Nutrition brand brain, `.env.example`, `README.md`.
- **Phase 2 (Complete):** Next.js App Router web app (`apps/web`), Supabase SSR auth & role-based routing, Internal & Client portals.
- **Phase 3 (Complete):** `@google/genai` (`gemini-3.8-flash` Interactions API) dual chatbots (`/api/chat/internal` and `/api/chat/client`) with function calling & `chat_messages` persistence.
- **Phase 4 (Complete):** Python `fastmcp` server (`packages/mcp-server/server.py`) and Paperclip worker scripts (`agents/researcher`, `agents/scriptwriter`, `agents/analytics`).
