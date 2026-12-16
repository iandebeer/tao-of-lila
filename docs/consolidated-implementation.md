# Illustrated journeys and returning Bookshop — 16 December 2026

## Implementation

- The approved Leela/hexagram WebPs, recessed cards, yarrow renderer and Bookshop
  illustrations are reused unchanged. The local Bookshop reference PDF and master
  geometry PDF were inspected; no separate hexagram-design PDF was available.
- Returning login opens the monk’s brief welcome, game book and named diaries.
  The first-time narrative still introduces the book, koan and perspectives.
- New personas start at position 0. Entry uses changing-line count; subsequent
  moves preserve the saved movement rule and existing snakes/ladders.
- Completed castings activate directly through the die; optional diary and monk
  visits never gate movement. Revision checks protect casting and move persistence.
- Cards flip left to text/right to art, with keyboard and double-click equivalents,
  animation respecting reduced motion, and scrollable reverse text. All 72 tiles
  can be browsed independently; a home icon returns to the recorded position.
- Monk and diary pages restore the viewed tile and side. Resulting hexagrams have
  a direct return to primary; zero changes disables the resulting transformation.
- Persona-owned diary entries support independent questions/reflections,
  timestamps, multiple entries per day, autosave and pending tab-draft recovery.
  The newest unassociated entry attaches to the next completed casting. Earlier
  event-backed entries remain editable; cast snapshots remain immutable.
- Diary tools edit personas, resume journeys, confirm permanent deletion, share
  a text file natively, download a text fallback and print via the browser (with
  Save as PDF where supported). The same cover/ribbon language identifies books.
- Monk consultation accepts direct/follow-up questions. A server whitelist adds
  the owned persona and current/recent casting facts; diary prose is excluded.
  Existing persisted AI consent and provider storage opt-out remain enforced.

## Database changes

Startup transactionally widens the session-position check to 0–72 and changes
only the default for future sessions to 0. No historical rows are repositioned.
The additive `diary_entries` table stores persona ownership, optional casting
association, position, question, reflection and creation/update timestamps.
Deletion cascades within the selected owned persona. No database export or
production migration is performed. Obsolete account-owned schemas and corrupt
workflow documents now fail without erasing user histories.

## Conservative design decisions and limits

The existing monk reply artwork is reused for the listening consultation; a new
leaning-forward illustration was not generated. Plain text and browser Print /
Save as PDF are the export formats. Native sharing depends on device support.
Browse position is temporary UI state; recorded position is authoritative.
Consultation exchanges remain in memory for the current app session. Browser
viewport and synthetic gesture checks do not replace physical iPhone/Safari or
Mac trackpad acceptance. Production is outside this release’s deployment scope.

## Verification

Run `cabal test` with `TAO_PERSONA_TEST_DB` and `TAO_ADMIN_TEST_DB` pointing to a
disposable local PostgreSQL database. The suites create isolated schemas and
cover all seven entry counts, direct/duplicate moves, preserved vortex rules,
independent diaries, ownership denial, association and non-destructive recovery.

Run existing `scripts/*test.mjs` unit checks and `node --test test/bookshop-*.test.cjs`.
`node scripts/card-interactions-test.mjs --require-complete` checks all supplied
artwork, binary identities, gestures and bilingual reference content.

`LEELA_TEST_URL=http://127.0.0.1:8096/preview node scripts/consolidated-browser-test.mjs`
runs real browser acceptance (requires Playwright and installed Chrome). Use
`LEELA_PLAYWRIGHT_MODULE` to locate an existing installation and
`LEELA_BROWSER_CHANNEL` to select another installed Chromium channel. It uses
clearly named disposable accounts; never point it at production.

Local acceptance passed all four Cabal suites with the persona/admin database
suites enabled, all 16 existing Node script checks, 14 Bookshop tests, complete
artwork validation, and the real-browser flow at 375×667, 375×812 and 1280×900.
The browser uses deterministic mocked responses for conversation continuity and
simulates the native-share and print adapter calls. It verifies real text-file
downloads; physical share sheets and print dialogs remain device acceptance.
Server tests separately verify that monk context contains casting/profile facts,
excludes private diary/event prose, and rejects another account’s persona.

The preview exposes `journey/release.json` with a source fingerprint to distinguish
this release from cached/previous builds. Railway identity and remote acceptance
are recorded in the delivery report. The existing uncommitted pamphlet prose and
PDF build-script edits are retained separately and are not part of this commit.
