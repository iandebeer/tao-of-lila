#!/bin/sh
set -eu
[ "${LEELA_PREVIEW:-}" = 1 ] || { echo 'Refusing to start preview without LEELA_PREVIEW=1' >&2; exit 1; }
[ -n "${DATABASE_URL:-}" ] || { echo 'An isolated preview database is required' >&2; exit 1; }
[ "${#PREVIEW_ACCESS_KEY}" -ge 32 ] || { echo 'Preview invitation key must contain at least 32 characters' >&2; exit 1; }
exec tao-of-lila-api
