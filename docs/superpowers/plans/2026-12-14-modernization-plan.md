# Agency-OS UI Modernization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Modernize the internal tracker and client portal with shared design tokens and UI primitives (Card, DataTable, Skeleton), a compact-list/card view toggle on the internal tracker, and a semantic accent palette — verified responsive at 375/768/1024/1440px.

**Architecture:** Evolutionary migration (spec Approach A). New primitives live in `apps/web/components/ui/` alongside the existing `SlideOverDrawer`; `globals.css` edits are additive while tokens are added, and the existing `:where(html.dark)` utility overrides are only removed for classes migrated screens no longer emit. Each task ships independently usable software.

**Tech Stack:** Next.js 16.5 (App Router), React 19.3, Tailwind v4.3, lucide-react, TypeScript 5, Supabase SSR. Testing: vitest + @testing-library/react (added in Task 1; repo currently has no test infra). Browser verification via the running dev server (`preview_start` config `agency-os-web`, port 3000).

**Spec:** [docs/superpowers/specs/2026-12-14-redesign-design.md](../specs/2026-12-14-redesign-design.md)

## Global Constraints
- Palette: Emerald+Slate primary; semantic accents limited to sky/rose/amber/emerald/indigo/orange. **No violet/purple anywhere** — `lib/constants.ts` "editing" stage currently uses purple classes and must be changed in Task 1 (`StatusBadge` renders `STAGE_MAP` classes verbatim, so the fix propagates automatically).
- No emoji in UI.
- Tenant isolation untouched: no changes to `app/(portal)/**/page.tsx` query logic, `lib/auth.ts`, or any `supabase.from(...)` call. The `.neq("status", "idea")` client filter and the `safeItems` post-filter must survive every edit.
- Zero downtime: `globals.css` edits are additive until Task 4's cleanup; un-migrated screens must render identically after each task.
- Responsive: verify at 375px, 768px, 1024px, 1440px.
- Next.js 16.5 is newer than training data: consult `apps/web/node_modules/next/dist/docs/` before touching App Router conventions.
- Working directory for all npm commands: `apps/web` (no root workspace).

## Review Focus
The five things most likely to bite a real user, with the test that pins each (added to the owning task):

1. **Density toggle state loss** — a user who prefers compact list loses it on refresh. Pinned by `tracker-density.test.ts` in Task 2 (localStorage key `tathouse:tracker-view:${brandSlug}`).
2. **Bulk selection cleared by view switch** — user selects 5 items, flips view, selection resets mid-workflow. Pinned by same test file (selection state lives above the view switch).
3. **`idea` status leaks to client portal** — a refactor reordering the `.neq("status", "idea")` filter. Pinned by `portal-invariants.test.ts` in Task 4.
4. **Violet in the stage palette (dark mode included)** — violates the no-violet constraint. Pinned by `stage-map.test.ts` in Task 1.
5. **Centered modal trap on mobile** — the tracker's `ContentFormModal` overflows at 375px; migrate to `SlideOverDrawer` (Task 3) and verify at 375px in Task 4's browser pass.

---

### Task 1: Design tokens, semantic stage palette, and test setup

**Files:**
- Create: `apps/web/vitest.config.ts`
- Create: `apps/web/tests/stage-map.test.ts`
- Modify: `apps/web/package.json` (devDeps + `"test": "vitest run"` script)
- Modify: `apps/web/app/globals.css`
- Modify: `apps/web/lib/constants.ts:28-36` (editing stage)
- Create: `apps/web/components/ui/card.tsx`
- Create: `apps/web/components/ui/data-table.tsx`
- Create: `apps/web/components/ui/skeleton.tsx`
- Modify: `apps/web/components/ui/index.ts`

**Interfaces:**
- Consumes: existing `StageMeta` (`lib/constants.ts:4-9`: `{ value, label, description, badgeClass, dotClass }`).
- Produces (Tasks 2/3/4 consume these):
  - `Card({ className?, children }: { className?: string; children: ReactNode }) : ReactElement` — `components/ui/card.tsx`. Renders `<div className="rounded-xl border border-border-subtle bg-card shadow-sm ${className}">`.
  - `DataTable<T>({ columns, rows, rowKey, emptyState? }: { columns: Array<{ key: string; header: ReactNode; cell: (row: T) => ReactNode; className?: string; hideBelow?: "sm"|"md"|"lg" }>; rows: T[]; rowKey: (row: T) => string; emptyState?: ReactNode }) : ReactElement` — `components/ui/data-table.tsx`. Desktop (≥768px): `<table className="hidden md:table w-full text-sm">`. Mobile: stacked `<div className="rounded-xl border ... md:hidden">` cards showing all columns (columns with `hideBelow` omitted below their breakpoint).
  - `Skeleton({ className? }: { className?: string }) : ReactElement` — `components/ui/skeleton.tsx`. `animate-pulse rounded-md bg-slate-200 dark:bg-slate-800`.
  - CSS custom properties on `:root` (mirrored in `html.dark`), exposed via `@theme inline` as `--color-card`, `--color-border-subtle`, `--color-accent-info`, `--color-accent-danger`.
  - All eight `PIPELINE_STAGES` entries with new `badgeClass`/`dotClass` — same `StageMeta` shape, no violet.

- [ ] **Step 1: Install test deps and add vitest config**

```bash
cd apps/web && npm install -D vitest @vitejs/plugin-react @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
```

`vitest.config.ts`:
```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom" },
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});
```

Add to `package.json` scripts: `"test": "vitest run"`.

- [ ] **Step 2: Write the failing stage-palette test**

`tests/stage-map.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { PIPELINE_STAGES, STAGE_MAP } from "@/lib/constants";

describe("PIPELINE_STAGES palette", () => {
  it("covers every ContentStatus", () => {
    expect(PIPELINE_STAGES).toHaveLength(8);
    expect(STAGE_MAP["idea"]).toBeDefined();
    expect(STAGE_MAP["published"]).toBeDefined();
  });

  it("contains no violet/purple classes", () => {
    for (const stage of PIPELINE_STAGES) {
      expect(`${stage.badgeClass} ${stage.dotClass}`).not.toMatch(/purple|violet|fuchsia/i);
    }
  });

  it("all eight stages are visually distinct", () => {
    const badges = PIPELINE_STAGES.map((s) => s.badgeClass);
    expect(new Set(badges).size).toBe(8);
  });
});
```

Run: `cd apps/web && npm test`
Expected: FAIL — "contains no violet/purple classes" fails on the editing stage.

- [ ] **Step 3: Define CSS custom properties in `globals.css`**

Inside the existing `:root` block (and mirrored in the existing `html.dark` block), add and wire through the existing `@theme inline`:
- `--card` (light `#ffffff`, dark `#0f172a`), `--border-subtle` (light `#e2e8f0`, dark `#1e293b`)
- `--accent-info` (sky-600 family), `--accent-danger` (rose-600 family) — one light and one dark value each
- `@theme inline` entries: `--color-card: var(--card); --color-border-subtle: var(--border-subtle); --color-accent-info: var(--accent-info); --color-accent-danger: var(--accent-danger);`

Do NOT touch the `:where(html.dark)` utility overrides yet — un-migrated screens depend on them.

- [ ] **Step 4: Change the editing stage palette in `lib/constants.ts:28-36`**

Current editing entry uses purple (`bg-purple-50 text-purple-800 border-purple-200`, `dotClass: bg-purple-500`). Replace with indigo: `badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200"`, `dotClass: "bg-indigo-500"`. Verify no collision: current map is idea=slate, drafting=amber, client_review=indigo — if client_review already uses indigo, instead give **editing** `sky-50 text-sky-800 border-sky-200` + `bg-sky-500` and move **scheduled** to `amber-50 text-amber-800 border-amber-200` + `bg-amber-500` (drafting uses amber-100-family… adjust shade so drafting and scheduled badges stay visually distinct; constraint: all 8 distinct, none violet, `npm test` green decides).

Run: `npm test` — Expected: PASS.

- [ ] **Step 5: Create Card, DataTable, Skeleton primitives**

Per the Interfaces block. DataTable: `hideBelow` columns drop out of the mobile card view at and below their breakpoint (`sm: <640`, `md: <768`, `lg: <1024` — implemented with `hidden sm:flex`-style responsive classes on the card row cells). Export all three from `components/ui/index.ts`.

- [ ] **Step 6: Verify dev server still renders (no regression)**

Load `/login` and an internal tracker page via the dev server — identical rendering to before this task except stage badge colors.

- [ ] **Step 7: Commit**

```bash
git add apps/web/vitest.config.ts apps/web/tests apps/web/package.json apps/web/package-lock.json apps/web/app/globals.css apps/web/lib/constants.ts apps/web/components/ui
git commit -m "feat: design tokens, UI primitives, and violet-free stage palette"
```

---

### Task 2: Internal tracker — compact list/card toggle

**Files:**
- Create: `apps/web/tests/tracker-density.test.ts`
- Modify: `apps/web/components/internal-tracker-board.tsx` (item list block at lines ~700-1005; state declarations at ~126-152; filter bar at ~595-640)

**Interfaces:**
- Consumes: `Card`, `DataTable` from Task 1; existing `InternalTrackerBoardProps { brandId?, brandSlug, brandName, brandSettings?, aiEnabled?, items: ContentItem[] }` unchanged.
- Produces: view toggle inside `InternalTrackerBoard`. State: `const [view, setView] = useState<"cards" | "list">("cards")`, hydrated from `localStorage.getItem(\`tathouse:tracker-view:${brandSlug}\`)` in a `useEffect`, written back on every change. Existing handlers reused as-is: `handleStatusChange(itemId, status)`, `handleBulkStatusChange(stage)`, `toggleSelected(id)`, select-all checkbox with indeterminate ref.

- [ ] **Step 1: Write the failing density tests**

`tests/tracker-density.test.ts` — render `<InternalTrackerBoard {...baseProps} />` with 2 fake `ContentItem`s (mock `@/app/(internal)/[brandSlug]/actions` with `vi.mock`; `baseProps = { brandSlug: "brand-x", brandName: "Brand X", items: [fakeItem1, fakeItem2] }`):
1. "toggle persists view choice to localStorage" — click the "List" toggle button (`getByRole("button", { name: /list/i })`), assert `localStorage.getItem("tathouse:tracker-view:brand-x") === "list"`.
2. "list view renders a table and hides cards" — after switching, `container.querySelector("table")` is non-null and the cards container (`space-y-3`) is absent.
3. "switching views preserves selection" — check item 1's checkbox, switch view, re-query item 1's checkbox (now inside the table row), assert `checked`.

Run: `npm test` — Expected: FAIL (toggle button not found).

- [ ] **Step 2: Implement the toggle and compact list view**

- Add `view` state + localStorage persistence (Interfaces block).
- Segmented control in the filter bar (next to the platform select): two buttons "Cards" / "List" with `aria-pressed`, active style `bg-emerald-600 text-white`, inactive `text-slate-600 hover:bg-slate-100`.
- `"cards"` branch: existing markup unchanged.
- `"list"` branch: `DataTable` with columns — checkbox (select, `toggleSelected`), title+platform, `StatusBadge`, scheduled date, quick-move stage buttons (`handleStatusChange`), Edit button (`setEditingItem(item)`). `rowKey={(row) => row.id}`. Selection state and the bulk bar are untouched — they read `selectedIds`, which lives above the branches.

- [ ] **Step 3: Run the tests**

Run: `npm test` — Expected: all PASS (stage-map tests from Task 1 still pass).

- [ ] **Step 4: Commit**

```bash
git add apps/web/tests/tracker-density.test.ts apps/web/components/internal-tracker-board.tsx
git commit -m "feat: tracker density toggle with persistent compact list view"
```

---

### Task 3: Modal → drawer, portal primitives

**Files:**
- Modify: `apps/web/components/internal-tracker-board.tsx` (ContentFormModal wrapper, line 1587; DeleteConfirmationPanel if centered)
- Modify: `apps/web/components/ui/slide-over-drawer.tsx` (styling only)
- Modify: `apps/web/components/client-scripts-review.tsx`
- Modify: `apps/web/app/(portal)/portal/[brandSlug]/tracker/page.tsx` (markup only)

**Interfaces:**
- Consumes: `Card`, `DataTable` from Task 1; existing `SlideOverDrawerProps { open, onClose, title?, description?, side?, size?, children, className?, showCloseButton? }` unchanged (internal styling only).
- Produces: `ContentFormModal` body rendered inside `SlideOverDrawer size="xl"` — its props do not change, so call sites at lines 1007-1030 stay identical. Portal tracker page uses `StatusBadge` + `Card`.

- [ ] **Step 1: Replace the centered ContentFormModal shell with SlideOverDrawer**

Swap the `<div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center ...">` wrapper (line 1587) for `<SlideOverDrawer open onClose={onClose} title={title} size="xl">`. Keep the form body, draft-restore logic (localStorage key `tathouse:draft:${brandSlug}:${id}`), and conflict UI inside untouched. Same treatment for `DeleteConfirmationPanel` if it uses a centered overlay.

- [ ] **Step 2: Elevate SlideOverDrawer to tokens**

In `slide-over-drawer.tsx` (panel element, ~line 105): `bg-white dark:bg-slate-900` → `bg-card border-l border-border-subtle`; header/footer borders → `border-border-subtle`. No API changes.

- [ ] **Step 3: Refactor client scripts review + portal tracker markup to primitives**

- `client-scripts-review.tsx`: item containers → `Card`; keep `approveScriptAction`/`requestEditsAction` calls, filter tabs, and feedback flow behavior-identical.
- Portal tracker page (markup below the query): stage summary pills and item rows → `Card` + `StatusBadge`; keep the Supabase query block and the `safeItems`/`status !== "idea"` guard exactly as-is.

- [ ] **Step 4: Run all tests + lint**

Run: `cd apps/web && npm test && npm run lint`
Expected: PASS, no new lint errors.

- [ ] **Step 5: Commit**

```bash
git add apps/web/components/internal-tracker-board.tsx apps/web/components/client-scripts-review.tsx "apps/web/app/(portal)/portal/[brandSlug]/tracker/page.tsx" apps/web/components/ui/slide-over-drawer.tsx
git commit -m "feat: drawer-based forms and primitive-based portal views"
```

---

### Task 4: Responsive verification, source-invariant test, dark-mode cleanup

**Files:**
- Create: `apps/web/tests/portal-invariants.test.ts`
- Modify: `apps/web/app/globals.css` (remove only `:where(html.dark)` overrides for classes migrated screens no longer emit)

**Interfaces:**
- Consumes: everything from Tasks 1-3.
- Produces: cleaned-up globals; verification sign-off at 4 breakpoints.

- [ ] **Step 1: Write the tenant-isolation source test**

`tests/portal-invariants.test.ts`:
```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("client portal invariants", () => {
  it("portal tracker query excludes idea status", () => {
    const src = read("app/(portal)/portal/[brandSlug]/tracker/page.tsx");
    expect(src).toContain('.neq("status", "idea")');
    expect(src).toContain('item.status !== "idea"');
  });

  it("portal scripts query excludes idea status", () => {
    const src = read("app/(portal)/portal/[brandSlug]/scripts/page.tsx");
    expect(src).toContain('.neq("status", "idea")');
  });
});
```

Run: `npm test` — Expected: PASS (these are guards; they pass against current source and fail loudly if a future refactor removes the filters).

- [ ] **Step 2: Dark-mode override cleanup in globals.css**

For each utility class family covered by a `:where(html.dark)` override block, grep the migrated components for remaining usage before deleting the rule. When in doubt, keep the rule.

- [ ] **Step 3: Browser verification at 4 breakpoints**

With the dev server running (preview config `agency-os-web`): for each of 375 / 768 / 1024 / 1440 (viewport resize), verify —
- Internal tracker: toggle visible and functional; list view readable at 375px (no horizontal scroll); **content form opens as a right drawer, not a centered modal, usable at 375px**.
- Portal scripts review: approve + request-edits flows work at 375px.
- Portal tracker: badges/pills legible in dark mode, no violet anywhere.
- Navs (`internal-nav.tsx`, `portal-nav.tsx`): overflow menu at 768px, no clipped items at 375px.
Record any fix made; re-run `npm test` after fixes.

- [ ] **Step 4: Full suite + commit**

Run: `cd apps/web && npm test && npm run lint` — Expected: PASS.

```bash
git add apps/web/tests/portal-invariants.test.ts apps/web/app/globals.css apps/web/components
git commit -m "feat: responsive verification pass and dark-mode token cleanup"
```
