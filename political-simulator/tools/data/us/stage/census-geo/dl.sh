#!/bin/bash
# usage: dl.sh <listfile>  ; each line: <subdir> <url>. Skips files already cached. ~2 req/s max.
B=/tmp/claude-0/s/897627055868/scratchpad/us/raw/census-geo
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
while read -r sub url; do
  [ -z "$url" ] && continue
  d="$B/$sub"; mkdir -p "$d"; f="$d/$(basename "$url")"
  if [ -s "$f" ]; then continue; fi
  code=$(curl -sS -A "$UA" --retry 3 --retry-delay 5 --max-time 280 -o "$f.part" -w "%{http_code}" "$url")
  if [ "$code" = 200 ]; then mv "$f.part" "$f"; echo "ok $(stat -c %s "$f") $url"; else rm -f "$f.part"; echo "FAIL $code $url"; fi
  sleep 0.5
done < "$1"
