#!/bin/bash
# Rebuild every stage file of the executive-courts-ec family from the raw cache (no network access).
set -e
B=/tmp/claude-0/s/897627055868/scratchpad/us
T=$B/tmp/executive-courts-ec; R=$B/raw/executive-courts-ec; S=$B/stage/executive-courts-ec
APP=$B/raw/census-people/apportionment/apportionment.csv   # shared cache of the census-people family (optional cross-check)
mkdir -p $S/_work
cd /tmp
for y in 1789 $(seq 1792 4 2024); do python3 -I $T/tables.py $R/archives/ec/$y.html $S/_work/ec_$y.json >/dev/null; done
python3 -I $T/parse_executive.py $R/congress-legislators/executive.yaml $S
python3 -I $T/parse_ec.py $S/_work $S | head -1
python3 -I $T/build_ec_derived.py $S $APP
python3 -I $T/parse_cabinet.py $R $S | head -2
python3 -I $T/parse_scotus.py $R $S
python3 -I $T/omb_dump.py $R/omb/hist_fy2027_unzipped $S/omb_csv >/dev/null
python3 -I $T/parse_omb.py $S
python3 -I $T/parse_aux.py $R $S
pdftotext -layout $R/omb/hist_intro_fy2027.pdf $S/_work/hist_intro_fy2027.txt
python3 -I $T/build_rules.py $R $S $APP
python3 -I $T/compact_extract.py $S | head -1
