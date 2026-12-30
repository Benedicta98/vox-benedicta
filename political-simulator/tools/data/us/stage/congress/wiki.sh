#!/bin/bash
# usage: wiki.sh "<Title>" <outname>   -> raw/congress/wikipedia/<outname>.wikitext.json  (Wikimedia UA, slow retries on 429)
RAW=/tmp/claude-0/s/897627055868/scratchpad/us/raw/congress/wikipedia
WUA='GPS-data-builder/2.0 (https://github.com/Benedicta98/vox-benedicta; open-source political simulation data tool)'
out="$RAW/$2.wikitext.json"; [ -s "$out" ] && { echo "CACHED $out"; exit 0; }
for i in 1 2 3 4; do
  code=$(curl -sS --max-time 120 -A "$WUA" -G 'https://en.wikipedia.org/w/api.php' --data-urlencode 'action=query' --data-urlencode 'prop=revisions' --data-urlencode 'rvprop=content|timestamp|ids' --data-urlencode 'rvslots=main' --data-urlencode 'format=json' --data-urlencode 'formatversion=2' --data-urlencode 'redirects=1' --data-urlencode 'maxlag=5' --data-urlencode "titles=$1" -o "$out.part" -D "$out.hdr" -w '%{http_code}')
  if [ "$code" = "200" ] && head -c 1 "$out.part" | grep -q '{'; then mv "$out.part" "$out"; rm -f "$out.hdr"; echo "OK $out $(stat -c %s "$out")"; sleep 3; exit 0; fi
  ra=$(grep -i '^retry-after' "$out.hdr" | tr -dc 0-9); echo "HTTP $code retry-after=${ra:-?} (try $i)"; rm -f "$out.part"
  sleep $(( ${ra:-30} > 60 ? 60 : ${ra:-30} ))
done
rm -f "$out.hdr"; echo "GAVE UP $1"; exit 1
