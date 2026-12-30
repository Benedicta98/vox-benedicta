#!/bin/bash
# Slow, polite Harvard Dataverse search for local-election datasets (HTTP 429 -> wait and retry). Results cached as JSON.
# usage: bash p08_dataverse_search.sh <out_dir>
OUT="$1"; UA="GPS-data-builder/2.0 (open-source political simulation; data tool)"
i=0
for q in "American+Local+Government+Elections+Database" "mayoral+elections+municipal+partisanship" "sheriff+elections" "prosecutor+elections" "school+board+elections" "county+legislature+elections"; do
  i=$((i+1)); f="$OUT/search_$i.json"
  [ -s "$f" ] && continue
  for try in 1 2 3 4 5 6; do
    code=$(curl -s -A "$UA" -o "$f.part" -w "%{http_code}" "https://dataverse.harvard.edu/api/search?q=$q&type=dataset&per_page=15")
    if [ "$code" = "200" ]; then mv "$f.part" "$f"; echo "ok $q"; break; fi
    rm -f "$f.part"; echo "HTTP $code $q (try $try)"; sleep $((45*try))
  done
  sleep 20
done
