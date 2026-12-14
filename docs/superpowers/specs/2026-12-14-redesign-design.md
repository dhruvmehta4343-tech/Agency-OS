# Design Document: TAThouse Agency-OS Modernization (Evolutionary Migration)

## Intent and Why
Modernize the TAThouse platform (internal & client portals) from primitive/fragmented components to a high-density, professional-grade SaaS experience. This drives operational efficiency for the agency and transparency for clients, replacing hand-rolled modals/layouts with a cohesive, responsive design system.

## Goals
- **Unified Design System:** Replace scattered Tailwind utility patches with central CSS variables/tokens.
- **High-Density Data:** Enable efficient management of high-volume content (e.g., table-based tracker).
- **Responsive-First:** Fully functional and aesthetic from 375px (mobile) to 1440px+ (desktop).
- **Modern UX Patterns:** Adopt side-panel navigation, global command palette, and skeleton-based loading.

## Non-Goals
- Changing core business logic, Supabase RLS, or database schema.
- Re-branding (maintaining existing logo/base palette).

## Constraints
- **Design System:** Must adhere to existing Emerald+Slate base.
- **Strict Anti-Patterns:** No violet/lavender accents (taste-skill). No emoji-based UI.
- **Stability:** Evolutionary migration (A) ensures zero downtime for production flows.

## Approaches
- **Selected: Evolutionary Migration (A)**
- *Why:* Minimizes production risk by upgrading components/screens iteratively rather than a greenfield rewrite.

## Core Pillars of the How
1. **Design Tokens:** Migrate `globals.css` `:where(html.dark)` hack to CSS variables (`--color-surface`, `--color-primary`, etc.), incorporating a curated semantic accent palette (blues/roses) for KPIs/status.
2. **Primitives:** Establish a shared component library (Drawer, Card, Modal, Table, Skeleton) replacing existing hand-rolled versions.
3. **Responsive Adapter:** Standardized layout components using Tailwind grid/flexbox based on `375/768/1024/1440` breakpoints.
4. **Tracker Density:** Implement a view toggle between "Compact List" (table-based) and "Card" (existing view) for the internal tracker.

## What's Left to the Builder
- Implementing specific component migrations per screen.
- Ensuring backward compatibility for data-fetching server actions during the migration process.
