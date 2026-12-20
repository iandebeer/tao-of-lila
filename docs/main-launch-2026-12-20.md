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

The retired preview Worker returns 308 to `https://play.leela.day/`, including old
API paths, without forwarding credentials or request bodies. It serves no game.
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
  AI monk-to-diary verifiers. New main-release verifiers must be attached to the
  final main deployment and the reset receipt must be checked in its startup log.

Deployment identifiers, account-reset counts and live host verification will be
recorded after the cutover completes.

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
