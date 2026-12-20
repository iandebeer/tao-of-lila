# The Tao of Leela

The Player does not enter the Leela board directly. The Player creates and guides
one or more Personas. It is the Persona that enters the symbolic field of Leela,
moves through states, encounters the I Ching, asks questions, accumulates history
and undergoes transformation.

**Player → many Personas → independent Journeys.** A Persona is a constructed
identity, not an avatar, account profile, or journey. Its avatar is a visual
representation; its journey records position, castings, questions and reflections.
Initial characteristics are Player-authored narrative context; emergent themes
retain evidence and uncertainty without overwriting that origin.

Tao of Leela does not build a psychological model of its Player. A Persona may be
an elderly scholar, a fictional character, or someone in circumstances unlike the
Player's own. These descriptions never assert facts about the Player. Player,
Observer, Persona and Interpretation remain distinct; personal parallels belong
to the Player to recognise. **AI proposes; the Player disposes.** Questions may be
accepted, edited or replaced; edits are creative interventions, not psychological
signals about the Player. AI interpretation is assistance, not authority.

The board is the **Leela Field**, currently inhabited by independent Personas.
The affinity with Hermann Hesse's *The Glass Bead Game* is a design intention:
depth can grow through recognising relationships among Leela, I Ching, changing
lines, trigrams, Taoist ideas, Personas, questions, symbols, history and reflection,
rather than competition or optimisation. This introduces no new gameplay rule.


The Tao of Leela is an interactive contemplative system combining the traditional
Leela game with the cosmology and divination framework of the I Ching. The
project aims to produce a historically respectful yet original digital
instrument rather than simply a board game.

The core model is:

```text
State -> Change -> Meaning
```

Domain logic is kept independent of UI, persistence, and deployment concerns.
The deeper transformation model is described in `docs/category-theory.md`, where
Leela states, I Ching changes, Taoist cosmology, and player reflection are
treated as composable categories, functors, and contextual transformations.

## Stack

- Haskell
- Cabal
- Servant
- Aeson
- Warp
- PostgreSQL

## Project Layout

```text
app/
  Main.hs              # HTTP executable entry point
  public/index.html    # Opens /journey/; legacy controls at /?prototype
  public/yarrow/       # Isolated yarrow ceremony page
src/
  API/                 # Servant API
  Domain/              # Domain types, loading, and lookup tables
  Engine/              # Pure casting, reading, and game movement
  Interpretation/      # Interpretation composition
  Persistence/         # PostgreSQL users, sessions, castings, and history
web/
  yarrow-casting/      # TypeScript ceremony layer (SVG stalks, pacing)
data/
  leela.json           # Seed Leela state data
  hexagrams.json       # Seed I Ching hexagram data
  lines.json           # Moving-line lesson data
docs/
  board-layout.md      # Leela ring, I Ching grid, and moving-line layout
test/
```

## Run Locally

For a fully containerized server and phone access via Tailscale or Wi-Fi, see
[mobile testing instructions](docs/mobile-testing.md). Start that isolated
app-and-database stack with `./scripts/mobile.sh start`.

The convenience scripts prepare the local `libpq` path, start the Podman VM when
needed, start and check PostgreSQL, build the application, and launch the web
server in the background:

```bash
./scripts/start-prototype.sh
```

Open `http://localhost:8080/`. Runtime logs and the API process ID are kept in
the ignored `.runtime/` directory.

Stop the API and PostgreSQL cleanly with:

```bash
./scripts/stop-prototype.sh
```

The PostgreSQL volume is preserved by the stop script, so registered users and
journey history remain available the next time the prototype starts.

For manual startup, use `docker compose up -d postgres` followed by
`cabal run tao-of-lila-api`.

The default database connection is
`postgresql://tao:tao@localhost:5432/tao_of_lila`. Override it with
`DATABASE_URL`. Database tables are created idempotently at application startup.
On macOS, building `postgresql-simple` requires the `libpq` formula and its
`pg_config` executable on `PATH`.

The service listens on `PORT` when set, otherwise `8080`.

Open `http://localhost:8080/` to enter the journey interface at `/journey/`.
After registration or login, create or select a Persona before entering its
journey. Creating a Persona selects it and opens its journey immediately.
The Personas button remains available to create or switch Personas.
The legacy diagnostic client is available at `/?prototype` for unfinished
prototype castings. Existing prototype sign-ins also work in the journey UI.

Yarrow casting generates one complete line per click, displaying each line
before the next is requested. Six clicks complete a new hexagram; intermediate
stalk operations run automatically using the Haskell engine.

All 72 tiles have traditional names and original project commentary. All 64
hexagrams expose Chinese and James Legge (1882) Judgments, Images and six line
texts. A versioned public-domain reference library is installed into PostgreSQL
at startup; each AI request selects its tile, primary/resulting hexagrams and a
bounded Bhagavad Gita background excerpt. No reference website is contacted
at runtime. See [reference corpus](docs/reference-corpus.md).
The **Contemplate this casting** action is deliberately separate and requires
`OPENAI_API_KEY`; `OPENAI_MODEL` defaults to `gpt-6.1-terra`. The Responses API is
called with provider storage disabled, and never calculates casting mechanics.
A provider model/access failure is reported as a reading service configuration
issue, separately from a temporary outage or rate limit. Retrying interpretation
uses the existing casting; it does not require another casting. Diagnostic logs
record only a controlled category and HTTP status, never raw provider errors.

Model usage, latency, success, and cost estimates are recorded in
`llm_requests`. Cost estimates default to zero until deployment-specific rates
are configured, avoiding volatile pricing in domain code. The authenticated
`GET /game/contemplation-costs` endpoint returns the participant's monthly
aggregate.

Open `http://localhost:8080/yarrow/` for the isolated yarrow ceremony. Haskell
computes each casting step; the browser only performs it visually. Rebuild that
client after TypeScript changes with `./scripts/build-yarrow.sh`.

## Test

```bash
cabal test
node scripts/journey-test.mjs
node scripts/persona-ui-test.mjs
node scripts/private-casting-test.mjs
node scripts/yarrow-line-test.mjs
```

The line-generation check uses the frontend build dependency installed by
`./scripts/build-yarrow.sh`.

## Test interpretation in a browser

From the repository root, start the standalone local server:

```zsh
source ~/.zshrc
cabal run tao-of-lila-interpretation-test -- --web
```

Open **http://127.0.0.1:8081/**. Enter primary and resulting King Wen numbers,
a question, and a Leela state. **Preview casting** shows the hexagrams, derived
changing lines, and structured context without an AI call. **Interpret with
OpenAI** uses the same context and provider as the command-line test and shows
the interpretation, token usage, and latency. The page supports both desktop
and mobile layouts and displays validation/provider errors alongside the form.

The server binds only to `127.0.0.1`, uses `OPENAI_API_KEY` on the server, and
requires no database, login, or casting ceremony. Without a key, preview still
works and live interpretation reports the missing configuration. Stop the
server with Ctrl+C. Source-text coverage includes all 64 hexagrams and 384 lines.
The OpenAI client allows up to 120 seconds for a response and reports response
timeouts separately from connection failures. Restart the test server after
changing or rebuilding the client.

## Test interpretation directly

Supply the **primary** and **resulting** King Wen numbers, in that order,
without running a casting ceremony or starting the API/database:

```bash
cabal run tao-of-lila-interpretation-test -- 11 36 "How can I retain my innocence while moving forward?"
```

Live mode requires `OPENAI_API_KEY` in the environment and uses `OPENAI_MODEL`
(default `gpt-6.1-terra`). It makes one model request using the same structured
context, prompt, response schema, and provider adapter as journey contemplation.
It prints the interpretation and token usage. It does not create a game event,
move a player, or write database records. Normal API token charges apply; this
standalone test does not record costs in the journey's usage ledger.

To inspect the input without an API key or a model request:

```bash
cabal run tao-of-lila-interpretation-test -- --dry-run 11 36 "How can I meet this transition?"
```

The command derives changing lines by comparing the canonical binary values
looked up from the King Wen table, bottom line first. `11 36` changes line 2
(old Yang, value 9); `36 11` changes line 2 (old Yin, value 6). An identical
pair has no changing lines. The optional final argument selects a Leela state
ID from `data/leela.json`; the default is state 1. Run from the repository root.

The bundled source corpus supports every pair of King Wen numbers 1–64.
Chinese text is paired with the attributed public-domain Legge translation.
The standalone test loads the same edition from disk; the deployed journey
selects the needed passages from PostgreSQL. Existing saved interpretations
are retained; new encounters use the complete corpus.


`cabal test` covers number lookup, pair-derived context, and Responses API
parsing (including reasoning items, refusals, and incomplete responses) without
network access. Live output quality is assessed separately with the command above.

## API

- `GET /health` returns service health.
- `POST /private-casting/interpret` authenticates the signed-in participant, validates
  a completed engine state by replaying its seed, and returns an I Ching-only AI
  interpretation without storing the casting or reading. No persona or question
  is accepted or needed.
- `GET /casting/initial` returns the pure yarrow engine's initial state.
- `POST /casting/next` advances a supplied `CastingState` without persistence.
- `POST /casting/line` completes one line (or finishes a partial line) in a supplied state. Completed casts are unchanged.
- The journey `POST /journey-session` command `line` completes and saves one line atomically using the existing revision guard. It clears obsolete visual snapshots; the browser reconstructs the reveal from the saved engine state without additional save requests.
- `GET /states` returns loaded Leela states.
- `GET /hexagrams` returns loaded hexagrams.
- `POST /reading` generates a full reading.
- `POST /interpret` returns only the interpretation for a reading request.
The authenticated prototype API uses `Authorization: Bearer <token>`:

- `POST /auth/register` creates a Player account; create/select a Persona next.
- `POST /auth/login` creates a bearer session.
- `GET/POST /personas` lists or creates Personas; `GET/PUT /personas/<id>`
  reads or edits one, preserving its initial context.
- `POST /personas/<id>/select` selects the Persona for this bearer session;
  `POST /personas/<id>/journey` selects and resumes its journey.
- `DELETE /personas/<id>` archives without deleting history.
- `GET /personas/<id>/question-context` returns Persona-specific generation context;
  `GET /personas/<id>/history` exposes audit records.
- `GET /game` returns the current square, six reachable squares, question,
  casting, and recent journey events.
- `POST`, `PUT`, and `DELETE /game/question[/<id>]` manage the current
  encounter's question.
- `POST /game/casting/new` begins a casting for the selected Persona.
- `POST /game/casting/next` advances the yarrow engine and persists movement
  when casting completes.
- `PUT /game/journal/<event-id>` creates or updates an event journal entry.

Passwords are stored as bcrypt hashes. Raw yarrow casting state and completed
casting results are retained as PostgreSQL JSONB, while movement is recorded as
append-only game events.

Example reading request:

```json
{
  "question": "What state is asking to be seen?",
  "leelaStateId": 2,
  "hexagramNumber": 24,
  "movingLines": [1, 5]
}
```

Only `question` is required. When state, hexagram, or moving lines are omitted,
the pure engine derives them deterministically from the inquiry.

## Hexagram Indexing

The internal hexagram identifier is the six-bit binary value from `0` to `63`.
Broken Yin lines are `0`, solid Yang lines are `1`, and the bottom line is bit
`0`. `Domain.HexagramIndex` maps this binary value to the King Wen number with
an O(1) lookup table.

## More Docs

- [Introduction and promotional pamphlet](docs/introduction-pamphlet.md): an invitation to the bookshop ([illustrated PDF](docs/Dao-of-Leela-The-Bookshop-Pamphlet.pdf)).
- [User manual](docs/user-manual.md): Persona creation, a first encounter, recovery and troubleshooting.
- [Developer manual](docs/developer-manual.md): concepts mapped to Haskell, tables, routes and workflow transitions.

- `ARCHITECTURE.md` describes the functional-core architecture and boundaries.
- `ROADMAP.md` tracks planned product and domain-model work.
- `AGENTS.md` gives guidance for AI agents working in this repository.
- `docs/board-layout.md` documents the initial board visualization contract.
- `docs/category-theory.md` defines the conceptual model of transformations.
- `docs/yarrow-casting.md` defines the numerical yarrow casting state engine.

## Responsive journey

Open `/journey/` on the API server for the guided Question → Casting → Result →
Interpretation → Reflection → Movement cycle. Casting and movement remain in
the existing Haskell engines. The new workflow persists the active screen,
question, casting/animation snapshot and journal; acknowledgment updates progress.

Open `/journey/?demo&scenario=ordinary#splash` for the complete deterministic
preview without an account or AI calls. Nine scenarios cover changing-line counts,
special-transition fixtures, long text, interruption and completion. Live ladder,
snake and terminal rules remain unavailable in the current domain model.

Every journey screen has a top-left Info button with a brief explanation and a
next step. The same guidance dialog is available on the standalone ceremony,
reference views, administration, and reading pages. Close it with Close, Escape,
or a backdrop click to return to the current screen. The interpretation lab also
serves the shared help assets under `/shared/`.

Public static files use `Cache-Control: no-cache`. Docker builds and
`./scripts/build-yarrow.sh` also stamp script, stylesheet, imported-module and
static JSON URLs with a content-derived release version, bypassing copies saved
under the old one-year cache policy. After editing public files without rebuilding
the ceremony, run `node scripts/version-web-assets.mjs`. API requests bypass the
browser HTTP cache. Pages restored from Safari's back/forward cache reload when
idle and free of unsaved edits or open forms. A tab still holding an older HTML
document may need one normal reload to discover the versioned URLs.

See [architecture, persistence and acceptance notes](docs/responsive-journey.md).
Build the integrated animation with `./scripts/build-yarrow.sh`; run
`cabal test`, `node scripts/journey-test.mjs` and `node scripts/web-cache-test.mjs`.

### Movement from changing-line positions

New castings derive movement with `sum(changingLines) mod 7`, where line 1 is
at the bottom and line 6 at the top. `numberChanging` retains the actual count;
`lilaMoveSquares` stores the separate movement. Stillness can include changing
lines and a transformed hexagram: lines 2 and 5 change, but movement is zero.
Try `/journey/?demo&scenario=still-changing#splash`.

New results identify `movementRule: "changing-line-positions-mod7-v1"`. Existing
saved casts retain their count-based movement and decode as the earlier rule.
Hexagram calculations are unchanged. New live castings now use the balanced
Leela sampler described below; historical castings keep their original sampler.

`cabal test tao-of-lila-test` checks movement examples, exact probability counts,
and saved-casting compatibility. `cabal test movement-statistics` checks 100,000
full balanced Leela castings, including changing-pattern and primary-hexagram
frequencies. Historical traditional-sampler measurements are retained in
[the statistical findings](docs/responsive-journey.md#statistical-acceptance-findings).

## Expanded state views

Select the current tile, a reachable destination in the local gameplay view, or a casting's
primary/resulting hexagram to open the responsive State Viewer. It shows stable
identities, curated descriptions and reusable trigram associations separately
from contextual AI interpretation. PNG artwork is optional. `GET /state-views`
provides the versioned catalogue; movement is resolved by the Haskell engine.

All 72 tile identities use the same board edition. Snake and ladder links open
read-only tile details; landing on an origin follows the transition in the engine.
See [State Viewer architecture, content and artwork](docs/state-viewer.md).

After editing canonical viewer metadata or seed identities, run
`node scripts/build-state-catalog.mjs`. Verify with `cabal test`,
`node scripts/build-state-catalog.mjs --check`, and
`node scripts/state-viewer-test.mjs`.

Gameplay shows only the present state and the engine-supplied forward possibilities,
with fewer destinations near the end. Larger screens show the same states.
Run `node scripts/local-field-test.mjs` to verify this constraint.

### Casting randomness

New live castings draw a fresh seed from server-side cryptographic randomness,
including the journey, prototype, and `GET /casting/initial` entry points.
The pure engine then advances deterministically from that saved state, so
resuming a ceremony preserves its result. `initialCastingState` is a fixed
fixture for tests; live callers use `Runtime.Casting.freshCastingState`.
Repeated hexagrams remain possible and are not rejected or rerolled.
Browser demo scenarios intentionally replay fixed fixtures.

New live castings use `samplingRule: "LeelaBalanced"` with a saved `samplingSeed`.
Each line value 6, 7, 8, or 9 has probability 1/4: changing and stable lines are
equally likely, as are Yin and Yang. This is a Leela variant, not the traditional
yarrow probability distribution. The engine draws each line deterministically
from its fresh casting seed, then chooses legal three-round stalk splits that
realize it. SHA-256 draws are separated by line and round; bounded split selection
uses rejection sampling. The browser animates only the engine's facts.

All 64 changing-line patterns are equally likely. Summing their positions modulo
7 gives 10 patterns for zero and 9 for each other move: **0 = 15.625%; each of
1–6 = 14.0625%**, before board-edge limits or topology. Movement itself is unchanged.
Repeated hexagrams remain valid outcomes.

Old JSON without a sampling rule decodes as `LegacyHeapSplit`; unfinished casts
continue their original sequence. The new rule and original sampling seed survive
every transition and JSON round trip. Existing results, history, and demo fixtures
are not rewritten. `initialCastingState` remains the legacy fixture, while
`initialCastingStateWithSeed` constructs the new balanced variant.

### Automatic AI interpretation

Completing the sixth line records the casting and automatically opens and requests
its AI interpretation. Cached readings are reused. A failed request leaves the
casting intact and offers an explicit retry; it does not silently repeat paid
requests. Personal reflection follows a successful AI reading, and the journey
API rejects the reflection transition until that event has a saved interpretation.

`OPENAI_MAX_OUTPUT_TOKENS` sets the live server response budget (positive integer;
default 16000, previously 1200). This budget includes reasoning as well as visible
output. Incomplete responses distinguish output exhaustion, content filtering,
and other interruptions; partial JSON is never stored as a finished reading.
See the [OpenAI reasoning guide](https://developers.openai.com/api/docs/guides/reasoning).

Live casting interpretation can use recorded casting facts outside the curated
11/36 source corpus. Unavailable quotation/translation fields remain empty and
the model is instructed to identify the limitation and avoid invented citations.
The direct source-text pair endpoint retains its curated-corpus restriction.

Verify frontend orchestration with `node scripts/interpretation-flow-test.mjs`.

## Persona selection and development data

User accounts authenticate players; Personas hold constructed identity; each
Persona owns its own resumable Journey (game session, casting, board position,
questions, interpretations and journal). After login, the persona selection page
offers **Do a private casting** alongside
**Create New Persona**, including when there are no active personas. A private
casting asks you to hold your question in mind, generates six yarrow lines, and
automatically interprets the primary and resulting hexagrams and changing lines.
It creates no persona, question, game event, journal entry, or saved interpretation.
The reading stays in memory until you leave the page or reload. The existing
`OPENAI_API_KEY` configuration supplies the interpretation.

One active persona is selected automatically and offers Continue Journey; multiple
personas require an explicit selection. My Personas remains available in the game.
Persona creation is always a separate, explicit action.

Creation and editing provide name, sex/gender, age and/or life stage, optional
cultural/ethnic background, time period, place/cultural setting, defining
characteristic and an optional description. Structured attributes and description
are included in AI context; none are taken from the authenticated account.

Optional **Generate Avatar** calls authenticated `POST /personas/avatar` with a
`PersonaDraft`. The server uses `OPENAI_API_KEY` and `OPENAI_IMAGE_MODEL` (default
`gpt-image-2.5-flare`) through the [Images API](https://developers.openai.com/api/reference/resources/images/methods/generate).
A preview is returned without saving a persona. Regenerate replaces the preview;
Accept includes the image when the persona is saved. Unaccepted images are not
saved. Missing configuration or provider failure never blocks persona creation.
Provider failures distinguish timeouts, account/model access and request rejection;
logs contain only the status and controlled failure category, never the portrait
prompt or raw provider error. Retrying does not require signing out. Keep the
unsaved persona form open while resolving a failure.
Images are stored as PNG data URLs in the avatar record for this development
stage. No upload or external image URL is required. Provider calls occur only
when Generate Avatar or Regenerate is pressed; each may incur an API charge.

Development records are disposable. Startup detects the obsolete account-owned
workflow schema (`journey_workflows.user_id`) and drops/recreates the game,
persona and authentication-session tables transactionally. Account credentials
remain, but users must sign in and create personas again. Subsequent startup on
the current schema retains records. There is no legacy-persona backfill or
production data migration; introduce versioned migrations before real users.

Validation: `cabal test`, `node scripts/persona-fields-test.mjs`, and
`node scripts/persona-ui-test.mjs`. Set `TAO_PERSONA_TEST_DB` to a disposable
PostgreSQL connection string to run the database acceptance suite (it creates
and removes an isolated schema); `python3 scripts/persona-api-test.py BASE_URL`
checks a disposable running API.

## Live snake and ladder movement

The engine now follows all ten snakes and ten ladders after a nonzero move lands
on an origin. The movement screen distinguishes landing from final destination;
acknowledgment saves the endpoint. Zero movement remains still. See
[movement behavior](docs/responsive-journey.md#live-snake-and-ladder-movement-2026-10-13).

Continue Journey now reads the latest session token across restored browser modules.
An authenticated Persona's incompatible saved board automatically restarts at tile
1, retaining the account, Persona and completed history. See
[recovery behavior](docs/responsive-journey.md#continue-journey-recovery).

## Public domains and reading site

The game uses `play.leela.day`; the manual and introductory pamphlet are published
at `read.leela.day` as an independent Cloudflare Pages site. Build it with
`npm ci --prefix web/reading-site && npm run build --prefix web/reading-site`.
See [domain setup and publication instructions](docs/custom-domains.md).

The root domain `leela.day` has a standalone Play/Read menu in
`web/landing-site/`, using the same artwork as the game splash. Build with
`npm run build --prefix web/landing-site`; publish `web/landing-site/dist`
separately from the reading site. See [domain deployment](docs/custom-domains.md#root-domain-menu).
User-facing names consistently use **Leela**. Existing package, database and
serialized API identifiers retain their legacy spelling for compatibility.

GitHub Actions builds both static sites on pull requests and deploys them on
pushes to `main`, alongside Railway's native app autodeploy. Configure the two
Cloudflare repository secrets and Pages projects once as described in
[automatic deployment setup](docs/custom-domains.md#automatic-deployment-on-push).

AI contemplation interprets the finalized question, the encounter's Leela state,
and the primary/changing/resulting hexagrams through the selected Persona's
current attributes, description and circumstances. Initial attributes provide
historical context; cleared or superseded attributes are not restored. Inferred
themes remain tentative. Live interpretation requires the owned Persona context;
saved interpretations retain the context captured when they were generated.

## Private administration

An optional read-only dashboard at `https://play.leela.day/admin` shares the existing database
and application, with separate administrator authentication and no public links.
It reports players, Personas (including archived totals and per-player counts),
tracked logins, gameplay participation, casts and acknowledged moves. See
[administrator setup, metric definitions and verification](docs/administration.md).
Set `ADMIN_ORIGIN` and a private one-time `ADMIN_SETUP_TOKEN` in Railway; no default
password is included. Infrastructure and first-time password setup are separate
from deploying the code.

## Railway startup

The API executable must be linked with GHC's `-threaded` option, as configured
in `tao-of-lila.cabal`. Warp's timer manager requires the threaded runtime;
without it, the image can build successfully but crash at startup with
`the TimerManager requires linking against the threaded runtime`.
Rebuild and redeploy the image after changing this option. The app reads `PORT`
from its environment, defaulting to `8080`; the public domain's target port must
match that listening port.

The public homepage is `/`, which serves `app/public/index.html` explicitly.
`/index.html` also works, and `/health` returns the API health response.

The reflection corpus also includes six bilingual Tao Te Ching and Zhuangzi
passages, with James Legge’s public-domain translations and chapter attribution.
Startup installs these alongside the existing references; readings use PostgreSQL
without further source searches. UI readings suppress repeated paragraphs and
questions within an encounter, while preserving saved responses. See
[reference corpus](docs/reference-corpus.md) for edition and update details.

## Restricted card preview

The card UI, deployment isolation, API mapping, asset coverage and acceptance
status for the unmerged preview branch are documented in
[restricted preview](docs/restricted-preview.md). Its separate server mode mounts
only `/preview`, gates the UI and API, and checks the isolated database before
startup writes. Use `deployment/preview/Dockerfile` for that service; this does
not reconfigure the production deployment.

Saved journey readings serialize concurrent requests for the same event before
checking the cache, so a retry during generation reuses the recorded response.
Reloading an unfinished interpretation does not automatically call the model;
Check saved reading and Retry interpretation remain explicit controls.


The restricted preview’s consolidated Dao of Leela handover is preserved under
[`docs/codex-kit/`](docs/codex-kit/START-HERE-Codex.md). Its account consent API,
diary interface, validation commands, missing deck assets, email limitations and
preview-only rollback are documented in
[restricted preview](docs/restricted-preview.md#consolidated-kit-implementation--12-december-2026).
New consent/source-only HTTP acceptance can be run against a disposable loopback
API with `python3 scripts/kit-api-test.py http://127.0.0.1:8080`.


Approved responsive artwork can be imported reproducibly with
`python3 scripts/import-web-assets.py /path/to/Dao-of-Leela-Web-Assets.zip`.
Run `node scripts/card-interactions-test.mjs --require-complete` afterward to check
all 72+64+8 fronts, binary identity, responsive variants and content hashes.
The supplied pack’s metadata is retained in `docs/web-assets-source/`.


The main game uses `https://play.leela.day/`. The former preview is retired.
The 20 December release retains the preview registrations and resets personas and
journeys once, so returning players begin at the bookshop. See
[main launch](docs/main-launch-2026-12-20.md) for the account-preservation and
cutover procedure. Earlier preview notes are historical.

A borderless information “i” and the persona pictogram align above the tile’s
left and right corners, matching the monk and diary pictograms below. Illustrated cards lead the flow: Leela → casting → primary hexagram → die →
Leela. Swipe left for the reverse and right for artwork; use Left/Right Arrow,
Enter, or double-click on desktop. Reverse content scrolls vertically. The
information icon explains these gestures; visible left/right arrows are omitted.
The small home icon returns from an explored tile to the actual position. A tile stays unlocked
after landing on it, including a snake/ladder origin. Its lock becomes a vortex
control on an outgoing origin or yellow-stalk casting elsewhere. On an older
visited tile, the pictogram first returns to the current position. Unvisited
tiles cannot start a casting. The same icon resumes pending castings or opens
the saved hexagram. Monk and diary icons
open independent spaces and restore the card and side on return. During casting,
the tile pictogram stays disabled until all six lines are saved; returning then
preserves the completed casting.

### Bookshop and independent diaries

The shelf uses equally sized portrait covers for the Dao of Leela and every
persona diary, including the new-diary control. Covers sit directly on the shelf
without a background scene.

Returning players enter the familiar Bookshop after login. The monk greets them
once, and the illustrated game book and named, ribbon-marked diaries provide
navigation. New players retain the original discovery narrative and three
perspectives. The canonical koan is exactly:

“I am,” before I become what I was.

New personas start off-board, represented internally by position `0`. Their
first casting enters tile 1–6 according to its number of changing lines; zero
leaves them off-board. On-board movement amounts and vortex endpoints remain
unchanged. Cast as often as desired. Die activation commits the landing under
the existing transaction/revision guard, without a compulsory question, reading or reflection. If that tile has a
vortex, the persona stays there to explore; only tapping its vortex travels to
the canonical destination. Fresh castings are blocked until then. Existing
personas and saved castings are not rewritten.

The preview-only authenticated `POST /preview/monk` accepts `scene` (up to
12,000 characters) and `question` (up to 600), using persisted AI consent.
The server adds the owned persona profile, current position, pending casting and
recent casting facts. The browser includes up to eight prior exchanges and the
creation form context when relevant. Diary questions and reflections are excluded.
Provider storage is disabled; dialogue is temporary. AI processing details live
in the consultation’s disclosure, away from the card.

Timestamped diary entries are independent of casting. `diary-new` and `diary-save`
commands on authenticated `POST /journey-session` use the current persona and
revision. Saves require `commandVisual: {"entryId": ..., "reflection": false}`
(or `true`) and `commandText`. `diaryEntries` is returned in the journey projection.
The newest unassociated entry is linked to the next completed casting. Earlier
entries remain independent. Existing event-backed notes/reflections remain editable
through `entry-note`/`entry-reflection`; original cast snapshots stay fixed.

Writes autosave after a short pause and flush before navigation. Pending edits
are retained in tab storage for reload recovery. The diary offers native file
sharing when supported, plain-text download otherwise, and browser printing
(including Save as PDF). Export occurs only on explicit action.

Startup applies an additive diary table and widens the position constraint/default
to admit off-board journeys. Existing rows and historical results stay intact.
Obsolete account-owned schemas now fail for explicit preservation work rather
than being erased. Corrupt encounter documents likewise remain untouched.
See [implementation and acceptance](docs/consolidated-implementation.md).

### Removing a diary

On **Your diaries**, **Remove diary** asks for confirmation before sending
`DELETE /personas/{personaId}/diary`. The authenticated owner can permanently
delete the persona, its journey, entries, readings and audit snapshots in one
transaction. The response is the deleted ID. Account and usage totals remain.
The existing `DELETE /personas/{personaId}` still archives the persona.

Unlocked card fronts show vortexes only at the 20 outgoing snake/ladder origins in
the existing Leela board map. Tiles 1–9 have no outgoing vortex. Incoming links
(such as 63 → 2 and 55 → 3) remain available on the reverse as reference text.
The original WebP files are unchanged; native footer paint and accessible controls
replace their static locks and bidirectional printed marks.

### Explore before vortex travel

The tile footer has one state-dependent control: a lock before visiting, a vortex
on an unlocked outgoing origin, or yellow yarrow sticks on a normal unlocked tile.
The die first lands on the origin; the authenticated `vortex` journey command is
an explicit second movement. Reload, diary and monk visits preserve this waiting
position. Revisions and a unique casting association prevent duplicate travel.
The server derives the destination; the browser never supplies a movement result.
Existing completed journeys retain their saved positions and histories. Old
resting origins can follow their vortex, and old unfinished castings remain saved.

The additive `vortex_travels` table records owned departures and arrivals with
an optional casting link and timestamp. `vortexHistory` and the pending `vortex`
are returned in `/journey-session`; these visits preserve permanent unlocks.
The monk’s consented context includes the pending destination, excluding diary
prose. Prototype casting endpoints cannot bypass the pending-vortex restriction.

The monk portrait sits on the left beneath the illustration and the diary
pictogram on the right. Both share the persona control’s 48px square size. The
existing monk artwork is reused; yellow sticks and the diary are native SVG.

For deterministic local acceptance run `node scripts/vortex-travel-test.mjs` with
`LEELA_VORTEX_TEST_DB` set to a disposable loopback `leela_preview` database and
`LEELA_TEST_URL` set to its local preview API. The test refuses remote fixtures.

### Preview activity reset

For an explicitly authorized preview refresh, set `LEELA_PREVIEW_ACTIVITY_RESET`
to a unique release key on the isolated preview service. It requires
`LEELA_PREVIEW=1` and database `leela_preview`. On startup, one transaction clears
personas, diaries, journeys, castings and recorded activity while keeping
registrations, password hashes, email, account preferences and authenticated
sessions. Selected personas are cleared. An internal receipt prevents the same
release key from clearing new journeys on subsequent restarts. Production
refuses to start with this reset option.

Preview accounts without diaries enter the street scene after login or refresh,
then continue through the first-visit Bookshop introduction. Accounts with new
diaries continue to use the returning Bookshop.

Iteration 2 preview changes, the UX discrepancy register, validation and remaining
review limitations are recorded in [the implementation report](docs/iteration-2-implementation.md).

### Leela knowledge and contextual dialogue

The 72 approved cards now carry subtle SVG chakra/plane emblems and an enriched,
scrollable reverse. Source provenance distinguishes the Johari framework,
historical scholarship, contemporary editorial synthesis and saved AI reflection.
The preview monk uses the currently viewed tile or casting and saves conversations
per persona; chosen passages can be kept in the existing diary without moving.
See [implementation, sources and validation](docs/leela-knowledge-iteration.md).
