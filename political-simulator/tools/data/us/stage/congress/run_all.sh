#!/bin/bash
# Rebuild every stage file of the "congress" family from the raw cache (no network except the two optional Wikidata fetchers).
set -e
B=/tmp/claude-0/s/897627055868/scratchpad/us; T=$B/tmp/congress; R=$B/raw/congress; S=$B/stage/congress
mkdir -p $S/json
for f in legislators-current legislators-historical executive committees-current committees-historical committee-membership-current legislators-social-media; do python3 -I $T/yaml2json.py $T/pylib $R/legislators/$f.yaml $S/json/$f.json; done
python3 -I $T/parse_clerk.py $R/clerk/MemberData.xml $R/clerk/unofficial-120-member-elect-data.xml $R/clerk/html/Members.html $S
python3 -I $T/parse_senate.py $R/senate $S
python3 -I $T/parse_legislators.py $S/json $R/voteview/HSall_members.csv $S
python3 -I $T/parse_voteview.py $R/voteview/HSall_members.csv $R/voteview/HSall_parties.csv $S
python3 -I $T/parse_partydiv.py $R/senate/html/about_parties-leadership_party-division.htm $R/voteview/HSall_parties.csv $S
python3 -I $T/parse_wiki120.py $R/wikipedia/120th_United_States_Congress.wikitext.json $S/people.csv $S/senate_roster_119.json $S
python3 -I $T/fetch_wikidata_positions.py $S $R/wikidata      # cached: no network if the files exist
python3 -I $T/fetch_newcomers.py $R/wikipedia/120th_United_States_Congress.wikitext.json $S $R/wikipedia $R/wikidata   # cached
python3 -I $T/build_current_roster.py $S $R/wikidata
python3 -I $T/build_compact.py $S
