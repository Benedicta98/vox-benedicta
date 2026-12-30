#!/bin/bash
# Rebuild every stage/economy file from the cached raw files (no network access).
# usage: run_all.sh   (paths are fixed to the shared scratchpad layout)
set -e
B=/tmp/claude-0/s/897627055868/scratchpad/us
T=$B/tmp/economy; R=$B/raw/economy; S=$B/stage/economy
mkdir -p $S
# 1. extract every BEA archive into its own directory (x_<NAME>), once
for z in $R/bea/*.zip; do d=$R/bea/x_$(basename ${z%.zip}); [ -d $d ] || { mkdir $d && unzip -q -o $z -d $d; }; done
# 2. county gazetteer (cached by the census-geo family) -> own directory
G=$R/ref/x_gaz_counties_2026
[ -d $G ] || { mkdir -p $G && unzip -q -o $B/raw/census-geo/gazetteer/2026_Gaz_counties_national.zip -d $G; }
# 3. parsers (Python is run isolated: -I)
python3 -I $T/parse_bea_state.py  $R/bea $S
python3 -I $T/parse_bea_county.py $R/bea $G/2026_Gaz_counties_national.txt $S
python3 -I $T/parse_acs.py 1y2025 $S $R/acs/1y2025/Geos20251YR.txt $R/acs/1y2025
python3 -I $T/parse_acs.py 5y2024 $S $B/raw/census-people/acs5y2024/Geos20245YR.txt $R/acs/5y2024 $B/raw/census-people/acs5y2024
python3 -I $T/parse_saipe.py $R/saipe/est25all.txt $S
python3 -I $T/build_compact_preview.py $S
wc -l $S/*.csv
