# Leela preview

**Retired for the main launch, 20 December 2026.** See
[main launch](main-launch-2026-12-20.md). The following records describe the
historical preview and are not instructions to retain a parallel public game.

**Current entry, 12 December 2026:** Ian requested removal of both upfront gates.
`https://leela.day/preview` opens the app directly, with normal app account sign-in
and registration. Cloudflare Access uses a preview-scoped Everyone/Bypass policy;
the Railway preview shell no longer requires an invitation code. The service and
branch retain their existing names. Earlier gated-deployment notes below are
historical and are superseded by the public-entry section at the end.


Implementation branch: `codex/restricted-leela-preview`.
Base: `cabc44e91bc8946c97ce9ab93149ca892e20210d` on
`codex/separate-category-of-tao`; this was the current authoritative checkout.
No merge to `main` is part of this work. Existing pamphlet edits are excluded.

## Screen and API map

| UI | Existing contract | Persistence / guard |
| --- | --- | --- |
| Persona circle / creation / avatar | GET/POST `/personas`, POST `/personas/avatar`, POST `/personas/:id/select` | Player ownership; accepted avatar saved only with Persona |
| Returning Persona | GET `/game`, GET `/journey-session` | Server session selection; separate preview bearer storage |
| Question | journey commands `question`, `draft`, `begin` | Persona ID and expected revision; immutable after begin |
| One yarrow line | journey command `line` | Saved complete line; no browser sampling or stateless journey casting |
| Tile / Continue casting | GET `/journey-session`; presentation-only `#tile` | No rollback, reseeding or extra mutation |
| Result / saved reading | `result`, `interpretation`, POST `/game/contemplation/:eventId` | Existing event, persisted reading and retry flow; no request on flip or detail navigation |
| Trigram / resulting / line texts | `/state-views`, static `/journey/deck-assets.json` | Binary IDs, bilingual sources; no game writes |
| Die / journal | `reflection`, `journal`, `movement`, `acknowledge` | Existing reading gate; engine final destination; revision rejects repeated acknowledgment |
| Private casting | existing `/casting/*`, `/private-casting/interpret` | Memory only; no Persona/question/journal writes |

The Persona panel returns to the existing question/reflection forms. It never
edits finalized questions. Historical questions and outcomes remain attached to
saved game events, with the existing Persona question audit. There is no new
schema or historical question migration in this branch.

The primary card's strip stays resulting → changing lines → board movement on
all widths. The die opens reflection and the existing acknowledgment flow;
inspection alone cannot commit movement. Zero shows Stay here. Acknowledgment
returns the final engine-resolved tile, including snakes and ladders.

## Art and interaction

All 72 Leela fronts were found in Ian's local
`~/Downloads/Tao_of_Lila_72_Individual_Tiles` archive. Its `tile-catalog.json`
accounts for IDs 1–72. Web PNGs preserve the originals' proportions, with
1000-pixel and 500-pixel maximum dimensions and responsive image selection.
Seed identities and board rules are unchanged. Some approved art labels differ
from the canonical engine names (for example Genesis/Birth and Inertia/Tamas);
images retain the approved lettering, while accessible labels and references
retain the engine identity.

**Resolved, 12 December 2026:** Ian supplied `Dao-of-Leela-Web-Assets.zip`
with the approved Image-and-Judgment deck and responsive WebPs for all 72 Leela,
64 hexagram and eight trigram fronts. `scripts/import-web-assets.py` maps King Wen
numbers through the engine catalogue to binary keys and maps stable trigram IDs.
The complete manifest now passes the strict 64+8 check. Original reference metadata
is preserved under `docs/web-assets-source/`; PNG paths there are archival.

Double-click toggles; left swipe reveals text, right restores art. Trackpad
wheel gestures lock their initial axis and latch through momentum. Vertical
scrolling stays inside the reverse, with top/bottom scroll buttons. The flip
button supports keyboard activation. Reduced-motion settings are respected.
Casting displays an aggregate counted group from saved engine totals, not
invented round bundles; six line positions remain quiet until cast.

## Isolated deployment

**Restricted preview deployed, 11 December 2026.** The new isolated Railway project is
`leela-restricted-preview` (`f5a511df-eea7-407c-97f0-63d39b0e950f`), environment
`preview` (`6d5b544b-787a-44d8-873d-d552d31b8f2e`). Its new database is named
`leela_preview`; web service `4692de8c-ae09-4b9e-bc31-2ee59b42a3a2` is pinned
to application commit `da37a6cd0461b77cf11e8329e427f28a1986a7cb` (healthy).
The origin is gated at
`https://preview-web-preview-e7b45785.up.railway.app/preview`.
Origin health is confirmed: the gate returns 401 for anonymous preview UI/API
requests, and unprefixed `/game` returns 404. Cloudflare Access application
`fcf7202e-2a11-4acb-b016-4518ee457314` protects `leela.day/preview` and its
descendants with policy `f3dd7f3e-d1f5-48f4-839c-12d496f8a734`, containing only
the four user-approved email addresses, including Ian’s corrected address.
One-time PIN provider `ea7c26bc-1c26-4323-b4d7-35e873b72fc4` is enabled;
the live entry page now offers Email → Send login code. Anonymous preview API requests redirect
to Access; landing, reading and production game health remain available.
Cloudflare Worker `leela-restricted-preview` was published from preview branch
commit `e3abfe8`; build `b8111d91` uploaded the router and deployed its triggers.
Initial Worker version `4f7c8088` reached Ready at 100% routed traffic;
the documentation-only branch build also succeeded as version `a2ca9431`.
The refreshed Domains screen confirms exactly `leela.day/preview` and
`leela.day/preview/*`. Both workers.dev and version preview URL switches are off.
GitHub App installation is limited to `iandebeer/tao-of-lila`; automatic builds
now select `codex/restricted-leela-preview`. The build also explicitly checks out
that branch before invoking Wrangler with the preview configuration.

`https://leela.day/preview` now routes to the isolated game behind Cloudflare
Access and the origin invitation gate. Railway production remains `web` + Postgres in
`brilliant-flexibility`, with `web` connected to `main`. No production game service, database, DNS or environment variable has been
changed. Only the preview Access application and the two preview Worker routes were added.
Anonymous GETs to preview UI, assets and API, plus an API POST, return 302 to
Access. Direct origin preview access returns 401 and unprefixed `/game` returns
404. Landing, reading and production game health returned 200 after deployment.

1. Create a separate Railway project/environment and a **fresh**, empty Postgres
   service. Set its database name to `leela_preview`; do not clone production.
2. Create a separate web service from this branch, using
   `deployment/preview/Dockerfile`. Its entry point refuses to start without
   `LEELA_PREVIEW=1`, `DATABASE_URL` and a random `PREVIEW_ACCESS_KEY` of at least
   32 characters. Use an independently generated invitation code and separate
   AI secrets. No production account/data/secrets are copied.
3. The Haskell process verifies `current_database() = 'leela_preview'` **before
   migrations or writes**. Every `/preview` UI/asset/API request requires an
   eight-hour signed, HttpOnly, Secure, SameSite=Strict invitation cookie.
   Unprefixed APIs return 404; `/health` exposes only gate health.
4. Give the isolated service its own Railway HTTPS origin. Set that origin as
   `PREVIEW_ORIGIN` in the preview Worker's configuration. Never use
   `play.leela.day` as this origin.
5. With authorized Cloudflare access, create Access applications covering
   `leela.day/preview` and `leela.day/preview/*`, allowing only Ian's approved
   tester email list. Enable the email one-time-code identity provider if needed.
   No public/bypass policy. Keep the origin invitation gate enabled too.
6. Deploy `deployment/preview/worker.mjs` with its accompanying `wrangler.toml`.
   Only the exact path and descendants are routed; workers.dev and version
   preview URLs are disabled. The landing and reading Pages projects are not
   replaced. All preview responses disable caching and indexing.
7. Test the deployed HTTPS entry, sign-in, assets, API denial, direct-origin gate,
   refresh, deep links and persona isolation before sending invitations.

Ian signs into Cloudflare Access using an approved email, enters the separately
provided preview invitation code, and creates/signs into a **preview** game
account. The game still uses its existing user-ID/password contract.

Cloudflare dashboard access is now available and Zero Trust Free was activated
by Ian. The four-email policy and restricted router are active.
Approved hexagram/trigram deck files remain outstanding. Ian approved copying
the local development OpenAI key into the isolated preview service; it is set server-side and included in the healthy preview deployment.
Ian explicitly authorized remote use of the preview-only invitation code.
Signed-in acceptance passed on the isolated deployment, including a live saved
AI reading, reflection and acknowledged movement. No production credential or
data was involved. Desktop Safari acceptance also passed as described below;
physical trackpad and iPhone testing remain pending.

## Verification and click-through

Run `cabal test`, the existing Node journey/persona/cache/reading checks, and
`node scripts/card-interactions-test.mjs`. The stricter asset check,
`node scripts/card-interactions-test.mjs --require-complete`, deliberately fails
until all 64 + 8 fronts are supplied.

Local validation used a separate PostgreSQL 16 cluster bound to loopback on
port 55439. Persona/admin persistence tests used separate disposable databases.
Persona and journey HTTP tests ran through the real gated `/preview` API.
The journey test now verifies the reading gate; its optional
`TAO_JOURNEY_TEST_DB` fixture is restricted to a loopback database explicitly
named `leela_preview`. It inserts a clearly labeled test reading only there,
then exercises journal persistence, movement and duplicate acknowledgment.
It does **not** validate live AI quality or claim a provider call occurred.
`LEELA_PREVIEW_TEST_COOKIE` supplies an invitation cookie for gated HTTP tests.

Browser acceptance so far: invitation entry; signup; `?` Persona creation;
real tile; card text; Persona recovery after refresh; tile 70 casting, View tile,
refresh and Continue casting without rerolling; all six live lines; a real saved
AI reading on the reverse. No production data was used. The pending-reading
reload fix and concurrent provider de-duplication are also covered by tests. Automated tests cover
59 Wind left / Water right, both touch directions, vertical lock, trackpad
momentum, sorted bilingual changing lines, six-line resumption and saved
reading reuse. These automated checks do not substitute for physical iPhone,
Mac Safari, or two-finger hardware tests.

Click-through: enter the restricted preview → signup → `?` → create Persona
(optionally Generate, Accept, save) → Begin casting → pose/edit question →
cast one line → View tile → refresh → Continue casting → finish six → open
primary reading → inspect each trigram and return → inspect resulting and
changing lines → die → saved reflection → acknowledge → final destination.
Flip twice and reload to check the persisted reading is reused.

### Signed-in deployment acceptance — 11 December 2026

The actual isolated HTTPS origin passed invitation entry, Secure/HttpOnly cookie
and `/preview` redirect checks, authenticated journey HTML, card JavaScript,
deck manifest and state API loading, with no-store/noindex headers. Disposable
preview accounts passed Persona creation, selection, login/resume, editing,
archive/history and cross-account ownership denial.

The remote journey check passed question recovery, stale revision denial,
prototype casting lock, six saved engine lines, immutable raw history and
reading-gated movement. A real development-key reading was saved; a repeated
request returned the identical saved response. Reflection and journal survived
reload, movement used the engine's final destination, acknowledgment persisted,
and duplicate acknowledgment returned 409. No remote reading fixture or database
seed was used.

Ian completed Cloudflare email authentication in Safari. At the final
`leela.day/preview` URL, invitation entry redirected to the game splash. A
disposable preview account logged in; Safari rendered a newly created fictional
Persona, its approved Leela artwork and the reference reverse. View tile →
reload preserved the selected Persona and line 1 as `7 · Stable Yang`;
Continue casting resumed at line 2. This verifies desktop Safari entry and
resumption, not physical trackpad gesture behavior or an iPhone viewport.

## Rollback

Remove only the two preview Worker routes; this restores the existing Pages
fallback at that path. Disable the preview Access application only after
removing the routes. Revert/redeploy the isolated preview service to a prior
preview commit when needed; rotate its invitation code to revoke cookies.
Delete only the isolated preview project/database when no longer needed.
No production rollback or production database action is necessary.

## Consolidated kit implementation — 12 December 2026

The original handover and supplied splash reference are preserved intact in
`docs/codex-kit/`. The approved splash PNG is served separately from equal-sized
Info and decorative yin-yang corner controls. Account entry uses the existing
auth API; registration adds optional backward-compatible `authEmail` and
`authAIConsent` fields. Email is stored privately and never returned in account
or persona projections. **Email verification and recovery are not implemented**;
the registration form says so. Existing accounts without email continue to work.
The existing ten-character password floor is retained: there is no game-account
MFA, so the requested eight-character floor has not been enabled. Bcrypt input
is capped at 72 UTF-8 bytes; login/register attempts are throttled per user ID.

`GET/PUT /account-preferences` stores `readingAIConsent` independently of persona
and diary content. Omitted consent defaults to false, including existing accounts.
The disclosure identifies OpenAI and the bounded question/cast/persona/source
context; registration never generates a reading. Avatar generation is separately
explicit and discloses its profile inputs. Journey and private-reading endpoints
check persisted consent. Revocation is serialized against in-flight generation;
subsequent calls cannot reach the provider, while previously saved readings remain
readable. With AI off, source texts, reflection, journal and movement remain
available through the existing revision guard. Casting and movement rules are
unchanged.

The persona picker is a shelf of matte leather diaries. Selecting a persona opens
its closed cover; Enter/Space, double-click or left swipe opens it. Right swipe or
Close diary restores the cover. The first paper page uses the existing persona
fields and avatar confirmation flow; the inside cover saves the persona description
with its revision. Dated pages and links use event IDs. Historical questions and
reflections remain read-only; only the active draft/reflection uses existing
journey commands. The bookmark selects the latest completed saved AI reading,
ignoring newer unfinished encounters, and opens without a model call. Completed
movement now stamps `game_events.acknowledged_at`; old completed history remains
compatible without rewriting questions or castings.

The stalk arrangement itself is a keyboard-operable cast control. The latest line
and bottom-up figure stay visible; six committed lines remain on screen until the
next activation opens the saved primary result. A reveal delay absorbs double taps;
revision checks still reject stale/repeated transitions. View tile and reload do
not reroll. The arrangement shows aggregate counted/remaining stalks from the engine,
not invented subdivisions. Layout uses available phone height and permits scrolling
for zoom/larger type. All reveal surfaces share left-to-open/right-to-close behavior.

### Outstanding acceptance

The first kit lacked the master deck; this blocker is resolved by the later
`Dao-of-Leela-Web-Assets.zip` import described below. Private Library retrieval
is no longer needed for these assets. Physical iPhone/Safari chrome and Mac
natural-scroll trackpad checks still require hardware; browser viewport and
synthetic gestures are separate checks. Signed-in remote acceptance remains
pending the existing tester login.

Prior preview rollback target: Railway deployment
`b135b889-fdfd-4784-bcc2-79183c6244fa`, application commit
`da37a6cd0461b77cf11e8329e427f28a1986a7cb`. Redeploy that build only on
service `4692de8c-ae09-4b9e-bc31-2ee59b42a3a2`, environment
`6d5b544b-787a-44d8-873d-d552d31b8f2e`, project
`f5a511df-eea7-407c-97f0-63d39b0e950f`. Additive account/acknowledgment columns
can remain on rollback; the old application ignores them. Do not change Access,
allowlists, Worker routes, production services or database to roll back this UI.

### Local verification for the kit

All four `cabal test` suites passed with the persona/admin database suites enabled
against fresh isolated schemas on a disposable loopback PostgreSQL cluster.
All 15 Node checks passed: splash, auth UI, persona UI/fields, diary, cards,
journey, interpretation flow, private casting, reflection content, state viewer,
local field, preview router, yarrow line recovery and browser cache versioning.
`kit-api-test.py` passed default-off consent, email privacy/backward compatibility,
byte-bounded passwords, throttling, model denial on both reading paths, six
resumable lines and source-only reflection/movement with duplicate protection.
The existing persona HTTP and AI-enabled journey HTTP tests passed; the latter
used a labeled local reading fixture and did not contact a provider.

Browser acceptance used a fictional local account with AI unchecked: registration,
first-page persona creation without an avatar, James’ closed cover, keyboard
opening, saved inside-cover edit, reload, View tile and Continue casting after two
lines, and all six committed lines. At 375×667, the completed figure bottom was
431px and latest caption bottom 466px, both visible together with the stalks.
Source text on the reverse was labeled AI off. Physical-device testing and live
provider/portrait generation were not performed in this implementation run.

The source-only private-casting regression test also verifies that completing the
cast advances to source-reference controls without requesting interpretation.
Diary regression acceptance separates `#diary/draft` from event-keyed historical
pages: a new unfinished question never appears beneath an older entry’s date,
and the historical question remains non-editable while that newer draft exists.
The 375×667 browser flow also completed source-only reflection and acknowledgment,
arriving at the server-derived destination without a provider call. Info opened
and closed without changing the encounter and returned focus to its control.

Remote anonymous browser navigation confirmed the exact preview URL still opens
Cloudflare Access. Direct-origin `/preview` returned 401 and `/game` returned 404;
production game `/health` returned 200. Command-line requests to the Cloudflare
Pages domains returned 403, including the unchanged landing/reading domains, so
those are not reported as successful public-page acceptance. Signed-in remote
acceptance requires the existing tester login; no gate or allowlist was changed.

## Responsive approved artwork — 12 December 2026

`Dao-of-Leela-Web-Assets.zip` supplies 290 unchanged WebPs: two widths for each
of 72 Leela cards, 64 hexagrams, eight trigrams and the splash. Total artwork is
18,405,492 bytes. `scripts/import-web-assets.py ARCHIVE.zip` validates every
variant’s actual WebP dimensions and byte count, deck completeness, King Wen ↔
binary identity, bottom-first line bits, stable trigram keys and plaque bounds
before writing any assets. Reference metadata and the pack note are preserved
under `docs/web-assets-source/`; the ZIP and full-resolution masters are not copied
into the public tree. Original Leela/splash PNGs remain in Git/reference storage;
the preview Docker build excludes those retained PNGs from its final public tree.
Production build configuration is unchanged.

`journey/art-assets.js` creates responsive, dimensioned images with content-hashed
URLs, `srcset` and `sizes`. Only the active card/splash loads eagerly; thumbnails
use the small variant and lazy loading. No deck preload or PNG fallback is added.
The restricted preview deliberately retains its existing `Cache-Control: no-store`
policy rather than weakening gate behavior to implement the asset note’s cache
suggestion. Engine state, API identifiers and board rules are unchanged.

Hexagram fronts use their native 2:3 proportions. Trigram controls overlay the
supplied plaque bounds instead of duplicating the printed plaques below the image.
The original title, Chinese/pinyin names, central figure and borders are uncropped.
Changing-line cues remain HTML from the saved casting, and all controls keep
accessible labels. Trigram buttons carry the exact primary/resulting pair and line
context, including when opened outside a saved reading. Detail Back returns to that
same hexagram; approved trigram artwork exposes animal/direction/phase/family in its
accessible description as well as in the reference reverse.

Validation: `node scripts/card-interactions-test.mjs --require-complete` passes
all 64 binary keys and eight trigrams, all variant file bytes/content hashes, the
72 Leela images and 59’s Wind-left/Water-right ordering. Browser checks opened
both trigram plaques independently and returned to 59 at 375px; the complete
artwork and independent controls were also inspected at 320px. `cabal test` passes
all four suites; database acceptance was skipped for this artwork-only run (it
passed with the preceding implementation). Physical hardware tests remain pending.

Cold image delivery was checked on a local `no-store` server with image transfer
limited to 1.5 Mbit/s. At 375px and device pixel ratio 2, the signed-out splash
requested only `splash-960.webp` (136,672 artwork bytes); the initial hexagram-59
view requested only `59-dispersion-640.webp` (89,634 artwork bytes). There were no
hidden card, full PNG or whole-deck requests. Opening Wind fetched its 95,036-byte
trigram image on demand. These figures exclude HTML, JS, JSON and UI SVG bytes;
this controlled local check is not claimed as physical-device or live-network
performance acceptance.

Rollback for this asset update is the previously healthy preview application
commit `05e3ba634506ddf90f1181d60794c247b629cf00`, Railway deployment
`6a5755c7-65c3-405a-8037-de60f2deff2e`, on the same isolated preview service and
environment. No database rollback is needed for the artwork update.

## Direct public preview entry — 12 December 2026

Ian explicitly requested removing Cloudflare login and the separate invitation
code so anyone given `https://leela.day/preview` can open it. The normal game
account sign-in/create-account form remains. Existing player/persona ownership,
password hashing/throttling, AI consent, journey revision guards and isolated
`leela_preview` database are unchanged.

`API.Preview.previewRouter` now mounts anonymous UI, artwork and public catalogue
requests under `/preview`, forwarding account-owned APIs to their existing
application authentication. `/preview` redirects to `/preview/journey/`; old
`/preview/access` links redirect there too. Startup no longer reads or requires
`PREVIEW_ACCESS_KEY`, while `LEELA_PREVIEW=1` and the preview database-name check
remain mandatory. All unprefixed game routes still return 404. `no-store` and
`noindex, nofollow, noarchive` headers remain.

Cloudflare application `fcf7202e-2a11-4acb-b016-4518ee457314` covers only
`leela.day/preview`. Its new policy `Leela preview public entry`
(`8b6b224f-7f15-4232-8bca-fdad5c23f348`) uses Bypass with Include Everyone.
Bypass evaluates before the retained invited-testers Allow policy, so no Cloudflare
identity check runs for the preview. The former policy is preserved for recovery;
other applications, DNS, Worker routes and production services are unchanged.
The existing Worker forwards the public preview without an additional gate.
The unused Railway invitation variable may remain for rollback compatibility;
it is not consulted by the new application.

Validation: real Servant/WAI tests verify anonymous UI/catalogue/asset access and
401 responses for unauthenticated player APIs. Local HTTP checks run without a
preview cookie or invitation key and verify entry, the 59 artwork, old invitation
links, normal registration and account-owned persona access. Unprefixed `/game`
remains 404. The previous gated revision is `a5f5842f57baf7883b250fa99b0e962a9ad13974`;
restoring that revision would also restore the origin code requirement. Requiring
Cloudflare login again would additionally require detaching the preview-only
Bypass policy; no production rollback is involved.

## Fresh preview journeys — 16 December 2026

The authorized release reset uses `LEELA_PREVIEW_ACTIVITY_RESET=street-scene-fresh-start-2026-12-16`.
It runs only with `LEELA_PREVIEW=1`, verifies database `leela_preview`, and records
a transactionally committed release receipt in `preview_activity_resets`. It
clears all persona and journey content and usage activity. It retains existing
registrations, credentials, preferences, admin access, reference texts and auth
tokens, with their persona selection removed. A restart with this key preserves
all journeys begun after the reset. No production database is involved.

Signing into an existing preview account with no remaining diaries now opens
`01-village`, the street scene at the start of the Bookshop prologue, just as for
a newly registered account. This also applies to a retained session on refresh.
The returning shelf now presents the game book and all diaries as equally sized
portrait covers without the game book’s former wooden image background.
