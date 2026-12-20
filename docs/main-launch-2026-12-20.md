# Main release — 20 December 2026

Ian requested promotion to `main`, retirement of the preview, retention of the
preview’s registered users, and removal of all personas and journeys so everyone
starts again at the bookshop. `play.leela.day` remains the game address; the
`leela.day` Play/Read landing page and `read.leela.day` remain independent.

## Account preservation and reset

Promote the existing preview app/database pair rather than export passwords or
merge the unrelated old production registrations. The retained database service
is `e2842b14-ab96-42b0-b102-5b184e7aa5c0` in project
`f5a511df-eea7-407c-97f0-63d39b0e950f`, environment
`6d5b544b-787a-44d8-873d-d552d31b8f2e`. Its internal database name remains
`leela_preview`; this legacy name does not enable the preview interface.
The promoted app is `4692de8c-ae09-4b9e-bc31-2ee59b42a3a2`, already connected
to that database. No database URL or AI credential needs to be copied or changed.

Main mode accepts `LEELA_PREVIEW=0` or an unset flag. Set the obsolete
`LEELA_PREVIEW_ACTIVITY_RESET` to an empty value. The explicit
`LEELA_MAIN_LAUNCH_RESET=main-launch-2026-12-20-fresh-bookshop` calls the existing
transactional, database-name-guarded reset. Its receipt and deletions commit
atomically. The same key on restart preserves new personas and journeys.

The reset leaves users, password hashes, emails, preferences, reference material,
administrators and authentication tokens unchanged. It removes personas, journeys,
castings, diary entries, monk dialogue and associated activity, and clears persona
selection on saved sessions. Existing passwords continue to work. Browser storage
is origin-specific, so a player may need to sign in at the main address.

The former production database is not the source of retained accounts and stays
unchanged. After the promoted app is healthy, the existing Play service becomes
a gateway to it. Do not route players back to the unrelated old production
registrations as an application rollback.
Railway managed backups were unavailable because this workspace is not on Pro;
no managed backup was created.

## Application and routes

The illustrated bookshop/persona workflow is now the default at the main origin,
including returning accounts with no personas. It no longer depends on a
`/preview` URL prefix. The contextual monk is mounted in main mode under the
existing authentication and AI consent checks. The root Dockerfile includes the
knowledge catalogue input and the same approved WebP delivery as the preview.

The retired preview Worker redirects to `https://play.leela.day/`: 308 for
GET/HEAD and 303 for other methods, so clients do not resubmit old API request
bodies to the new address. It serves no game.
Native `/preview` application routes are absent in main mode. Historical preview
files and deployment notes remain for provenance and rollback reference.

## Verification

- All four Cabal suites passed against isolated schemas in disposable
  `leela_preview`. The reset tests compare complete account/preference snapshots,
  verify original-password login and surviving auth tokens, empty persona/journey
  tables including monk exchanges, and one-time receipt semantics.
- All 19 applicable Node checks passed. The retired Worker check verifies exact
  namespace handling and no account-data forwarding. Legacy persona handler unit
  fixtures explicitly select their retained fallback branch; the real browser
  suite verifies the new main default.
- Main-origin browser flows passed bookshop entry, persona creation, casting,
  movement, diary, reload/login, exact koan, responsive layouts and accessibility
  controls. The Tile 32/monk browser flow passed contextual invocation from Leela
  and both I Ching faces, saved dialogue, diary passages and position restoration.
- The preceding implementation passed Railway’s live card, release-identity and
  AI monk-to-diary verifiers. The final release is checked by deployed verifiers
  and original-password login with cleared persona/dialogue state. Account reset
  counts are not inferred from buffered startup output.

Deployment identifiers and live host verification are recorded in the completed
release receipt below. No unverified remote account counts are reported.

## Stable public entry

The existing Play service keeps its custom domain, CNAME and certificate. Its
`deployment/main-gateway/Dockerfile` runs a small Nginx gateway to the promoted
application at its existing Railway HTTPS origin. Upstream certificates and host
names are verified; request bodies and authentication headers are forwarded only
to that fixed application origin. The gateway does not read the old production
database or run game logic. `nginx -t` validates the configuration during image
build and startup. The gateway’s health check reaches the application’s health
endpoint, so an unavailable upstream cannot pass as a healthy game.

This keeps one active account/journey engine and avoids a DNS cutover. The old
production database remains untouched and is no longer the game’s data source.
The internal Railway origin retains its legacy hostname. The retired preview
Worker is published from its existing tracked branch and redirects old preview
links to Play without forwarding account credentials or bodies.

## Completed release receipt

- Application: commit `8ea482fd42c8f1b6211f8d064cdaf44544fc4290`, Railway
  deployment `b377f50e-2d71-444a-a46a-9d9c6e8d7d65`, status SUCCESS.
- Public Play entry: gateway commit `81742cfd4b0f5f9933e4e807ea71ad9b52fd53f2`,
  Railway deployment `08110173-7cab-4309-88fd-3dff3ab048b1`, status SUCCESS.
  The cloud build reported `nginx.conf syntax is ok`; its application-backed
  health check passed. Local container validation was unavailable because the
  local Podman engine was stopped; configuration validation ran in Railway’s
  actual image build and startup.
- Release fingerprint served at `https://play.leela.day/journey/release.json`:
  `104c8e0faad7b6c55d8d755114fa8b2f3dfaef90a73fdb2cb91ed5f5802da017`.
- The one-time reset is applied to the retained preview account database. A
  fictional account created before deployment successfully logged in through
  the normal authentication endpoint with its original password and account ID,
  unchanged AI preference, no persona selection, no personas and no old monk
  dialogue. The same checks passed at the public Play address, proving that it
  uses the retained account base rather than the old production database.
  No test password was placed in a stored Railway verifier configuration.
- Railway verifiers `4245478f-d3b2-46b6-a937-6f16debbafa7` and
  `f5d4ea5b-e7a8-45bd-ad04-0bc576c52345` are VERIFIED. They fetched the live Play
  release with HTTP 200 and turned its card, finding Muladhara, Traditional
  context and Personal reflection. Backend verifiers
  `88d29fec-12b4-4096-8206-cbf9bf9ff3cd` and
  `4939c406-c9f1-46be-8e71-05061ca02e9e` also passed.
- The former `https://leela.day/preview` entry was verified to return 308 to
  `https://play.leela.day/`. The final non-GET redirect was also checked live and
  returned 303. Native `/preview` routes no longer serve a second game. The
  redirect Worker source is commit `565a6a2`; it does not replay old bodies.
- No DNS record or public certificate changed. The old production database was
  neither cleared nor used by the final game. The retained preview registrations
  stayed in place; no password export or cross-database merge was performed.

Operational note: the legacy-named database is now the live account database;
do not treat it as disposable preview data. Preserve the release receipt and reset key. Do not issue a new
reset key during routine deployment. New personas and journeys started after
this launch must survive restarts.

Historical-content limits remain those in the
[knowledge iteration](leela-knowledge-iteration.md): a full Sanskrit edition
collation is still open, and the existing same-day casting behaviour was left
unchanged. Physical iPhone/Safari acceptance remains a hardware check; phone
viewport, gesture and accessibility regressions passed in the browser suites.
