# Quickstart Validation Guide: Product Positioning Cleanup

**Feature**: `028-product-positioning-cleanup`  
**References**: [data-model.md](./data-model.md) · [cleanup-contract.md](./contracts/cleanup-contract.md)

## Prerequisites

- Node.js 20+ and dependencies installed in `web/`.
- No Supabase connection or LLM API keys required for static/unit verification.

## Automated Typecheck & Test Verification

Run from `web/`:

```powershell
npx tsc --noEmit
npx vitest run tests/filter-bar.test.ts tests/guide-and-footer.test.ts tests/positioning-cleanup.test.ts tests/status-and-architecture.test.ts tests/ui-refactorization.test.ts tests/top-nav.test.ts
```

**Expected outcomes**:
- `tsc --noEmit` exits `0` with zero TypeScript errors.
- All 6 Vitest files pass 100%, verifying:
  - Zero user-visible RPG jargon across `web/src/**` (while internal `.rpg-dialog-frame` / `--shadow-rpg-dialog` tokens remain intact).
  - Updated `layout.tsx` metadata (`title`, `description`, `openGraph`, `twitter`).
  - `SiteFooter` and `GuidePage` omit `/status` and `/architecture` while keeping both page routes live.
  - Zero regressions in `FilterBar`, `TopNav`, `StatusPage`, `ArchitecturePage`, and `ui-refactorization.test.ts`.
