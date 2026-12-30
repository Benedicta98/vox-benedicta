#!/bin/bash
# ls.sh URL -- list an Apache-style directory index on www2.census.gov (name, date, size)
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
curl -sS -A "$UA" "$1" | grep -o '<a href="[^"?/][^"]*">[^<]*</a>.*' | sed -E 's/<a href="([^"]*)">[^<]*<\/a>/\1 /; s/<[^>]*>/ /g; s/&nbsp;/ /g; s/  +/ /g'
sleep 0.5
