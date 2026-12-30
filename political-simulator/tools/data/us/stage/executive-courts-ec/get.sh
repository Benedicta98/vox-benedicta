#!/bin/bash
# usage: get.sh <url> <relative-out-path under raw/executive-courts-ec>
# polite cached download; never re-downloads an existing non-empty file
B=/tmp/claude-0/s/897627055868/scratchpad/us
RAW=$B/raw/executive-courts-ec
url="$1"; out="$RAW/$2"
mkdir -p "$(dirname "$out")"
if [ -s "$out" ]; then echo "CACHED $2 $(stat -c%s "$out")"; exit 0; fi
case "$url" in
  *wikipedia.org*|*wikidata.org*) UA='GPS-data-builder/2.0 (https://github.com/Benedicta98/vox-benedicta; open-source political simulation data tool)';;
  *) UA='GPS-data-builder/2.0 (open-source political simulation; data tool)';;
esac
code=$(curl -sS -L --max-time 240 -A "$UA" -o "$out.part" -w '%{http_code}' "$url")
if [ "$code" = "200" ]; then mv "$out.part" "$out"; echo "OK $code $2 $(stat -c%s "$out")"; else echo "FAIL $code $url"; mkdir -p $RAW/_fail; mv "$out.part" "$RAW/_fail/$(echo "$2" | tr '/' '_').$code" 2>/dev/null; fi
echo "$(date -u +%FT%TZ) $code $url -> $2" >> $B/tmp/executive-courts-ec/download.log
sleep 0.6
