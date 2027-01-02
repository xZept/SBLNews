# Feature Specification: Clickable Creators & Creator-Scoped Search

**Feature Branch**: `032-clickable-creators`

**Created**: 2027-01-02

**Status**: Draft

**Input**: User description: "using the handoff summary in decision.md" (sourced from `.specify/assessments/clickable-creators/decision.md` — Option B: Lightweight Dedicated Creator Pages)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Click Through to a Creator's Dedicated Page (Priority: P1)

As an SBL News visitor browsing video breakdown cards on the home preview, feed, or search results—or reading a full video breakdown page—I want to click the creator's name to open a dedicated page for that creator inside SBL News so I can immediately see all of that creator's indexed videos without manually hunting for filter controls.

**Why this priority**: Currently, creator names on video cards are non-interactive text and creator names on video breakdown pages exit directly to YouTube. Making creators clickable inside SBL News is the foundational capability that unlocks creator-level discovery while keeping outbound YouTube attribution intact.

**Independent Test**: Open the home preview, feed, search results, and a video breakdown page. Click a creator's name on any card or breakdown header and verify navigation lands on that creator's dedicated page showing only that creator's published videos, while an explicit outbound link to the creator's YouTube channel remains 1-click accessible on both the video breakdown page and the creator page header.

**Acceptance Scenarios**:

1. **Given** a visitor is viewing a video card showing a mapped creator on the home preview, feed, or search results, **When** they click the creator's name, **Then** they navigate directly to that creator's dedicated page inside SBL News (no external exit, no manual filter selection required).
2. **Given** a visitor is viewing a video breakdown detail page for a video with a mapped creator, **When** they click the creator's name, **Then** they navigate to that creator's dedicated page inside SBL News, and a separate, clearly labeled outbound link to the creator's YouTube channel remains visible and opens the original YouTube channel in a new tab.
3. **Given** a visitor lands on a creator's dedicated page, **When** the page loads, **Then** they see a compact creator header displaying the creator's display name, total count of published indexed videos from that creator, a direct outbound YouTube channel link (when a channel URL is available), and a concise non-affiliation cue linking to the site's disclaimer.
4. **Given** a visitor shares or bookmarks a creator's dedicated page URL and opens it directly later, **When** the page loads, **Then** it renders that same creator's header and published videos reliably.

---

### User Story 2 - Browse, Sort, and Filter a Creator's Video Catalog (Priority: P2)

As a visitor on a creator's dedicated page, I want to browse a paginated list of that creator's published video breakdowns with familiar sorting and filtering controls so I can quickly find their most recent, most popular, or topic-relevant breakdowns in my preferred reading mode and visual theme.

**Why this priority**: Once a visitor arrives on a creator's page, they need a clean, structured way to explore the creator's indexed library—especially for creators with many videos—consistent with the rest of SBL News.

**Independent Test**: Navigate to a creator's page containing multiple published videos across more than one page. Verify pagination, sort order changes, filter resets, Gym-Floor vs. Nerd Mode presentation, and Dark/Light theme switching all work cleanly without losing creator context or introducing horizontal overflow on mobile, tablet, or desktop viewports.

**Acceptance Scenarios**:

1. **Given** a creator has more published videos than fit on a single page (default 10–12 items per page), **When** the visitor browses the creator page, **Then** videos are paginated with clear navigation controls and the total count reflects only that creator's published videos.
2. **Given** a visitor is on a creator's page, **When** they change the sort order (e.g., newest, most popular, most discussed) or apply available topic/experience filters, **Then** only that creator's published videos are reordered or filtered and the creator header remains in view.
3. **Given** a visitor toggles between Gym-Floor Mode and Nerd Mode, or between Dark and Light themes, **When** the creator page renders, **Then** labels, badges, contrast, and layout follow the site's active mode and theme consistently with zero horizontal overflow at phone (`390px`), tablet (`768px`), and desktop (`1440px`) widths.
4. **Given** a visitor clicks a video card's bookmark or discussion link from a creator's page, **When** they interact with it, **Then** it behaves identically to video cards on the main feed.

---

### User Story 3 - Search Within a Single Creator's Videos (Priority: P3)

As a visitor on a creator's dedicated page, I want to search specifically within that creator's indexed videos—and optionally hand off my question to creator-scoped Ask AI—so I can find what that creator has covered on a specific training topic without unrelated creators diluting the results.

**Why this priority**: Browsing works for small catalogs, but targeted creator-scoped search delivers high value when visitors remember a creator covering a topic and want to jump straight to that creator's breakdown or an AI-synthesized summary grounded in that creator's videos.

**Independent Test**: On a creator's page, enter a training keyword in the creator-scoped search bar and submit. Verify results contain only published videos from that creator matching the query (or an informative empty state with an option to clear the query or expand to site-wide search). Trigger "Ask AI" from the creator page and verify the user lands on the site's Ask AI search experience pre-scoped to that creator and query.

**Acceptance Scenarios**:

1. **Given** a visitor is on a creator's dedicated page, **When** they enter a query in the creator-scoped search input and submit, **Then** 100% of returned standard search results belong exclusively to that creator's published videos, and the visitor remains inside that creator's page context.
2. **Given** a visitor's creator-scoped search returns zero matching videos, **When** the empty state renders, **Then** the visitor sees a clear message indicating no videos from this creator matched the query, along with 1-click actions to clear the search or run the same query across all creators on the site-wide search page.
3. **Given** a visitor has entered a query (or wants to ask a question) on a creator's page, **When** they choose the "Ask AI" action, **Then** they are taken to the existing site-wide search experience in Ask AI mode pre-scoped to that exact creator and query text, without duplicating the full Ask AI interface on the creator page.
4. **Given** a visitor performs repeated standard keyword or semantic searches inside a creator's page, **When** they submit queries, **Then** standard search remains completely free and unlimited without requiring sign-in.

---

### Edge Cases

- **Creator marked inactive or missing a public creator profile record**: Some published videos may belong to a creator channel that is marked inactive or lacks an active entry in the creator directory record. In these cases, the creator link MUST still resolve using the channel identifier fallback so published videos remain navigable and never lead to a dead link or broken page.
- **Unmapped or missing creator on a video**: If a published video record has no creator identifier or display name, the card/header displays a non-linked fallback label rather than a broken internal link.
- **Unknown or invalid creator URL**: Visiting a creator URL slug or identifier that does not match any creator with published videos renders a clear, polite "not found" state with navigation back to the main feed and search pages.
- **Creator exists with zero published videos**: If a valid creator route resolves to a creator who currently has zero published videos (for example, pending moderation or archived), the page shows the creator header with count `0`, the outbound YouTube channel link (if available), and a helpful empty state linking back to the main feed.
- **Creator with no outbound YouTube channel URL**: If no valid, safe external channel URL is stored for a creator, the outbound YouTube channel button is omitted rather than rendering a broken or unsafe link.
- **Duplicate/special characters in creator display names or slugs**: Slugs and fallback identifiers must be URL-safe, and creator names containing punctuation or non-ASCII characters must render cleanly without breaking links or page layout.
- **Unauthenticated visitors & private data boundaries**: Creator pages, counts, and creator-scoped searches MUST expose only published video summaries and public creator attribution fields—never pending/rejected videos, raw video transcripts, transcript chunks, or private user data.
- **Empty or whitespace-only creator-scoped search**: Submitting an empty search resets to the creator's full paginated video listing rather than showing an error or leaving the creator scope.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST render creator names on video breakdown cards (home preview, feed, search results, and any compact citation/preview cards that show clickable creator attribution) as internal links pointing to that creator's dedicated page whenever a valid creator identifier or slug is available.
- **FR-002**: System MUST convert the creator name on each video breakdown detail page into an internal link to that creator's dedicated page while preserving a separate, clearly visible outbound link to the creator's original YouTube channel (when a valid channel URL exists).
- **FR-003**: System MUST provide a dedicated, shareable creator page route (defaulting to `/creators/[slug]`, resolving by creator slug or falling back to channel identifier) displaying a compact page header with: creator display name, count of published indexed videos for that creator, direct outbound YouTube channel link (when available), and a concise non-affiliation cue linking to `/guide#disclaimer`.
- **FR-004**: System MUST resolve creators resiliently across both the active creator directory records and the curated channel records associated with published videos, so that published videos belonging to an inactive or channel-only creator remain navigable without broken links.
- **FR-005**: System MUST display a paginated list (10–12 items per page) of only that creator's published video breakdowns on the creator page, reusing existing video card presentation, bookmark/discussion actions, reading-mode support (Gym-Floor / Nerd Mode), and Dark/Light theme styling.
- **FR-006**: System MUST support deterministic sorting and filtering controls on the creator page strictly scoped to that creator's published videos, while allowing visitors to clear filters or reset to the creator's full catalog in one action.
- **FR-007**: System MUST provide a creator-scoped search input on the creator page that executes standard public hybrid search (keyword and semantic) strictly scoped to that creator's published videos without losing creator page context, and renders results inline (with empty-state actions to clear the query or expand the query to site-wide search).
- **FR-008**: System MUST provide a clear "Ask AI" action on the creator page that navigates to the existing site-wide search experience in Ask AI mode pre-scoped to that creator's channel identifier and the visitor's current query, without duplicating the full Ask AI synthesis interface on the creator page.
- **FR-009**: System MUST restrict all creator page data queries and creator-scoped searches to summary public fields of published videos and public creator attribution fields only; raw transcripts, transcript chunk text, pending/rejected items, and internal embeddings MUST NOT be exposed to visitors.
- **FR-010**: System MUST validate all outbound creator YouTube URLs so only safe web URLs are rendered, and MUST omit the outbound link gracefully if no valid URL exists.
- **FR-011**: System MUST render the creator page inside the standard readable content column matching the site's Neo-Brutalist Sky Blue visual system across Dark (default) and Light themes, with compact pixel-font header typography (no tall hero banner) and zero horizontal overflow on mobile (`390x844`), tablet (`768x1024`), and desktop (`1440x900`) viewports.
- **FR-012**: System MUST handle missing/unknown creator routes with a clean "not found" state and creators with zero published videos with an informative empty state, both providing clear navigation back to `/feed` and `/search`.
- **FR-013**: System MUST NOT introduce new server API endpoints, creator accounts, YouTube profile/avatar/subscriber syncing, per-creator consensus dashboards, or a standalone creators directory page as part of this feature.
- **FR-014**: Documentation governance: Expanding the approved user-facing page routes from 13 to 14 to authorize the dedicated creator page route MUST be tracked via a formal Constitution Principle V (`MINOR`, `2.5.0 -> 2.6.0`) amendment prior to implementation completion.

### Key Entities

- **Creator**: A curated science-based lifting content creator featured on SBL News. Key public attributes: display name, URL-safe slug (when assigned), external platform channel identifier, safe outbound YouTube channel URL (optional), and active status.
- **Published Video Breakdown**: An indexed, approved creator video available publicly on SBL News. Key summary attributes used on creator pages: title, publication date, channel identifier, creator display name, channel URL, key takeaway summary, training hub/topic tags, experience level, evidence badges, and discussion count. Excludes raw transcripts, chunk text, and embeddings.
- **Creator Page View**: The combined presentation for a single creator, consisting of the creator's public attribution header, total published video count, creator-scoped search query state, active sort/filter/page state, and matching published video breakdown summaries.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Visitors can reach a creator's dedicated video catalog inside SBL News in exactly **1 click** from any video card or video breakdown detail page displaying a mapped creator.
- **SC-002**: **100%** of standard searches submitted from a creator's dedicated page return results exclusively from that creator's published videos without leaving the creator's page context.
- **SC-003**: **100%** of "Ask AI" handoffs triggered from a creator's dedicated page preserve both the creator scope and the entered query text on arrival at the site-wide search experience.
- **SC-004**: Direct outbound YouTube channel attribution links remain visible and **1-click accessible** on both the creator page header and video breakdown detail pages whenever a valid channel URL exists.
- **SC-005**: **0** instances of raw transcript text, transcript chunk text, pending/rejected videos, or unmapped/broken creator links are exposed on any creator page or creator-scoped search result.
- **SC-006**: Creator pages render with **0** console/hydration errors and **0px** horizontal overflow across Dark and Light themes, Gym-Floor and Nerd modes, and mobile (`390x844`), tablet (`768x1024`), and desktop (`1440x900`) viewports.
- **SC-007**: **0** new server API endpoints or paid recurring third-party services are added to deliver this feature.

## Assumptions

- **Canonical URL shape**: The dedicated creator page uses `/creators/[slug]` as the primary shareable path, with resilient fallback lookup by YouTube channel identifier when a creator lacks a slug or active directory entry.
- **Inline search with Ask AI handoff**: Standard creator-scoped hybrid search renders results inline on the creator page (preserving creator context and keeping the search bar focused on that creator), while "Ask AI" synthesis hands off to the existing `/search` Ask AI mode pre-scoped to that creator's channel identifier and query to avoid duplicating the full Ask AI workspace.
- **Caching model**: Consistent with existing public feed and guideline pages, the creator page will remain fast and free-tier friendly (static/incrementally revalidated shell with client-side interactive filtering/pagination/search), finalized during technical planning.
- **Governance gate**: This specification follows the `go` verdict in `.specify/assessments/clickable-creators/decision.md` (Option B — Lightweight Dedicated Creator Pages), which explicitly authorizes the work pending a `MINOR` Constitution Principle V amendment (`2.5.0 -> 2.6.0`, increasing approved user-facing routes from 13 to 14).
- **Live catalog size**: While migration seeds show only a subset of active creators, the feature is designed to scale cleanly whether 1 or dozens of creators are active in production.
- **Attribution & non-affiliation**: Displaying an explicit outbound YouTube channel link and a concise non-affiliation cue linking to `/guide#disclaimer` on the creator page header (alongside keeping an outbound YouTube channel link on `/study/[id]`) satisfies the project's creator attribution and watch-credit commitments.
- **No schema refactor required**: Resolving creators across the existing creator directory and curated channel records avoids an invasive database table consolidation as a prerequisite for this feature.
- **Out-of-scope boundaries**: Creator accounts/logins, YouTube avatar/banner/bio/subscriber syncing, per-creator consensus dashboards, a standalone `/creators` directory index page, ingestion/moderation pipeline changes, and new Route Handlers remain explicitly excluded.
