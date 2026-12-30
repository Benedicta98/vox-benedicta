#!/bin/bash
# usage: get.sh <url> <relative-out-path>   (cache-aware, polite)
RAW=/tmp/claude-0/s/897627055868/scratchpad/us/raw/congress
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
out="$RAW/$2"
mkdir -p "$(dirname "$out")"
if [ -s "$out" ]; then echo "CACHED $2 $(stat -c %s "$out")"; exit 0; fi
code=$(curl -sS -L --max-time 280 -A "$UA" -o "$out.part" -w '%{http_code}' "$1")
if [ "$code" = "200" ]; then mv "$out.part" "$out"; echo "OK $code $2 $(stat -c %s "$out")"; else echo "FAIL $code $2 $(head -c 200 "$out.part" 2>/dev/null | tr '\n' ' ')"; rm -f "$out.part"; fi
sleep 0.6
