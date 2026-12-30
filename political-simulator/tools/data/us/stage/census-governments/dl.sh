#!/bin/bash
# usage: dl.sh <subdir> <url>...   downloads into raw/census-governments/<subdir>/ if not cached; logs to downloads.tsv
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
R=/tmp/claude-0/s/897627055868/scratchpad/us/raw/census-governments
L=/tmp/claude-0/s/897627055868/scratchpad/us/tmp/census-governments/downloads.tsv
sub="$1"; shift; mkdir -p "$R/$sub"
for u in "$@"; do
  name=$(python3 -I -c 'import sys,urllib.parse as p;print(p.unquote(sys.argv[1].rsplit("/",1)[1]).replace(" ","_"))' "$u")
  f="$R/$sub/$name"
  if [ -s "$f" ]; then echo "cached $sub/$name"; continue; fi
  code=$(curl -sL -A "$UA" --retry 2 --max-time 280 -o "$f.part" -w "%{http_code}" "$u")
  if [ "$code" = "200" ]; then mv "$f.part" "$f"; sz=$(stat -c %s "$f"); printf "%s\t%s\t%s\t%s\n" "$sub/$name" "$sz" "$(date -u +%F)" "$u" >> "$L"; echo "ok $sub/$name $sz"; else rm -f "$f.part"; echo "FAIL $code $u"; fi
  sleep 0.5
done
