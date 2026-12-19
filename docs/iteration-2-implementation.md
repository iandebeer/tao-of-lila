# Iteration 2 implementation — 19 December 2026

Preview only: https://leela.day/preview. Production is unchanged.

## Completed changes

- Corrected the central koan, including server/model context, Bookshop, diary,
  casting and help. Standalone displays use three centred lines. Browser and
  Haskell wording have a contract test. Historical koan spellings are normalised
  at display boundaries while saved player prose and reading snapshots stay intact. Updated automatic-ribbon dialogue.
- Added live counters to limited persona fields and a separate persisted custom
  diary title. Covers, shelves, diary selection and exports use the custom title,
  falling back only when it is empty. Shelf ribbons protrude from the bottom.
- Avatar failures retain editable fields and offer retry, local portrait or
  continuation without an avatar. Provider-reported copyright/character and
  content restrictions are distinguished from quota, access and service failures.
- Added one enduring personal question and a separate persistent diary bookmark.
  Saving/editing a question creates no dated entry. Casting requires a saved
  question in the participant interface; optional reflections never gate it.
- Dated reflections can be created from readings or the diary, edited and
  individually deleted. Reading reflections reference their owned casting event;
  browsed Leela references record their tile. Broad reflections remain independent.
  Save feedback and retained edit drafts provide recovery after failed autosave.
- Exposed functional diary deletion on the bookshelf, with explicit confirmation
  naming the diary and explaining deletion of persona, readings and history.
- Automatically reveal the primary hexagram after line six, including recovery
  when the final casting was committed before reload. Resulting/primary navigation
  appears only for a distinct pair. Square action controls contain complete art,
  all six line marks and the movement die; changing lines also have non-colour cues.
- Single tap on artwork, keyboard Enter/Space and a visible Turn card control flip
  cards. Horizontal swipe/arrow navigation browses; reverse text scrolls natively.
  Embedded controls and selection do not flip cards. Reduced motion is respected.
- Browsing is separate from actual position and unlocking. Directed vortex actions
  require the actual origin. Traditional reference paragraphs are no longer hidden
  by deduplication against earlier text. Main hexagram readings keep Judgment,
  Image and optional personal interpretation; changing-line text has its own view.
- Removed redundant outer card frames, retained original assets and proportions,
  improved text wrapping/focus indicators and organised help into icon-led sections.

## Data and architecture

`persona_diaries` is an additive table with one row per persona, an enduring
question and a JSON diary bookmark. The earliest meaningful legacy diary question
is copied only when metadata does not exist. Existing entries, casting history,
accounts and game rules are retained. Old blank entries are preserved rather than
bulk-deleted; the participant UI creates no new placeholders. The old explicit
`diary-new` API remains compatible for legacy clients.

The existing persona attributes persist `diaryTitle`; no persona-name migration is
needed. New diary commands use existing selected-persona ownership, session locks,
transactions and revision checks. Client commands are serialised. Reflection event
ownership is checked before insertion. Automatic association of arbitrary earlier
reflections with the next casting has been removed. Logout flushes edits before
clearing the local edit map. See the root architecture document for the contract.

## UX and UI discrepancy register

| Component | Previous behaviour | Convention and problem | Implemented correction | Artistic effect |
| --- | --- | --- | --- | --- |
| Koan | Inconsistent commas, quote placement and two-line inscription | Consistent content; wrapping must stay in its container | Shared wording per runtime, three centred lines, wrapping | Same inscription/art |
| Persona form | Limits invisible while typing | Visible constraints and feedback | Live current/maximum counters | Small form annotation |
| Avatar | Error could strand creation | Recover in place and preserve input | Specific provider categories; editable fields, retry/skip/local image | Portrait remains optional |
| Diary covers | Persona name stood in for title | Separate named objects must retain supplied titles | Versioned custom title with explicit fallback | Same physical cover |
| Diary question | Mixed with encounter notes and koan | Stable profile data must be independent of dated activity | Enduring question above chronological reflections | Clearer inside page |
| Reflection creation | Entry first, then optional empty text | Create records on intentional save | No placeholder creation in UI; required nonempty new reflection | Quieter diary index |
| Diary deletion | Management control undiscoverable from returning shelf | Reachable destructive action and object-specific confirmation | Shelf management and named confirmation | Small management buttons below books |
| Bookmarks | Reading position mixed with journey navigation | Separate resumable tasks retain independent state | Persistent diary position; existing durable game workflow | Ribbon meaning clarified |
| Casting entry | Small symbol with little explanation | Essential actions need visible targets and guidance | Larger stalk target and concise label; question recovery path | Existing stalk pictogram retained |
| Sixth line | Another activation required | Completed operation should proceed predictably | Automatic primary reveal; reload recovery | Ceremony retained |
| Hexagram strip | Uneven/cropped controls | Balanced, usable targets and complete information | Three squares, contained thumbnail, six non-colour line marks | Existing graphical vocabulary |
| Card flip | Double click and horizontal gestures flipped | Familiar tap/keyboard operation, gesture alternatives | Tap artwork/Turn card/Enter; arrows and swipe browse | Reversible illustrated card retained |
| Card reading | Oversized scroll buttons and nested layout | Native scroll, selectable text and usable forms | One native prose scroller, compact padding, protected controls | Decorative reverse retained |
| Tile browsing | Adjacent states lacked obvious controls | Visible alternatives to gestures | Previous/next arrows and keyboard/swipe; actual position shown | Discreet directional controls added |
| Vortices/locks | Historical origins could look actionable; destinations ambiguous | Availability must reflect current state | Active origin required; unvisited explanation; browsing never unlocks | Only meaningful live footer actions |
| Traditional reference | Shared paragraphs removed under their own heading | A heading needs substantive content | Render reference prose within its section | Fuller textual reverse |
| Reflection invitation | Text invited writing without a form | An invitation to act needs a working control | Optional labelled textarea, save, feedback and diary persistence | Small writing area on reverse |
| Frames | Artwork framed again by the shell | One coherent container without distortion | Removed extra front border; kept asset aspect ratio | Original Vedic/Chinese frame preserved |
| Help | Dense screen-specific paragraph | Short titled sections with icon examples | Sectioned graphical legend and corrected interaction guidance | Main artwork stays uncluttered |

## Validation

- `cabal test --test-show-details=direct`: all four suites pass, with both
  persona and administrator PostgreSQL suites enabled on a disposable local
  database. Includes 100,000 deterministic casting/movement checks and new diary
  creation, reload, bookmark and deletion regressions.
- Browser journey: `scripts/iteration2-browser-test.mjs`, Chrome with touch input.
  Tested prologue/koan, fictional persona, mocked avatar service failure and
  recovery, custom title, enduring-question save/edit, no blank entries, six
  actual server line operations, automatic primary reveal, primary/resulting and
  line exploration, movement, browsing isolation, card flip, reading reflection,
  reflection edit/delete, reload, UI logout/login and confirmed diary deletion.
- Viewports: 375×812, 390×844, 844×390 and 1280×900. Checked horizontal overflow,
  text at 200% root size, keyboard flipping and reduced-motion setting.
- Node regressions cover persona fields/creation, avatar recovery, authentication,
  diary gestures, 72 Leela records, 64 bilingual hexagram source panels, all 20
  directed vortices, card interactions/assets, interpretation recovery, private
  casting, shared koan/title contract, cache versioning and preview routing.
- Fourteen Bookshop flow/prologue/study tests pass with the revised wording.

## Interpretation and remaining review

The supplied movement rules and vortex configuration are unchanged. In particular,
16→4 remains an incoming reference on tile 4, never a departure action there.
Personal question edits affect future castings; an existing reading retains its
original question snapshot. Broad journey reflections are intentionally not linked
to a later unrelated casting. Legacy questions stay readable in saved encounters.

No complete WCAG 2.2 AA conformance claim is made. Physical iPhone Safari/browser
chrome, VoiceOver, a full contrast audit, real OS text-size settings, print/share
and real provider avatar/content-policy failures still need hands-on review.
Chrome viewport/reduced-motion checks and mocked service failures are explicitly
limited to those environments. Inspected the mobile tile 4 screenshot: its footer contains only the closed lock
when unvisited, with no actionable vortex or partial symbol. Existing footer
masking retains the old artwork bytes; subtle paper-colour patches remain an
artistic refinement for the next visual review. Rounded-corner clipping removes
the supplied Leela fronts’ black corner canvas without regenerating them.

The artistic changes are chiefly visible navigation/turn controls, a reflection
form and fuller help. Bookshop art, physical diary, card fronts, monk, yarrow
stalks, vortex imagery, philosophy and game mechanics remain in place.

## Release

Implementation commits: `8dd3ed0347d958b23b13292b7c038d9232167857` and final
`f8161d1c5c7a63ec7760d9450ff5ed10c2dce480`, pushed to
`codex/restricted-leela-preview`.

Railway preview deployment `1b8dc14b-0da6-4bf1-a422-cc9cf5310f4c` is **SUCCESS**,
pinned to final implementation commit `f8161d1`. Project
`leela-restricted-preview`, environment `preview`; production was not deployed.
Release identity: `iteration-2-2026-12-19`; committed source fingerprint
`e05167ea7ed3de90602bab7f0f8ae69fd674ec480bd838642afcbc9a023a73a4`.

Five final-deployment Railway checks are **VERIFIED**:

| Check | Evidence | Verifier |
| --- | --- | --- |
| Public preview route | Script exited 0: public manifest and application script match final source; no-store cache policy | `570b213f-c7d2-44f1-8d33-2f0760337b7a` |
| Source identity | Manifest GET returned 200 in 207 ms and contained the exact committed fingerprint | `2a4ae01f-a59c-4ecf-9d03-f89b9ae0227e` |
| Reversible cards and browse isolation | Browser turned tile 2, read its reference, browsed tile 3 and still saw current position 2 | `4e068823-0306-494c-82de-0d02c3be9c66` |
| Bookshop wording | Browser saw each corrected koan line and the automatic-ribbon dialogue | `77b428f2-e248-4a76-8136-897003c816cf` |
| Durable journey | Script exited 0: registered test account, custom title/question, six lines, reflection CRUD, login restoration, independent bookmarks and movement; test persona deleted afterwards | `8a1bc143-4736-405d-bfa0-5b90da451f00` |

One earlier source-identity probe (`dcd92ea8-5a32-4e7a-a9b6-ac027d97e90d`)
failed because its expected text was incorrectly entered as `ae361f`. This was a
check-configuration error. The corrected probe above uses the full fingerprint
read from the committed manifest and passes; no application rollback was needed.
The prior implementation deployment also passed its four live checks before the
final follow-up was deployed.

The report-only follow-up commit records this evidence; Railway remains pinned to
the tested implementation commit. Existing uncommitted pamphlet edits were
excluded from both implementation commits and left unchanged.
