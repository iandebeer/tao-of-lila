# Architecture

The application follows a small functional-core, imperative-shell structure.
The pure domain model should remain easy to test without HTTP, files, databases,
or browser code.

## Core Model

```text
State -> Change -> Meaning
```

The conceptual transformation model is categorical. Leela states form a
consciousness category, I Ching hexagrams form a change category, Taoist
cosmology informs symbolic categories, and player journeys carry context through
reflection. See `docs/category-theory.md` for the full ontology.

The application separates three explicit concerns:

```text
State and rules -> Persistent journey engine -> Rendering
       |                    |                       |
I Ching/Leela facts   Persona history     Visual projection
```

The state and rules layer determines casting, hexagram change, movement, and
Leela topology. The journey engine records a Persona's journey as events.
The renderer receives a resolved snapshot and must not calculate movement or
mutate the journey. Advice is a separate interpretation over recorded facts,
not part of state transition logic.

`Domain.Contemplation` builds a compact, immutable context from a completed
game event and canonical textual material. `Interpretation.ContemplationModel`
is the provider-neutral effect boundary; `Interpretation.OpenAI` is its first
imperative adapter. Neither module can feed values back into casting or
movement.

The long-term internal key for I Ching data is the six-bit binary hexagram
value from `0` to `63`:

```text
bit 5 = top line
bit 0 = bottom line
```

Broken Yin lines are encoded as `0`, solid Yang lines as `1`. This makes
changing-line transformations efficient because each moving line maps directly
to one bit.

## Functional Core

- `Domain.Types` defines immutable records for Leela states, hexagrams, moving
  lines, readings, and interpretations.
- `Domain.HexagramIndex` provides O(1) lookup tables keyed by binary hexagram
  value, beginning with binary value to King Wen number.
- `Engine.Reading` turns a `ReadingRequest` and loaded `DomainData` into a
  `Reading` without IO.
- `Interpretation.Engine` composes meaning from state, change pattern, and
  active lines without knowing about HTTP, files, or databases.

The working `Engine.Casting` state machine remains a self-contained subsystem.
The game engine consumes its result through a stable contract rather than
embedding participant, persistence, or rendering concerns in casting.

## Journey Model

The persistent model grows around this ownership hierarchy:

```text
Player (authenticated User)
  Persona (many per Player; constructed identity)
    Avatar (visual representation)
    Journey (existing GameSession; one resumable journey initially)
      GameState / workflow
      GameEvent / Question / casting / journal / advice
```

`GameState` is the current projection of a session. `GameEvent` is the durable
record of how it changed. Events are append-only so the journey can be replayed
instead of merely overwriting a current position.

A question belongs to a Persona's encounter recorded by a game event. It
does not belong to the shared Leela state definition. Journal entries and advice
have the same event context, while canonical Leela and I Ching source material
remain shared domain data.

The pure turn contract is conceptually:

```text
GameState + Question + CastingResult
  -> movement
  -> accessible states
  -> special transitions
  -> GameEvent + new GameState
```

Persistence stores sessions, states, events, and complete raw castings behind a
repository boundary. It does not enter the rule functions.

## Rendering Boundary

The renderer consumes a projection containing the current and previous Leela
positions, accessible positions, special transitions, hexagram and trigram
results, changing lines, and resolved movement. It renders the relevant local
neighbourhood rather than requiring the full 72-state topology.

The Leela field answers where the Persona is and can move. The I Ching view
describes the pattern of change through lines, trigrams, and symbols. These are
two visual coordinate systems for one event; neither owns or computes the other.

The yarrow ceremony is a separate visual projection of `Engine.Casting`. Haskell
remains the source of truth for every numerical transition. TypeScript in
`web/yarrow-casting/` interpolates stalk positions, ceremonial pacing, and SVG
appearance. It must not divide heaps, count remainders, or decide line values.
The isolated page is served at `/yarrow/` and talks to the pure
`/casting/initial` and `/casting/next` endpoints, not to the journey board.

The contemplation flow belongs to completed journey events. Reading canonical
text (`GET /game/contemplation-context/:eventId`) is independent of requesting
AI assistance (`POST /game/contemplation/:eventId`). The latter is always an
explicit participant action. Provider storage is disabled, and request logs
retain operational metadata rather than duplicated prompts.

Future engine modules should model transitions as explicit composable values
before introducing stronger categorical abstractions. The architecture should
earn abstractions from repeated transition logic, not from terminology alone.

## Imperative Shell

- `Domain.Loading` reads JSON seed data at startup.
- `API.Server` exposes the pure engine through Servant endpoints.
- `app/Main.hs` resolves the port, loads data, and starts Warp.
- `app/public/index.html` provides the minimal browser UI.
- `web/yarrow-casting/` is the TypeScript ceremony layer for yarrow casting.
- `app/public/yarrow/` is the isolated SVG ceremony page served by the API.

## Dependency Direction

Domain logic should not import API, persistence, or deployment modules. New
features should keep dependencies pointed inward:

```text
Main/API/Storage/Browser
          |
          v
Journey Engine -> Rules/Casting/Interpretation -> Domain
          |
          v
Renderer Snapshot
```

Imports continue to point inward: domain and rule modules never import journey
persistence, HTTP, or browser rendering. Renderer snapshots are derived at a
boundary and contain no behavior that can change game state.

## Data Direction

The current seed data is intentionally representative rather than complete.
The architecture should grow toward binary-keyed domain tables:

- binary value to King Wen number
- King Wen number to binary value
- binary value to upper and lower trigrams
- binary value to changing hexagrams
- binary value to Tao of Leela transitions
- binary value to commentary from multiple translations

The binary value should remain the primary internal identifier even when public
APIs continue to accept or return King Wen numbers for familiarity.

## Standalone interpretation test

`tao-of-lila-interpretation-test` is an imperative command-line shell over
`Domain.Contemplation.buildPairContemplationContext` and the existing
`Interpretation.OpenAI` adapter. It accepts a primary/resulting King Wen pair,
a question, and an optional Leela state. King Wen inputs are resolved by
inverting the explicit binary-keyed lookup table. Binary differences determine
the changing lines without inventing casting history or journey movement.
The pure context builder requires the existing canonical corpus; unsupported
hexagrams fail before contacting the provider. Dry-run mode only prints the
context. This executable has no runtime dependency on a database or API server.

The same executable's `--web` mode serves the local interface from
`app/public/interpretation-test/` on loopback port 8081. Its separate Servant
shell (`app/interpretation-test/Web.hs`) exposes `GET /api/states`,
`POST /api/preview`, and `POST /api/interpret`. Both POST endpoints accept
`primary`, `resulting`, `question`, and `leelaState`; context construction and
changing-line derivation stay in Haskell. The API key stays in the server
process. These test endpoints are not added to the public journey API.

## Responsive journey workflow

`app/public/journey/` is a separate responsive presentation layer with hash routing,
shared components and an isolated authentication/JSON adapter. `/` opens this
interface; the legacy diagnostic client remains at `/?prototype`. Login and
registration open Persona selection. Creating a Persona selects it before loading
its journey; no game load is attempted without selection. `/journey-session`
provides its durable projection and revision-checked commands. `Domain.Journey`
defines workflow stages; `Persistence.Journey` coordinates the existing casting,
movement and interpretation services under a session row lock.

The responsive workflow records a completed casting event before interpretation,
then applies engine-resolved movement directly when the player activates the die.
Question, interpretation and reflection are optional independent activities.
Questions cannot be edited during or after casting. The existing prototype retains
its original orchestration, with conflicting mutations blocked while a responsive
encounter is active. No casting or movement rule is implemented in JavaScript.

The integrated ceremony imports the existing renderer/choreography through
`web/yarrow-casting/src/journey.ts`. Engine snapshots and visual phases are saved
separately; visual metadata is validated against the server-owned engine snapshot.
Both casting clients use `web/yarrow-casting/src/line.ts` to request intermediate
engine transitions automatically until one complete line is ready. Each click
reveals one line; six generation clicks complete a fresh hexagram. Accepted
intermediate snapshots support retry and reload without recalculating results
in the browser.
See [responsive journey](docs/responsive-journey.md) for recovery semantics,
contract changes, domain gaps and validation status.

## Movement projection

`Engine.Movement.movementFromChangingLines` derives board movement from the
bottom-to-top changing-line positions using their sum modulo seven. The casting
result assembler records this projection in `lilaMoveSquares` while retaining
`changingLines` and `numberChanging` for interpretation. Sampling, heap operations,
line values, binary hexagrams and transformations are unchanged.

`movementRule` versions the recorded projection. Legacy JSON without this field
keeps its saved movement and is labeled `changing-line-count-v1`; new results use
`changing-line-positions-mod7-v1`. No database rewrite or historical replay is
performed. Presentation shows the formula and recorded movement; it does not
calculate an alternative result.

## Persona foundation and impact assessment

Before this evolution, `Domain.Game.User` and PostgreSQL `users` represented the
account, while `game_sessions.user_id UNIQUE` and `journey_workflows.user_id`
implied one account = one game piece. `JourneyState` represented position;
`questions`, `game_events`, and `contemplations` already held session/event-owned
questions, castings, journals and interpretations. `Domain.Journey` and
`Persistence.Journey` own responsive orchestration; `API.Server` is the API
specification. There was no Avatar entity, external schema directory, or ADR
system. README, this document, docs/architecture.md, docs/category-theory.md,
docs/responsive-journey.md, ROADMAP and the Category of Tao book are the relevant
manifests/design material; historical book notes remain historical.

The current schema directly declares per-persona sessions and workflows, with
ownership enforced by foreign keys. Current-schema restarts are idempotent.
Obsolete account-owned schemas fail before destructive changes; preserving them
requires an explicit migration. Incompatible encounter documents are retained
for repair rather than reset. New sessions default to off-board position 0;
existing positions and casting records are never converted automatically.

Auth sessions select a Persona. A sole active Persona is selected on login;
multiple Personas require a choice. No active Personas opens creation. Existing
Personas open cards with Continue Journey and explicit Create New Persona.
Requests capture selection during authentication, and journey commands reject a
mismatched Persona ID. The `/game` and `/journey-session` APIs use that selection.

`Domain.Persona` owns constructed identity, initial and evolving attributes,
evidence-weighted themes, avatar, and a dormant relationship boundary. Persistence
records revision snapshots and gameplay changes in an audit table. Initial context
is immutable; later Player edits and AI evidence remain distinguishable. Theme
confidence is an evidence ratio, not a calibrated probability or diagnosis.
AI suggestions are inspectable data; they never silently replace Player context.

API: authenticated GET/POST `/personas`, GET/PUT `/personas/:id`, POST
`/personas/:id/select`, POST `/personas/:id/journey`, and DELETE `/personas/:id`
(archive only). Updating uses the returned revision; archive preserves all history.
GET `/personas/:id/question-context` supplies constructed Persona context, current
state, history, recent casting history, themes and unresolved questions for a
future question generator. Question proposals and edits retain separate records.

The Leela Field is shared symbolic material inhabited by independent Personas.
Current awareness is Level 0 (Independent). Future levels are Resonance, Encounter,
Influence and Relationship. A future relationship can carry two Persona IDs,
open-ended type, timestamps, evidence/confidence, awareness and interaction
history. Board, thematic, I Ching, trigram, temporal, historical and question
proximity remain separate ideas, with no compatibility score. Relationships,
awareness, influence and cross-player interaction have no gameplay implementation.

Avatar is deliberately separate from Persona. Future visual changes may accumulate
trigram, element, colour, clothing, object, posture and environment motifs from a
journey; no simplistic emotion-to-appearance mapping is implemented. Initial
attributes accept open-ended structured values (for example life_stage,
material_circumstances, health_or_vitality, social_context, responsibilities,
aspirations, tensions and worldview) alongside natural language, never diagnoses. Explicit narrative fields include sex/gender,
age/life stage, cultural background, time period, place and defining characteristic.
`Runtime.Avatar` is an optional image-provider adapter in the imperative shell.
Authenticated `POST /personas/avatar` creates a preview from the draft context;
only an accepted preview is included in the later Persona create/update request.
It cannot change authentication, casting or journey state.

## Read-only state catalogue

`Domain.StateView` models and validates visual identity, typed snake/ladder
reference relationships, and trigram/hexagram information. `GET /state-views`
serves this catalogue independently of game mutation routes. The journey client
uses one native dialog to explore it without advancing or recomputing engine
state. The catalogue and engine share the same board endpoints, checked in tests; see [State Viewer](docs/state-viewer.md) for content provenance, PNG
assets, catalogue packaging and future contextual-interpretation boundaries.

Fresh casting entropy is supplied by `Runtime.Casting` in the IO shell using
`Crypto.Random`. Every live casting start passes that seed to the pure
`Engine.Casting.initialCastingStateWithSeed` constructor. Saved castings resume
without reseeding; the browser only animates their engine state.

The `LeelaBalanced` sampler version chooses four equally likely line values in
the pure Haskell engine, then realizes them through valid stalk arithmetic.
Changing-line positions remain the sole input to movement. `samplingRule` and
`samplingSeed` are durable casting metadata; missing rule fields select legacy
sampling for backward-compatible replay. No browser component samples lines or
adjusts movement probabilities.

## Stored reference corpus

`Domain.Reference` validates the versioned public-domain corpus and provides pure
lookups. `Persistence.Reference` installs documents, 64 binary-keyed hexagrams,
72 tile entries, 18 background chapters and six bilingual Taoist passages in one transaction.
`reference_passages` stores each excerpt with its original Chinese, public-domain
translation, work and chapter/section attribution, keyed by edition and passage ID. Runtime reference
retrieval selects the two hexagrams and current tile's background from PostgreSQL;
no external text retrieval or vector service is used. `Domain.Contemplation` accepts
an explicit lookup function, preserving the functional core. The context and
corpus version used for a generated interpretation are saved alongside it.

The database-free interpretation tool loads the same bundled reference edition.
The old two-hexagram pure helpers remain compatibility fixtures; the production
journey and diagnostic tool use the full explicit corpus.

## Live snake and ladder movement

The engine now follows all ten snakes and ten ladders after a nonzero move lands
on an origin. The movement screen distinguishes landing from final destination;
acknowledgment saves the endpoint. Zero movement remains still. See
[movement behavior](docs/responsive-journey.md#live-snake-and-ladder-movement-2026-10-13).

## Private administration and analytics

`API.Admin` dispatches the configured origin’s /admin routes before the public
Servant application. Its separate `app/admin` assets and cookie authentication
never enter player routes. The dashboard is read-only with respect to game data;
its only writes manage administrator authentication and session expiry.

`Persistence.Analytics` installs additive tables and assembles aggregate reports.
Successful login and journey/prototype participation records are written at the
persistence boundary within action transactions. Casting and acknowledged movement
use separate idempotent event kinds. The pure domain engine is unchanged. Persona
counts use existing records and creation audits, including archived Personas.
No historical login or movement totals are fabricated. See
[administration](docs/administration.md) for definitions, security and deployment.

The private administration shell mounts its assets and API beneath `/admin` on
the configured `ADMIN_ORIGIN` (production: `https://play.leela.day`). All other
paths continue to the public application. No separate domain is required.

## Private I Ching casting

The post-login persona picker also offers a private casting, including for a
participant with no personas. `private-casting.js` holds the ceremony and reading
only in memory and uses the existing TypeScript ceremony renderer with the
stateless Haskell casting endpoints. Leaving the page or reloading discards it.
No question is entered or sent; no persona or journey is loaded for the casting.

`POST /private-casting/interpret` requires authentication but does not use the
selected persona. The pure context builder replays the completed casting from
its seed and rejects incomplete or modified states. The imperative shell selects
hexagram sources from the bundled versioned reference library and invokes the
existing model adapter without writing casting, interpretation, or usage records.
`contemplationLeelaState` is optional; existing journey contexts retain their
state and JSON representation. Private requests use a dedicated I Ching prompt
and send only primary/resulting hexagram texts, changing lines and corpus version
to the provider, with provider storage disabled.

## Restricted preview shell

`API.Preview` is an optional outer WAI middleware enabled only by
`LEELA_PREVIEW=1`. It mounts the complete `/preview` namespace, strips that exact
prefix for the existing API/static application and rejects unprefixed routes.
Preview entry is public at Ian’s request; normal API account authentication
protects player-owned data. There is no additional invitation-code gate.
The main process checks the preview database name before migration. The
preview Docker entry point requires preview mode and its own configuration.
A separate Cloudflare Worker mounts only the two preview routes; see
`docs/restricted-preview.md`. Domain and movement functions are unchanged.

`card-shell.js` contains presentation-only card/gesture behavior. State catalogue
records provide stable IDs, sources and trigram navigation; `deck-assets.json`
provides pre-generated fronts and responsive image sizes. Card flips and detail
navigation never invoke the model or mutate a journey. The reading action strip
uses the existing reflection/movement workflow and its revision guard.

`Persistence.Postgres.contemplateEvent` checks event ownership before taking a
PostgreSQL session advisory lock for that event. Cache lookup and generation run
under that lock across tabs and service instances. The provider never runs in
the domain core, and the saved context/response contract is unchanged. The
durable result-to-interpretation transition consumes the automatic reading
attempt; unfinished reloads require a status check or explicit retry.


## Optional reading consent and diary presentation

The restricted preview adds nullable account email and a separate
`account_preferences` record. `GET/PUT /account-preferences` exposes only the
`readingAIConsent` boolean; it never returns email or credentials. Registration
accepts optional `authEmail`/`authAIConsent` fields without changing legacy login
or account identifiers. Email verification/recovery are not yet implemented.
Consent defaults to false and is checked in the persistence/API shell before a
provider call. A per-account advisory lock serializes consent changes with reading
generation; per-event caching still deduplicates saved interpretations. Source-only
journeys can reflect and acknowledge movement without AI. The pure engine remains
independent of account preferences and provider availability.

`journey/diary.js` provides presentation and reveal gestures over existing personas
and event-keyed journal history. It has no casting/movement effects. Movement
acknowledgment stamps an additive completion time used to distinguish completed
saved readings from unfinished diary entries. See
[restricted preview](docs/restricted-preview.md) for implementation and limitations.

## Illustrated Bookshop and independent contemplation

The Bookshop is the returning-player entry. Its books choose a journey or a
persona’s diary; the first-time narrative remains separate. Browsed tile and
physical card side are presentation state, separate from server-owned position.
The client restores that view after diary or monk consultation without a game
mutation. `experience.js` owns these views, autosave and explicit export/printing.

`Engine.Game.movementAmount` chooses changing-line count only for off-board
entry (0); on-board movement keeps the casting’s stored projection. Entry never
triggers a vortex. Zero stays off-board and does not unlock a tile. A completed
casting can be acknowledged directly from the result, interpretation, reflection
or movement stage. Existing session locks and workflow revisions serialize die
activation and reject duplicate/stale commands. No date-based limit is applied.

`diary_entries` contains independently timestamped, persona-owned questions and
reflections, an optional event association and the position when written. The
projection and edit commands enforce the authenticated selected persona. Only
the newest unassociated entry attaches to a completed casting. Diary content is
excluded from the monk’s context by a server-side field whitelist. Consultation
uses owned profile and casting facts plus explicit conversational input, behind
persisted AI consent; it cannot invoke casting or movement.

## Directed vortex footers and visited tiles

The journey projection adds `history[].landing`, derived by `Engine.Game` from
recorded casting facts. A completed encounter unlocks its recorded starting tile,
engine landing and recorded final destination; pending encounters unlock neither
future landing nor future destination. Current position is always unlocked.
The renderer never calculates movement to discover visited tiles. Explicit vortex
travel adds a separate owned history, described below; historical castings are
never rewritten at migration.

`state-viewer.js` paints the live footer over static artwork glyphs, using the
colour/bounds-only `leela-footer-art.js` metadata. Original artwork bytes remain
unchanged. Only an outgoing transition produces a vortex on a card front; incoming
links stay on its reference reverse. A visited card replaces its lock with the
casting icon. Casting still belongs to the current persona position: clicking
that icon on an earlier visited tile returns there first, without changing the
saved position or creating a casting. Pending castings/results reuse the same slot.

## Explicit vortex exploration and travel

A cast still has an engine-resolved landing and canonical final destination, but
execution now has two explicit commits. `acknowledge` saves the landing. If it is
an outgoing vortex origin, the workflow becomes `vortex`, retaining the casting
and event ID. Its `workflowFrom` matches the actual current origin, so reload is
valid. A subsequent revision-checked `vortex` command resolves `transitionAt`,
records the travel, updates the encounter’s final destination and resets progress.
No second casting is generated. New castings are rejected at vortex origins;
legacy prototype endpoints obey the same rule. In-progress old castings remain
resumable, while completed old journeys retain their resting positions.

`vortex_travels` records persona ownership, optional unique game-event association,
origin, destination and timestamp. It is created additively and cascades with the
owned diary. Pending landings do not unlock the future destination. Completed
travel records preserve both endpoints, including legacy origins with no cast
association. The projection exposes `vortex` and `vortexHistory`; consented monk
context receives the pending canonical destination through a pure whitelist helper.
All writes share the existing persona/session locks and workflow revision guard.
Analytics still counts one casting move, rather than counting the vortex as a die.

Native footer and companion illustrations share `pictograms.js`: yellow yarrow
sticks for casting, the existing Bookshop portrait for the monk, and an SVG diary.
The two independent consultation/diary controls match the persona’s 48px size;
only the footer control depends on whether the current tile has a vortex.

### Preview release resets

`Persistence.Postgres.resetPreviewActivities` is preview maintenance in the persistence shell.
`LEELA_PREVIEW_ACTIVITY_RESET` explicitly opts a release into a single reset.
The executable refuses this option outside preview mode; the operation itself
also requires database `leela_preview`. Under a transaction and advisory lock,
it clears journey content and activity while retaining accounts and credentials.
A `preview_activity_resets` receipt commits with the deletion and makes the
release key idempotent across restarts. It does not alter domain transformations
or introduce a reset command into the public API.

## Iteration 2 diary boundaries

`persona_diaries` stores one enduring `personal_question` and an independent
JSON diary bookmark (selected reflection, scroll position and focused field).
The existing revision-checked workflow, casting and board state remain the game
bookmark. Diary writes never advance those game facts. Persona creation time stays
on the persona, and the optional custom `diaryTitle` uses the existing versioned
persona attribute record independently of `personaName`.

The additive migration copies the earliest nonempty legacy diary question when
no enduring question exists, excluding the universal koan. It preserves every
historical entry. New reflections are created only by `reflection-add`, with an
explicit owned event and/or Leela position; they are never attached to an unrelated
future casting. Legacy diary commands remain available for compatibility.
`personal-question`, `diary-bookmark` and `diary-delete` share the existing ownership,
transaction and revision guards. The journey projection adds `diary` metadata.

`Domain.Koan` and the browser's `bookshop-prompt.js` are the authoritative wording
within their respective runtimes; `scripts/iteration2-contract-test.mjs` verifies
they agree. Card flips, keyboard actions and horizontal browsing remain presentation
only. Native vertical scrolling and reflection forms do not flip cards.

## Contextual knowledge and monk dialogue

The shared catalogue now carries typed `BoardContext` metadata, built from
`data/leela-knowledge.json`. It adds row/chakra/plane, central-axis arithmetic and
classified provenance without becoming an input to movement. The pure
`Domain.StateView.monkPageReferences` resolves page selections into canonical
Leela and bilingual I Ching material, including a nuclear hexagram.

The authenticated monk router reads and saves persona-owned exchanges independently
of journey commands. `GET /monk?before=ID` pages saved dialogue; `POST /monk` uses
account AI consent, rejects stale persona selections and preserves the distinction
between recorded facts and untrusted page/conversation input. The additive
`monk_exchanges` table cascades with diary/persona deletion. Selected answers use
the existing `reflection-add` command. See
[knowledge iteration](docs/leela-knowledge-iteration.md) for sources and limits.

The illustrated journey workflow is the main-origin default. An explicit
`LEELA_MAIN_LAUNCH_RESET` release key can clear persona/journey content in the
promoted database while preserving registrations and credentials. The existing
transactional receipt prevents later restarts from clearing new activity. See
[main launch](docs/main-launch-2026-12-20.md).

The public Play host may use `deployment/main-gateway/` as a TLS-verifying
imperative gateway to the promoted application. It owns no domain state and
never reads a database. The game engine, accounts and reset receipt remain in
the promoted application; the existing public domain and certificate stay put.

## Casting annotations and the complete reading

The responsive client presents an optional casting annotation before Begin. New
clients send `commandText` (including an empty string) on the existing `begin`
command. `Persistence.Journey` trims it and selects the annotation or the diary's
enduring question. An omitted/null `commandText` preserves the legacy draft-based
contract. The enduring diary question is never overwritten by Begin.

Nullable `casting_question_context` JSONB columns on `journey_workflows` and
`game_events` hold the annotation and enduring-question snapshot. These additive
columns require no historical rewrite. History exposes `castingQuestionContext`;
unknown legacy question provenance remains visible conservatively. The immutable
encounter question remains the actual question supplied to interpretation. The
provider also receives the saved enduring context and existing central koan.

The complete reading renders the canonical bilingual Image/Judgment, primary
commentary, actual changing lines in bottom-to-top order and transformation from
one saved response. New responses identify each line explicitly; combined legacy
line commentary remains grouped rather than assigned to a line speculatively.
Opening saved readings does not request interpretation. Loading, retry and Done
are presentation state; Done never sends a journey command. Completed historical
results disable the die, while the active result retains its existing move action.

New Persona timestamps use ISO 8601 UTC. The client recognizes the previous
Haskell `Show UTCTime` representation explicitly; absent legacy dates remain
unknown. No date or casting is reconstructed from the current clock.
