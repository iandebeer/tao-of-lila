# Reviewer notes 4 — 24 December 2026

Review branch: `codex/reviewer-notes-4`.

## Walkthrough

1. Create/open a persona diary and save its enduring question. The page shows a
   valid creation date and **Begin your first casting**. The off-board journey
   also has a readable full-width **Begin casting** action.
2. The next page displays the enduring question and central koan, then the optional
   **Ask a question specific to this casting.** field. Begin saves the selected
   question and enduring-context snapshot before starting the existing ceremony.
   Blank or whitespace input selects the enduring question. Legacy clients retain
   their existing draft-based Begin contract.
3. After six lines, request interpretation from the primary reverse. The complete
   reading opens and stays open through Yin-Yang progress, errors/retry and the
   saved response. Reduced motion leaves a static symbol and status text.
4. Read Image and Judgment, primary commentary, changing lines from bottom to top,
   then resulting-hexagram commentary. The primary reverse's changing-lines button
   opens this same reading at its changing-lines section. Done returns to the
   three-area result; the existing die advances the active encounter.
5. Returning through the persona diary's **Continue your journey** restores the
   existing workflow and position, including an unfinished ceremony. Dated notes,
   enduring question, central koan and the cover's saved-reading bookmark remain.
   Reopened readings use saved text. Done on historical readings opens their own
   historical result, with the already-completed die disabled.

Unannotated encounters have a compact date/tile/primary/result summary and saved
reading access. Questions, tile notes and reflections stay accessible in expanded
entries. Legacy encounters with unknown question provenance retain their content.

Tile reverses keep tile-specific traditional context. The repeated board-wide
historical paragraph is available from **About the Leela board**, and each
Chakra and plane section shows its mapped name and coloured gemstone. Hexagram
21 line 6 now says “ears” in the canonical Legge source, rebuilt reference library,
API catalogue and static catalogue. The content-derived reference version installs
alongside historical editions; saved AI prose is not rewritten or regenerated.

## Persistence and rollout

See the root architecture notes for the additive nullable question-context columns
and Begin semantics. No historical casting, question, reflection or reading is
rewritten. New Persona timestamps use ISO 8601 UTC; old Haskell UTC timestamps
are explicitly parsed, and absent dates stay unknown.

The local test preview is `http://127.0.0.1:8097/preview/journey/`, backed by a new
loopback PostgreSQL cluster on port 55448 under `/private/tmp/leela-review4-pg`.
It has no provider credentials. AI browser acceptance uses explicitly labelled
local response fixtures only. This iteration has not been deployed remotely or
promoted to production. Existing unrelated working-tree edits are excluded from
the review commit.

## Verification

- All four `cabal test` suites pass, including persona/admin persistence in fresh
  temporary schemas and 100,000 engine casting/movement samples. The new
  persistence cases cover ISO/missing dates, annotation/fallback, enduring context,
  exact resumption and duplicate-free result reopening.
- `cabal build all`, both yarrow esbuild targets, and the existing strict
  TypeScript configuration pass. The local Cabal config redirects its build log
  into `.runtime/` because the default global log is outside the workspace.
- All 20 non-browser Node script checks, 14 Bookshop tests, the complete-artwork
  check and the reproducible state-catalogue check pass.
- Existing kit API and vortex browser regressions pass against the disposable
  local preview, including consent, source-only movement, duplicate guards,
  locked/unlocked state and the separate vortex action.
- `scripts/reviewer4-browser-test.mjs` passes in Chromium and WebKit 26.5 at 320, 375, 390 and
  1280 CSS pixels: first cast, optional question, whitespace fallback, saved
  ceremony, slow/failing/successful interpretation, reduced motion, direct line
  navigation, Done, die, logout/login, position/notes/reading recovery, compact
  entries, line patterns 2/4/6 and unchanged, and representative chakra groups.
  Rare line patterns are presentation fixtures, never replacements for live casts.

Browser screenshots are in `/private/tmp/leela-review4-screenshots/` (Chromium)
and `/private/tmp/leela-review4-webkit/` (WebKit). Browser tests require a
loopback preview URL and explicitly supplied disposable `leela_preview` database;
fixture insertion refuses remote URLs.

Physical iPhone Safari remains untested. No live AI-quality or remote preview
acceptance is claimed. Historical line commentary which combines multiple lines
without identifying them is preserved together after the sorted source lines;
new responses identify each line explicitly. No new model request is made to
split historical prose.
