# RentCue — Project Rules

## Security & Secrets
- **Never expose `SUPABASE_SERVICE_ROLE_KEY`** in client components (`"use client"`), browser bundles, or any `NEXT_PUBLIC_` environment variable. Use it strictly in server-only modules and Server Actions when elevated access is explicitly required.
- **Server Actions for Write Mutations**: All write mutations (creates, updates, deletes, billing adjustments, meter postings, payment recordings) must be implemented as Next.js Server Actions validated with `zod` schemas and guarded by explicit admin role verification before executing any database write.

## Visual Design System — Warm Architectural Ledger
- **Never use generic blue/gray SaaS palettes** (e.g. Tailwind `blue-*`, `indigo-*`, `slate-*`, `gray-*`, `zinc-*` defaults). Strictly use the Warm Architectural Ledger tokens defined in `src/app/globals.css`:
  - Canvas background: `#F7F5F0` (`bg-canvas`)
  - Card surface: `#FFFFFF` (`bg-surface`) with `1px solid #E4E0D8` (`border-border`)
  - Primary ink: `#16211E` (`text-ink`)
  - Muted text: `#5C6662` (`text-muted`)
  - Brand accent: `#C6532D` (`bg-accent`, `text-accent`), hover `#AE4522` (`hover:bg-accent-hover`)
  - Semantic statuses:
    - Paid: `#1F6E43` text / `#EAF5EE` bg (`text-status-paid-text bg-status-paid-bg`)
    - Pending: `#9A5B13` text / `#FEF5E7` bg (`text-status-pending-text bg-status-pending-bg`)
    - Overdue: `#A62626` text / `#FDECEC` bg (`text-status-overdue-text bg-status-overdue-bg`)

## Typography & Numeric Precision
- Use `Plus Jakarta Sans` (`font-sans`) for UI copy and headings, and `JetBrains Mono` (`font-mono`) for structured data.
- **All financial figures, meter readings, and dates must use `font-mono tabular-nums`** so ledger columns align cleanly.
