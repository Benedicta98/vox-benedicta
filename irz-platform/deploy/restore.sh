#!/bin/sh
# ./restore.sh backups/irz-20261222-030000 — puts back a saved state. What is there now is saved first.
set -eu
cd "$(dirname "$0")"
from="${1:?which backup? e.g. ./restore.sh backups/irz-20261222-030000}"; from="${from%.dump}"
[ -f "$from.dump" ] && [ -f "$from.files.tar.gz" ] || { echo "Missing: $from.dump or $from.files.tar.gz" >&2; exit 1; }
dc="docker compose ${IRZ_COMPOSE:--f compose.yaml}"
printf 'Everything now on the server will be replaced by %s. Type "yes" to go on: ' "$from"; read -r answer; [ "$answer" = yes ] || exit 1
name="$(basename "$from")"
$dc up -d --wait db
$dc run --rm backup once
$dc stop app
$dc run --rm --entrypoint sh backup -c "
  set -e
  psql -v ON_ERROR_STOP=1 -qc \"do \\\$\\\$ begin if not exists (select 1 from pg_roles where rolname = 'irz_app') then create role irz_app nologin; end if; end \\\$\\\$\"
  PGOPTIONS='-c client_min_messages=warning' psql -v ON_ERROR_STOP=1 -qc 'drop schema public cascade; create schema public'
  pg_restore --no-owner --exit-on-error -d irz /backups/$name.dump"
$dc run --rm --no-deps --user root --entrypoint sh -v "$PWD/backups:/backups:ro" --cap-add CHOWN --cap-add DAC_OVERRIDE --cap-add FOWNER app -c "find /data -mindepth 1 -delete; tar -xzf /backups/$name.files.tar.gz -C /data; chown -R irz:irz /data"
$dc up -d --wait app
echo "Done. Everybody can go on from the state of $name."
