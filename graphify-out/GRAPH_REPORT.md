# Graph Report - agency-os  (2026-12-08)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1045 nodes · 2550 edges · 60 communities (50 shown, 10 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 31 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `04aebd89`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- createClient
- gemini.ts
- package.json
- validate-findings.cjs
- common.py
- server.py
- ui-ux-pro-max
- internal-nav.tsx
- react
- database.ts
- design_system.py
- validate-findings.test.cjs
- (internal)/[brandSlug]/actions.ts
- core.py
- validate-coverage-ledger.cjs
- collectUnitErrors
- internal-calendar-view.tsx
- validate-coverage-ledger.test.cjs
- requireAgencyAccess
- compilerOptions
- Security Audit
- DesignSystemGenerator
- internal-tracker-board.tsx
- internal-home-grid.tsx
- requireClientPortalAccess
- SettingsHub
- Client-Side and Browser Hunting
- Cloud and Deployment Hunting
- Memory Safety, Binary, and Kernel Hunting
- preflightJsonText
- portal-nav.tsx
- AI, LLM, and Agent Hunting
- Desktop, Mobile, and Local IPC Hunting
- Vulnerability Hunting
- Protocols, RPC, and Messaging Hunting
- Resource Exhaustion and Availability Hunting
- Validation, Structured Output, Verification, and Reporting
- HTTP-Protocol and Authentication Hunting
- TAThouse — Multi-Tenant Social Media Manager
- ATTACK-CLASSES.md
- Data Isolation and Lifecycle Hunting
- Supply Chain and Release Hunting
- ContentFormModal
- NotificationsBell
- Brand Positioning: Better Nutrition
- Agency OS — Workspace Rules
- saveIntegrationConfigAction
- Product Marketing Context — Better Nutrition (Default Agency OS Tenant)
- Ponytail
- Reconnaissance
- Skill: Hinglish Short-Form Captions & SRT Formatting
- integrations/page.tsx
- web/README.md
- AGENTS.md
- vercel.json
- agency-os-mcp-server

## God Nodes (most connected - your core abstractions)
1. `createClient()` - 86 edges
2. `getSessionContext` - 50 edges
3. `isAgencyRole()` - 47 edges
4. `next` - 42 edges
5. `recordActivityNotification()` - 32 edges
6. `parseBrandAISettings()` - 32 edges
7. `createAdminClient()` - 29 edges
8. `requireAgencyAccess()` - 26 edges
9. `react` - 25 edges
10. `lucide-react` - 24 edges

## Surprising Connections (you probably didn't know these)
- `Architecture (4 Connected Layers)` --references--> `add_script_draft()`  [INFERRED]
  README.md → packages/mcp-server/server.py
- `Architecture (4 Connected Layers)` --references--> `get_brand_docs()`  [INFERRED]
  README.md → packages/mcp-server/server.py
- `Architecture (4 Connected Layers)` --references--> `get_content_calendar()`  [INFERRED]
  README.md → packages/mcp-server/server.py
- `Architecture (4 Connected Layers)` --references--> `get_latest_reports()`  [INFERRED]
  README.md → packages/mcp-server/server.py
- `Architecture (4 Connected Layers)` --references--> `save_report()`  [INFERRED]
  README.md → packages/mcp-server/server.py

## Import Cycles
- None detected.

## Communities (60 total, 10 thin omitted)

### Community 0 - "createClient"
Cohesion: 0.07
Nodes (94): GET(), PATCH(), POST(), requireAdminContext(), POST(), buildSameOriginUrl(), GET(), POST() (+86 more)

### Community 1 - "gemini.ts"
Cohesion: 0.06
Nodes (69): CLIENT_READ_ONLY_TOOLS, executeClientReadOnlyTool(), GET(), POST(), resolveScopedClientBrand(), executeInternalTool(), GET(), INTERNAL_TOOLS (+61 more)

### Community 2 - "package.json"
Cohesion: 0.06
Nodes (43): eslintConfig, isPublicPath(), PUBLIC_PATHS, updateSession(), dependencies, @google/genai@^3.7.0, lucide-react@^1.88.0, next@16.5.0 (+35 more)

### Community 3 - "validate-findings.cjs"
Cohesion: 0.10
Nodes (38): canonicalKey(), append(), encode(), codePointLength(), collect(), collectDataLimitErrors(), collectFindingSemanticErrors(), collectSchemaErrors() (+30 more)

### Community 4 - "common.py"
Cohesion: 0.13
Nodes (14): build_parser(), main(), add_common_worker_args(), format_brand_context_text(), _generate_freellmapi_json(), generate_gemini_json(), get_gemini_model(), load_brand_bundle() (+6 more)

### Community 5 - "server.py"
Cohesion: 0.12
Nodes (14): add_script_draft(), get_brand_docs(), get_content_calendar(), get_latest_reports(), main(), save_report(), sync_brand_docs_from_disk(), update_content_status() (+6 more)

### Community 6 - "ui-ux-pro-max"
Cohesion: 0.07
Nodes (29): Accessibility, Available Domains, Available Stacks, Common Rules for Professional UI, Example Workflow, How to Use This Skill, Icons & Visual Elements, Interaction (+21 more)

### Community 7 - "internal-nav.tsx"
Cohesion: 0.11
Nodes (19): dynamic, InternalBrandLayout(), InternalBrandLayoutProps, ClientPortalLayout(), dynamic, PortalLayoutProps, InternalNav(), InternalNavProps (+11 more)

### Community 8 - "react"
Cohesion: 0.13
Nodes (20): toggleReportVisibilityAction(), dynamic, InternalReportsPage(), ReportsPageProps, ClientReportsPage(), ClientReportsPageProps, dynamic, DatePickerPopover() (+12 more)

### Community 9 - "database.ts"
Cohesion: 0.14
Nodes (21): metadata, RootLayout(), IntegrationsConsoleProps, SettingsHubProps, SettingsTab, applyThemeToDocument(), computeResolvedTheme(), ThemeContext (+13 more)

### Community 10 - "design_system.py"
Cohesion: 0.11
Nodes (10): search(), _detect_page_type(), format_ascii_box(), format_markdown(), format_master_md(), format_page_override_md(), generate_design_system(), _generate_intelligent_overrides() (+2 more)

### Community 11 - "validate-findings.test.cjs"
Cohesion: 0.12
Nodes (16): assert, confirmed(), errorsFor(), evidence(), fs, needsValidation(), os, path (+8 more)

### Community 12 - "(internal)/[brandSlug]/actions.ts"
Cohesion: 0.15
Nodes (21): ActionResult, createContentItemAction(), createReportAction(), deleteContentItemAction(), parseMetadataField(), revalidateBrandRoutes(), updateContentItemAction(), ContentLibraryView() (+13 more)

### Community 13 - "core.py"
Cohesion: 0.13
Nodes (5): BM25, detect_domain(), _load_csv(), _search_csv(), search_stack()

### Community 14 - "validate-coverage-ledger.cjs"
Cohesion: 0.13
Nodes (20): ATTEMPT_FIELDS, ATTEMPT_STATUSES, createErrorList(), fs, hasValidUnicodeScalarValues(), hasVisibleProse(), path, preflightDocument() (+12 more)

### Community 15 - "collectUnitErrors"
Cohesion: 0.25
Nodes (21): canonicalCoverageId(), collectUnitErrors(), encodeCanonicalRef(), escapeUnsafeDiagnosticCharacters(), hasOwn(), hasValidSemanticFields(), isCanonicalRef(), isObject() (+13 more)

### Community 16 - "internal-calendar-view.tsx"
Cohesion: 0.20
Nodes (17): ClientTrackerPage(), ClientTrackerPageProps, dynamic, CalendarDetailModal(), getMonthDays(), InternalCalendarView(), StatusBadge(), CLIENT_VISIBLE_STAGES (+9 more)

### Community 17 - "validate-coverage-ledger.test.cjs"
Cohesion: 0.11
Nodes (13): LIMITS, archivedAttempt(), assert, fs, localCheck(), os, path, sourceCheck() (+5 more)

### Community 18 - "requireAgencyAccess"
Cohesion: 0.13
Nodes (16): CalendarPageProps, dynamic, InternalCalendarPage(), dynamic, InternalLibraryPage(), InternalLibraryPageProps, dynamic, InternalTrackerPage() (+8 more)

### Community 19 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 20 - "Security Audit"
Cohesion: 0.11
Nodes (18): Anti-patterns, Core principles, Cost budget, Coverage and prior runs, Full audit planning, Full audit setup, Full audit workflow, Operating modes (+10 more)

### Community 22 - "internal-tracker-board.tsx"
Cohesion: 0.22
Nodes (11): ContentAssetsDisplayProps, AICheckSuggestion, BANNED_RULES, ComplianceCheckResult, ComplianceFlag, CONTENT_PILLAR_OPTIONS, CONTENT_TYPE_OPTIONS, PIPELINE_STAGES (+3 more)

### Community 23 - "internal-home-grid.tsx"
Cohesion: 0.24
Nodes (12): ImageDropzone(), handleDrop(), handleFileChange(), processFile(), ImageDropzoneProps, formatDateCompact(), getInitials(), InternalHomeGrid() (+4 more)

### Community 24 - "requireClientPortalAccess"
Cohesion: 0.22
Nodes (13): approveScriptAction(), requestEditsAction(), ClientLibraryPage(), ClientLibraryPageProps, dynamic, ClientScriptsPage(), ClientScriptsPageProps, dynamic (+5 more)

### Community 25 - "SettingsHub"
Cohesion: 0.16
Nodes (6): dynamic, GlobalInternalSettingsPage(), ClientPortalSettingsPage(), ClientSettingsPageProps, dynamic, SettingsHub()

### Community 26 - "Client-Side and Browser Hunting"
Cohesion: 0.18
Nodes (10): Client-Side and Browser Hunting, Core discipline (include in every agent prompt for this domain), Cross-origin messaging and network attack classes (subagent_type: `general`), Cross-site information leak classes (subagent_type: `general`), DOM and object-state attack classes (subagent_type: `general`), Service-worker and browser-storage attack classes (subagent_type: `general`), UI-redress and navigation attack classes (subagent_type: `general`), Universal moves (apply across the above) (+2 more)

### Community 27 - "Cloud and Deployment Hunting"
Cohesion: 0.18
Nodes (10): Cloud and Deployment Hunting, Configuration and secret lifecycle attack classes (subagent_type: `general`), Container and orchestration attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), Ingress, network, and control-plane attack classes (subagent_type: `general`), Managed storage, events, and edge attack classes (subagent_type: `general`), Universal moves (apply across the above), Validation rules (apply before reporting ANY finding here) (+2 more)

### Community 28 - "Memory Safety, Binary, and Kernel Hunting"
Cohesion: 0.18
Nodes (10): Binary loading and runtime attack classes (subagent_type: `general`), Bounds, integer, and representation attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), FFI and ABI attack classes (subagent_type: `general`), Kernel and privileged-interface attack classes (subagent_type: `general`), Lifetime, type, and concurrency attack classes (subagent_type: `general`), Memory Safety, Binary, and Kernel Hunting, Universal moves (apply across the above) (+2 more)

### Community 29 - "preflightJsonText"
Cohesion: 0.40
Nodes (11): JsonStructureError, preflightJsonText(), beginContainer(), beginString(), beginValue(), closeContainer(), countValue(), currentContainer() (+3 more)

### Community 30 - "portal-nav.tsx"
Cohesion: 0.29
Nodes (7): LoginForm(), handleGoogleLogin(), LoginFormProps, PortalNav(), handleCornerGoogleSignIn(), PortalNavProps, createClient()

### Community 31 - "AI, LLM, and Agent Hunting"
Cohesion: 0.20
Nodes (9): AI, LLM, and Agent Hunting, Context, retrieval, and memory attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), MCP and sub-agent trust classes (subagent_type: `general`), Output and disclosure attack classes (subagent_type: `general`), Tool and action attack classes (subagent_type: `general`), Universal moves (apply across the above), Validation rules (apply before reporting ANY finding here) (+1 more)

### Community 32 - "Desktop, Mobile, and Local IPC Hunting"
Cohesion: 0.20
Nodes (10): Application-state and device-lifecycle attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), Deep-link, callback, and navigation attack classes (subagent_type: `general`), Desktop, Mobile, and Local IPC Hunting, Local IPC and exported-component attack classes (subagent_type: `general`), Privileged-helper and local-file attack classes (subagent_type: `general`), Universal moves (apply across the above), Validation rules (apply before reporting ANY finding here) (+2 more)

### Community 33 - "Vulnerability Hunting"
Cohesion: 0.20
Nodes (10): Core hunting method — include in every hunter prompt, Core validation rules — include in every hunter prompt, Coverage-critic waves, Local validation boundaries, Parent consolidation and ledger update, Phase 2: Run coverage-led hunting waves, Promotion procedure — copy this promotion procedure verbatim into every hunter prompt, Required hunter prompt (+2 more)

### Community 34 - "Protocols, RPC, and Messaging Hunting"
Cohesion: 0.20
Nodes (9): Broker and queue isolation attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), Framing, schema, and interpretation attack classes (subagent_type: `general`), Protocols, RPC, and Messaging Hunting, Replay, ordering, and transaction attack classes (subagent_type: `general`), RPC identity and authorization attack classes (subagent_type: `general`), Universal moves (apply across the above), Validation rules (apply before reporting ANY finding here) (+1 more)

### Community 35 - "Resource Exhaustion and Availability Hunting"
Cohesion: 0.20
Nodes (9): Computational amplification attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), Failure and recovery attack classes (subagent_type: `general`), Quota and scheduling attack classes (subagent_type: `general`), Resource accumulation attack classes (subagent_type: `general`), Resource Exhaustion and Availability Hunting, Universal moves (apply across the above), Validation rules (apply before reporting ANY finding here) (+1 more)

### Community 36 - "Validation, Structured Output, Verification, and Reporting"
Cohesion: 0.20
Nodes (9): Candidate-verifier prompt, `FINDINGS-DETAIL.md`, `NEEDS-VALIDATION.md`, Phase 3: Independently validate every candidate, Phase 4: Write and validate `findings.json`, Phase 5: Verify the final records with fresh eyes, Phase 6: Produce target-neutral reports from final records, `REPORT.md` (+1 more)

### Community 37 - "HTTP-Protocol and Authentication Hunting"
Cohesion: 0.20
Nodes (10): API-key and mTLS attack classes (subagent_type: `general`), Browser-session attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), Federated-identity attack classes (subagent_type: `general`), HTTP framing and cache attack classes (subagent_type: `general`), HTTP-Protocol and Authentication Hunting, MFA, passkey, and account-transition attack classes (subagent_type: `general`), Universal moves (apply across the above) (+2 more)

### Community 38 - "TAThouse — Multi-Tenant Social Media Manager"
Cohesion: 0.20
Nodes (9): 1. Create a Supabase Project, 2. Apply Database Migrations, 3. Provision Initial Users & Profiles, Hosting & Optional Integrations (Vercel, Google OAuth, Workspace & Meta), Monorepo Structure, Phased Roadmap, Setup Instructions (Phase 1: Supabase & Environment), Setup Instructions (Phase 4: FastMCP Server & Paperclip Workers) (+1 more)

### Community 40 - "Data Isolation and Lifecycle Hunting"
Cohesion: 0.22
Nodes (9): Core discipline (include in every agent prompt for this domain), Data Isolation and Lifecycle Hunting, Deletion, revocation, and lifecycle attack classes (subagent_type: `general`), Derived-data and disclosure attack classes (subagent_type: `general`), Export, backup, restore, and migration attack classes (subagent_type: `general`), Tenant and object-isolation attack classes (subagent_type: `general`), Universal moves (apply across the above), Validation rules (apply before reporting ANY finding here) (+1 more)

### Community 41 - "Supply Chain and Release Hunting"
Cohesion: 0.22
Nodes (8): CI and automation attack classes (subagent_type: `general`), Core discipline (include in every agent prompt for this domain), Dependency and build-input attack classes (subagent_type: `general`), Release and update attack classes (subagent_type: `general`), Supply Chain and Release Hunting, Universal moves (apply across the above), Validation rules (apply before reporting ANY finding here), When to use this file

### Community 42 - "ContentFormModal"
Cohesion: 0.31
Nodes (7): ContentFormModal(), handleAddLinkReference(), handleGenerateAiReference(), handleRunCompliance(), handleWebpReferenceAttach(), makeRefId(), runBrandComplianceCheck()

### Community 43 - "NotificationsBell"
Cohesion: 0.32
Nodes (4): formatRelativeTime(), getEventIcon(), NotificationsBell(), ActivityNotification

### Community 44 - "Brand Positioning: Better Nutrition"
Cohesion: 0.25
Nodes (7): 1. Brand Identity, 2. The Core Problem ("Hidden Hunger"), 3. The Better Nutrition Solution (Core USPs), 4. Social Proof & Trust Pillars, 5. Target Audience Segments, 6. Messaging & Compliance Guardrails (STRICT), Brand Positioning: Better Nutrition

### Community 45 - "Agency OS — Workspace Rules"
Cohesion: 0.29
Nodes (6): Agency OS — Workspace Rules, Better Nutrition Brand Guardrails, Multi-Tenant Security Invariants (STRICT), Project Overview, Tech Stack & Constraints, Verification Loop

### Community 46 - "saveIntegrationConfigAction"
Cohesion: 0.47
Nodes (4): saveIntegrationConfigAction(), IntegrationsConsole(), handleSaveGoogleConfig(), handleSaveMetaConfig()

### Community 47 - "Product Marketing Context — Better Nutrition (Default Agency OS Tenant)"
Cohesion: 0.40
Nodes (4): Brand & Positioning, Learnings (Update After Campaigns), Product Marketing Context — Better Nutrition (Default Agency OS Tenant), Proof Points & Strict Compliance Guardrails

### Community 48 - "Ponytail"
Cohesion: 0.40
Nodes (4): Before you write, Levels, Ponytail, The smallest complete change

### Community 49 - "Reconnaissance"
Cohesion: 0.40
Nodes (5): Architecture summary and companion selection, Deterministic coverage ledger, Phase 1: Map the source and plan coverage, Prior-run input, Reconnaissance

### Community 50 - "Skill: Hinglish Short-Form Captions & SRT Formatting"
Cohesion: 0.40
Nodes (4): Example Transformation, Skill: Hinglish Short-Form Captions & SRT Formatting, Strict Formatting Rules, When to Use

### Community 52 - "web/README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

## Knowledge Gaps
- **1 isolated node(s):** `agency-os-mcp-server`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 435 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `createClient` to `gemini.ts`, `package.json`, `internal-nav.tsx`, `database.ts`, `(internal)/[brandSlug]/actions.ts`, `integrations/page.tsx`, `internal-tracker-board.tsx`, `internal-home-grid.tsx`, `portal-nav.tsx`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **What connects `agency-os-mcp-server` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `createClient` be split into smaller, more focused modules?**
  _Cohesion score 0.06524184476940383 - nodes in this community are weakly interconnected._
- **Why does `createClient()` connect `createClient` to `gemini.ts`, `internal-nav.tsx`, `react`, `(internal)/[brandSlug]/actions.ts`, `saveIntegrationConfigAction`, `internal-calendar-view.tsx`, `requireAgencyAccess`, `requireClientPortalAccess`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `gemini.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05617283950617284 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `createClient`, `gemini.ts`, `package.json`, `internal-nav.tsx`, `database.ts`, `NotificationsBell`, `internal-calendar-view.tsx`, `internal-tracker-board.tsx`, `internal-home-grid.tsx`, `requireClientPortalAccess`, `portal-nav.tsx`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.056429232192414434 - nodes in this community are weakly interconnected._