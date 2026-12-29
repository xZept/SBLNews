# Research & Architecture Decisions: Bundle 1

## Decision 1: Hydration-Safe `DisplayModeProvider` Without Breaking ISR
- **Decision**: Default server render to `"gym-floor"`. Inject a minimal inline pre-paint script in `layout.tsx` (matching `sbl_theme`) setting `document.documentElement.dataset.displayMode`. Hydrate React state in `DisplayModeProvider` inside `useEffect` from `localStorage["sbl_display_mode"]` (for guests) and `AccountProfile.display_mode` (when signed in), syncing cross-tab via `storage` event.
- **Rationale**: Keeps `/` and `/guidelines` 100% ISR (`revalidate = 3600`, zero `cookies()` calls) and avoids React hydration mismatch errors.
- **Alternatives considered**: Cookie-based SSR mode detection (rejected because `cookies()` forces dynamic rendering on `/` and `/guidelines`, violating Constitution Principle I and `ui-refactorization.test.ts`).

## Decision 2: `Experience Level` Filter Mapping
- **Decision**: Present `Experience Level` (`All Levels`, `Beginner`, `Intermediate+`) in `Gym-Floor Mode` and show `Trained Population` tooltip/label in `Nerd Mode`. Under the hood:
  - `All Levels` -> `trainedOnly = false` (no filter)
  - `Intermediate+` -> `trainedOnly = true` (`is_trained_population = true`, preserving existing URL param `trained_only=true` and `search_studies_hybrid` RPC compatibility!)
  - `Beginner` -> friendly guide/filter option that clears `trainedOnly` or filters beginner-accessible videos (`is_trained_population = false` when explicitly chosen on feed; on `/search` keeps `trained_only` backward compatible).
- **Rationale**: Zero breaking changes to `search_studies_hybrid` RPC signature or existing bookmarked search URLs.

## Decision 3: Plain-English Confidence Badges (`Strong Proof` / `Mixed Evidence` / `Early Debate`)
- **Decision**: Map `evidence_grade`:
  - `A` → `Strong Proof` (variant `meta`, hover/click reveals `GRADE A · Strong meta-analytic consensus`)
  - `B` → `Strong Proof` (variant `rct`, hover/click reveals `GRADE B · Consistent controlled trials`)
  - `C` → `Mixed Evidence` (variant `trained`, hover/click reveals `GRADE C · Emerging / mixed evidence`)
  - `D` → `Early Debate` (variant `abstract`, hover/click reveals `GRADE D · Preliminary / early debate`)
  In `Nerd Mode`, display `GRADE A` / `GRADE B` / `GRADE C` / `GRADE D` directly. In `Gym-Floor Mode`, clicking or hovering/focusing a badge reveals its underlying `GRADE` pill/tooltip cleanly without requiring a heavy tooltip library.
- **Rationale**: Satisfies plain-English gym-floor clarity while keeping GRADE transparency 1 tap/hover away.

## Decision 4: Legacy Time-Range URL Mapping
- **Decision**: Remove `hour` (`Past Hour`) and `day` (`Past 24 Hours`) from the `<select id="feed-time-range">` options; display `This Week` (`week`), `This Month` (`month`), `This Year` (`year`), `All Time` (`all`). In `parseFeedUrlParams()` and `normalizeFeedTimeRange()`, map `hour` and `day` deterministically to `"week"`.
- **Rationale**: Prevents empty-feed frustration while keeping old shared URLs (`/?t=hour`, `/?t=day`) valid.

## Decision 5: Bookmarks for Signed-In Users vs. Guests
- **Decision**: Signed-in users store bookmarks in `public.user_bookmarks` via Server Actions (`toggleBookmarkAction`, `removeBookmarkAction`) with explicit Zod UUID validation and `auth.uid()` RLS. Signed-out visitors save lightweight summary objects to `localStorage["sbl_saved_studies"]` (`max 100` items), with a subtle non-blocking sign-in sync hint and full view/remove support on `/profile` (`ProfileSignInGate`). When a guest signs in, any locally saved bookmark IDs can be synced cleanly via a one-click `"Sync local bookmarks"` action or automatic best-effort merge.
- **Rationale**: Zero sign-in friction on first visit while ensuring durable cross-device storage for signed-in users.
