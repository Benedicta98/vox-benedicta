#!/bin/sh
# Runs inside the image's build: starts the server once with invented people, walks through what they
# would open first, and keeps Java's archive of the classes it met (/tmp/irz.jsa). Nothing else is kept.
set -eu
initdb -D /tmp/db -U postgres --auth=trust > /dev/null
pg_ctl -D /tmp/db -o "-k /tmp -c listen_addresses=127.0.0.1" -w start > /dev/null
export IRZ_DB_URL=jdbc:postgresql://127.0.0.1:5432/postgres IRZ_DB_USER=postgres IRZ_DATA_DIR=/tmp/data
/app/bin/irz demo > /tmp/demo.txt
JAVA_OPTS="-XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:ArchiveClassesAtExit=/tmp/irz.jsa" /app/bin/irz serve &
server=$!
tries=0
until wget -q -O /dev/null http://127.0.0.1:8080/api/health; do
  tries=$((tries + 1))
  [ "$tries" -lt 120 ] || exit 1
  sleep 1
done
site=http://127.0.0.1:8080
password=$(sed -n 's/^Password[^:]*: //p' /tmp/demo.txt)
for who in tanar anna; do
  cookie=$(wget -S -q -O /dev/null --header "X-IRZ: 1" --header "Content-Type: application/json" --post-data "{\"email\":\"$who@pelda.hu\",\"password\":\"$password\"}" $site/api/login 2>&1 | sed -n 's/.*[Ss]et-[Cc]ookie: \(irz=[^;]*\).*/\1/p')
  test -n "$cookie"
  for page in / /api/session /api/desk /api/world/me /api/world/me/today /api/world/me/journal /api/world/me/messages /api/works/1/advice /api/pulse /api/invites; do
    wget -q -O /dev/null --header "Cookie: $cookie" $site$page || true
  done
done
kill -TERM "$server"
wait "$server" || true
pg_ctl -D /tmp/db -m fast stop > /dev/null
test -s /tmp/irz.jsa
