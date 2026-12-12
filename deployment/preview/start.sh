#!/bin/sh
set -eu
[ "${LEELA_PREVIEW:-}" = 1 ] || { echo 'Refusing to start preview without LEELA_PREVIEW=1' >&2; exit 1; }
[ -n "${DATABASE_URL:-}" ] || { echo 'An isolated preview database is required' >&2; exit 1; }
exec tao-of-lila-api
