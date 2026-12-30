#!/bin/bash
# Downloads of the state-officials family (all cached: a file that exists is never fetched again). ~1 request per 0.5 s per host.
B=/tmp/claude-0/s/897627055868/scratchpad/us; R=$B/raw/state-officials; T=$B/tmp/state-officials; S=$B/stage/state-officials
UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
get() { [ -s "$2" ] || { code=$(curl -sS -A "$UA" -o "$2" -w '%{http_code}' "$1"); [ "$code" = 200 ] || { echo "$1 -> $code"; mv "$2" "$2.err$code"; }; sleep 0.55; }; }
mkdir -p $R/openstates $R/openstates-core $R/openstates-people-repo $R/nga/state $R/nga/former $R/nga/governor $R/wikidata $R/wikipedia $S
STATES="al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc pr"
# 1. Open States current legislators (52 CSV) + response headers (Last-Modified = data vintage)
for s in $STATES; do [ -s $R/openstates/$s.csv ] || { curl -sS -A "$UA" -D $R/openstates/$s.hdr -o $R/openstates/$s.csv https://data.openstates.org/people/current/$s.csv; sleep 0.5; }; done
# 2. Open States district metadata (Python source; Indiana = ind.py, Oregon = ore.py) and licence files
for s in $STATES models; do n=$s; [ $s = in ] && n=ind; [ $s = or ] && n=ore; p=data/$n.py; [ $s = models ] && p=models.py; get https://raw.githubusercontent.com/openstates/openstates-core/main/openstates/metadata/$p $R/openstates-core/$n.py; done
get https://raw.githubusercontent.com/openstates/openstates-core/main/LICENSE $R/openstates-core/LICENSE
get https://raw.githubusercontent.com/openstates/people/main/LICENSE $R/openstates-people-repo/LICENSE
get https://raw.githubusercontent.com/openstates/people/main/README.md $R/openstates-people-repo/README.md
# 3. NGA: index, 55 current-governor pages, elections page, roster PDF, 55 former-governor archives, then ~316 individual former-governor pages
get https://www.nga.org/governors/ $R/nga/governors.html
for s in $(grep -o 'href="https://www.nga.org/governors/[a-z-]*/"' $R/nga/governors.html | sed 's/.*governors\/\(.*\)\/"/\1/' | sort -u); do
  case $s in elections|nga-chairs|ngaleadership|office-functions|powers-and-authority|social|spouses) get https://www.nga.org/governors/$s/ $R/nga/$s.html;; *) get https://www.nga.org/governors/$s/ $R/nga/state/$s.html; get https://www.nga.org/former-governors/$s/ $R/nga/former/$s.html;; esac; done
get https://www.nga.org/former-governors/ $R/nga/former-governors.html
get https://www.nga.org/wp-content/uploads/2024/12/Governors-Roster.pdf $R/nga/Governors-Roster-2024-12.pdf
python3 -I $T/nga_former_list.py $R/nga $S/nga_former_governors.csv && bash $T/nga_fetch_gov.sh $R/nga $S/nga_former_governors.csv
# 4. Wikidata (SPARQL, cached as raw/wikidata/<name>.json + .rq) and Wikipedia (wikitext + revision metadata); Wikimedia User-Agent comes from the repo's tools/data/wikidata.mjs
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
node $T/wd.mjs states $T/q_states.rq > /dev/null; node $T/wd_governors.mjs; node $T/wd_positions.mjs > $T/positions.out; node $T/wd_offices.mjs; node $T/governors_reconcile.mjs > /dev/null
node $T/wp.mjs "List of current United States governors" "List of current United States lieutenant governors" "State attorney general" "Secretary of state (U.S. state government)" "List of United States state legislatures" "State supreme court" "Political party strength in U.S. states"
node $T/wp_rev.mjs "List of U.S. state legislatures" 2026-11-02T00:00:00Z List_of_US_state_legislatures_pre_election_2026-11-01
