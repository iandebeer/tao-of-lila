#!/bin/sh
set -eu
gateway_port="${PORT:-8080}"
case "$gateway_port" in ''|*[!0-9]*) echo 'PORT must be numeric' >&2; exit 1;; esac
[ "$gateway_port" -gt 0 ] && [ "$gateway_port" -le 65535 ] || { echo 'PORT is out of range' >&2; exit 1; }
sed "s/__LEELA_PORT__/$gateway_port/g" /opt/leela-gateway/server.conf.template > /etc/nginx/conf.d/default.conf
nginx -t
[ "${LEELA_GATEWAY_VALIDATE_ONLY:-}" != 1 ] || exit 0
exec nginx -g 'daemon off;'
