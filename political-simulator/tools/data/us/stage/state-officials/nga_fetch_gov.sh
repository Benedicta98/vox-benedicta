#!/bin/bash
# Usage: nga_fetch_gov.sh RAW_NGA_DIR STAGE_CSV  — fetch individual former-governor pages (last term year >= 1989), cached.
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
cd "$1" || exit 1
python3 -I -c "
import csv,sys
for r in csv.DictReader(open(sys.argv[1],encoding='utf-8')):
    if int(r['last_year'])>=1989: print(r['slug'])
" "$2" | sort -u | while read -r s; do
  f="governor/$s.html"
  if [ ! -s "$f" ]; then code=$(curl -sS -A "$UA" -o "$f" -w '%{http_code}' "https://www.nga.org/governor/$s/"); [ "$code" = 200 ] || { echo "$s $code"; mv "$f" "$f.err$code"; }; sleep 0.55; fi
done
echo done $(ls governor | wc -l)
