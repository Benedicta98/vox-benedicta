#!/bin/bash
# Rebuild every stage file of the state-officials family from the raw cache (no network when the cache is complete).
# Usage: bash run_all.sh          (downloads are separate: see the "Download" notes in sources/state-officials.md)
set -e
B=/tmp/claude-0/s/897627055868/scratchpad/us; T=$B/tmp/state-officials; R=$B/raw/state-officials; S=$B/stage/state-officials
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
python3 -I $T/nga_former_list.py $R/nga $S/nga_former_governors.csv
python3 -I $T/nga_parse.py $R/nga $S | grep -v '^  '
pdftotext -layout $R/nga/Governors-Roster-2024-12.pdf - | python3 -I $T/nga_roster.py $S | sed -n 1,1p
node $T/wd_positions.mjs > $T/positions.out            # inventory of position items (cached SPARQL)
node $T/wd_offices.mjs                                   # wd_office_statements.csv + coverage matrix
python3 -I $T/governors_snapshots.py $S | sed -n 1,8p        # NGA-only snapshots (governors_by_date.csv)
python3 -I $T/governors_compare.py $S | sed -n 1,1p          # governors_nga_vs_wikidata.csv
node $T/governors_reconcile.mjs | tail -9                # governor_terms_reconciled.csv, governors_snapshots.json
python3 -I $T/governors_current.py $S | sed -n 1,6p          # governors_2026-12-30.csv
python3 -I $T/people_format.py $S                        # us_governors_people_format.json
python3 -I $T/os_districts.py $R/openstates-core $S      # os_chambers.csv, os_districts.csv
python3 -I $T/wp_legislatures.py $R/wikipedia $S | grep -E '^revision|^control'
python3 -I $T/wp_legislatures.py $R/wikipedia $S List_of_US_state_legislatures_pre_election_2026-11-01 _pre | grep -E '^revision|^control'
python3 -I $T/os_people.py $R/openstates $S | sed -n 1,11p   # legislators_current.csv, chamber_composition.csv
python3 -I $T/wp_officers.py $R/wikipedia $S | sed -n 1,5p   # wp_current_officers.csv, wp_state_supreme_courts.csv
python3 -I $T/officers_current.py $S                     # officers_2026-12-30.csv
python3 -I $T/size_estimate.py $S                        # size table + legislators_compact_sample.json
