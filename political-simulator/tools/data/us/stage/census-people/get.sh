#!/bin/bash
# get.sh URL DEST  -- cached polite download (skips if DEST exists and non-empty)
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
url="$1"; dest="$2"
if [ -s "$dest" ]; then echo "CACHED $dest"; exit 0; fi
mkdir -p "$(dirname "$dest")"
code=$(curl -sS -L --retry 3 --retry-delay 3 -A "$UA" -o "$dest.part" -w '%{http_code}' "$url")
if [ "$code" = "200" ]; then mv "$dest.part" "$dest"; echo "OK $code $(stat -c %s "$dest") $dest"; else echo "FAIL $code $url"; head -c 300 "$dest.part"; rm -f "$dest.part"; sleep 0.5; exit 1; fi
sleep 0.5
