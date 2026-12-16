# Tao of Leela State Viewer

The journey's current/reachable states, movement cards, result figures
and historical casting links open one reusable, read-only native dialog. It
retains the underlying form and journey stage. Escape or Close dismisses it;
focus returns to the original control. Phones use a vertical bottom sheet;
larger screens place the two trigram fields beside the hexagram.

## Canonical records and provenance

`data/references/leela-editorial.json` contains a consistent 72-square naming
scheme and original project commentary. The obsolete ten-state prototype has
been replaced with the user's approval. `data/leela.json` is its domain projection.
The complete source library in `data/references/library.json` supplies the same
identities to the viewer and the interpretation database.

No modern Johari commentary is reproduced. Bhagavad Gita excerpts are clearly
labelled thematic background, not a historical commentary on numbered squares.
The existing 55 → 3 and 37 → 66 reference transitions remain informational;
this content change does not alter casting, movement or board topology.

Trigram names, Chinese, natural images, lines, and both directional arrangements
are migrated from `assets/bagua.json`. Animal and family associations follow
Shuo Gua (Discussion of the Trigrams), sections 8 and 10:
https://www.themathesontrust.org/papers/fareasternreligions/Yijing-Shuo_Gua-Wilhelm-Lynn.pdf
These are symbolic associations, not attributes of the Player. Hues are a
Tao of Leela editorial palette, not asserted universal traditional colours.
Artwork remains nullable pending the approved deck. The preview branch adds
explicit later Five Phase correspondences (separate from natural images):
Qian/Dui Metal, Zhen/Xun Wood, Kan Water, Li Fire and Kun/Gen Earth. These
follow Bent Nielsen, *A Companion to Yi jing Numerology and Cosmology* (2003),
pp. 9–10, Table 1; the source URL is included in the catalogue. These later
correlations are labeled as such, rather than attributed to the oldest text.

All 64 hexagrams include Chinese names and paired Chinese/Legge Judgments,
Images and all six line texts. Primary changing lines are also shown separately.
Readers can expand all six lines and the special all-changing passages for
hexagrams 1 and 2. Text is escaped before rendering. The Haskell lookup table
validates the binary-to-King-Wen mapping; bit zero is the bottom line.

## Build and API

Run `node scripts/build-state-catalog.mjs` after seed or metadata edits. The
checked-in JSON catalogue snapshots are deployment data, shared by the API
and database-free browser demo. `--check` detects stale snapshots without
writing. Docker regenerates them from sources on every build.

`Domain.StateView` provides typed records (including `Snake | Ladder`), pure
lookup functions and catalogue validation. Startup loads the catalogue and
rejects incomplete ID ranges, duplicate keys, inconsistent hexagram/trigram
structure, invalid reference destinations, unsafe asset paths and invalid hues.
`GET /state-views` exposes the validated, versioned catalogue without login.
Existing `/states` and `/hexagrams` responses retain their compatibility.

Future contextual interpretation can use `lookupStateView`,
`lookupHexagramView`, `lookupTrigramView` and `transitionDestination` to compose
canonical facts with existing `ContemplationContext`, Persona, question and
history. The reference edition must stay labelled and must never be inserted
as an actual movement event. The current LLM prompt is unchanged. Browser
selection uses the engine's stored primary/resulting values and changing-line
positions; it does not derive an oracle result or movement.

## Original artwork

Public assets live under:

- `app/public/assets/leela/states/`
- `app/public/assets/iching/animals/`
- `app/public/assets/iching/trigrams/`

Add original PNGs there and set `visualIdentity.imageAsset`,
`trigramVisual.imageAsset`, or `animalImageAsset` to the root-relative URL,
for example `/assets/iching/animals/horse.png`. Images preserve aspect ratio
and constrain their size; null assets render nothing, and failed image loads
hide the image without hiding any identity, association or interpretation.
Do not put asset paths, colour meanings, or destinations in UI templates.

## Validation

- `cabal test`: typed retrieval, all 64 King Wen mappings, both reference
  transitions, absent artwork, duplicate IDs and invalid destinations.
- `node scripts/build-state-catalog.mjs --check`: packaged snapshots match sources.
- `node scripts/state-viewer-test.mjs`: preserved seeds/trigrams, all slots,
  independent primary/resulting navigation, same-hexagram casts, safe PNGs,
  missing/broken artwork, retry, late responses after close and focus return.
- Existing journey and Persona UI regression scripts still apply.

The known movement-statistics failure is documented in responsive-journey.md;
it is unrelated to this display layer. Native Cabal currently needs the Mac's
Xcode licence accepted; the same tests can run in the existing Linux build image.

## Local field constraint

The complete 72-state catalogue stays in the data model. Neither the welcome
screen nor normal gameplay renders a full board. The progress screen shows only
the occupied state and the engine-provided reachable destinations; there is no
padding to six cards and no wider viewport expansion of the state set. Phone
cards are vertical; tablet/desktop can use two columns for the same records.

Clicking or tapping a card’s text, artwork, or padding opens its expanded
description in the state dialog. The Explore button provides keyboard access;
Close, Escape, or a click outside the dialog dismisses it and restores focus. Opening a destination
or its transition preview does not call any movement endpoint or modify current
position. Active transition markers come only from the game projection, never
from the separate traditional-reference edition. The existing live engine has
no active topology; demo fixtures exercise preview markers and expanded views.
`node scripts/local-field-test.mjs` covers visibility at ordinary and final
positions, selectable current/future states, and non-mutating transition previews.

The local progress field and tile dialog now show both endpoints of all ten snakes
and ten ladders in the reference board. An in-scope destination links back to its
origin; an in-scope origin links forward to its destination. Endpoint links can
open out-of-scope tile details without adding reachable cards or moving the Persona.
The screen and dialog share one catalogue request per page.

## Live snake and ladder movement

The engine now follows all ten snakes and ten ladders after a nonzero move lands
on an origin. The movement screen distinguishes landing from final destination;
acknowledgment saves the endpoint. Zero movement remains still. See
[movement behavior](responsive-journey.md#live-snake-and-ladder-movement-2026-10-13).

## Directed vortex controls — 16 December 2026

The live engine and catalogue use the following Harish Johari 72-square board
endpoints, cross-checked against the [published board map](https://en.quantumgame.love/guide/leela-board-72-squares.html).
The first row (1–9) has snake arrivals but no outgoing snakes or ladders.

| Ladder | Snake |
| --- | --- |
| 10 → 23 | 12 → 8 |
| 17 → 69 | 16 → 4 |
| 20 → 32 | 24 → 7 |
| 22 → 60 | 29 → 6 |
| 27 → 41 | 44 → 9 |
| 28 → 50 | 52 → 35 |
| 37 → 66 | 55 → 3 |
| 45 → 67 | 61 → 13 |
| 46 → 62 | 63 → 2 |
| 54 → 68 | 72 → 51 |

The old card fronts print the connection at both ends, creating an apparent
upward vortex at a snake’s tail. Fronts now render directed native controls;
incoming relationships remain on the reverse. The current unlocked vortex control explicitly travels to its destination.
The die stops on the origin first so the player can explore its meaning. Reference
links on the reverse still open information without moving the persona. Both
landing and travel remain entirely engine-owned.

Permanent locks are also part of the supplied raster art. Native SVG paint over
those footer glyphs now makes locks reflect persona-specific history. Paper
colours and printed-circle bounds in `journey/leela-footer-art.js` were sampled
from the unchanged 360px approved cards; they have no rule semantics. No image
is regenerated or rewritten. A vortex replaces the lock on a visited outgoing origin; yellow yarrow sticks
replace it on other visited tiles. Only one footer control is shown at a time. Pending moves
and browsing do not unlock anything. On a previously visited tile, that icon
returns to the current tile before casting. Current tiles use it to begin/resume
a casting or reopen the saved result, with no separate Begin casting text button.

Validation: `node scripts/leela-footer-test.mjs`, complete artwork hash checks,
Cabal transition/landing-history tests, and the consolidated browser flow cover
all 72 card footers, all 20 directed links, first-row absence, visited/pending
states, persona isolation and icon-only casting.

### Pictogram and travel refinement

The native footer now displays either the locked state, an explicit vortex action,
or a yellow bundle of yarrow sticks. A casting landing on an origin is durable
before travel. Flipping, consultation, diary visits and reload leave that origin
occupied; tapping the vortex is the only action that commits the departure. The
server rejects fresh casting there, including through prototype endpoints.
The monk and diary pictograms are 48px, matching the persona control. Monk is
left-aligned under the illustration; diary is right-aligned. Source artwork is
reused unchanged, with no new generated raster assets.

`vortex-travel-test.mjs` exercises the real server/UI at the deterministic
9 → 10 → 23 fixture, including preserved exploration, duplicate protection,
blocked casting, reload, historical browsing and measured pictogram sizes.
The database suite separately exercises all 20 canonical transitions and legacy
resting origins. The fixture installer only accepts a loopback preview database.
