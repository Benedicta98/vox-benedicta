#!/bin/bash
# usage: fetch.sh <url> <dest-file>   (cache-aware, polite)
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
url="$1"; dest="$2"
if [ -s "$dest" ]; then echo "cached $dest ($(stat -c %s "$dest") B)"; exit 0; fi
mkdir -p "$(dirname "$dest")"
code=$(curl -sS -L -A "$UA" --retry 3 --retry-delay 5 --max-time 280 -o "$dest.part" -w '%{http_code}' "$url")
if [ "$code" = "200" ]; then mv "$dest.part" "$dest"; echo "ok $code $dest ($(stat -c %s "$dest") B)"; else echo "FAIL $code $url"; head -c 300 "$dest.part" 2>/dev/null; rm -f "$dest.part"; exit 1; fi
sleep 0.6
