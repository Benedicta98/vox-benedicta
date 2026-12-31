#!/bin/bash
# api.sh <outdir> <path> : one api.congress.gov request (DEMO_KEY), cached; prints the remaining quota
out=$1; p=$2; f="$out/$(echo "$p"|tr '/?&=' '____').json"; [ -s "$f" ] && { echo "cached $f"; exit 0; }
sep='?'; [[ $p == *\?* ]] && sep='&'
curl -s -D /tmp/h$$ -A 'GPS-data-builder/2.0 (open-source political simulation; data tool)' "https://api.congress.gov/v3/$p${sep}format=json&api_key=DEMO_KEY" -o "$f.tmp"
c=$(grep '^HTTP/2' /tmp/h$$|tail -1|cut -d' ' -f2); r=$(grep -i remaining /tmp/h$$|tr -d '\r'); rm /tmp/h$$
if [ "$c" = 200 ]; then mv "$f.tmp" "$f"; echo "ok $p $r"; else echo "FAIL $c $p $r"; head -c 300 "$f.tmp"; rm "$f.tmp"; exit 1; fi
