#!/bin/bash
# local-officials family: full pipeline in order. Everything is cached under raw/local-officials, so a rerun makes no network request.
# usage: bash run_all.sh      (needs Node 22 and Python 3; network steps honour HTTP 429 Retry-After)
set -e
R=/tmp/claude-0/s/897627055868/scratchpad/us; T=$R/tmp/local-officials; S=$R/stage/local-officials; CG=$R/stage/census-governments
export NODE_USE_ENV_PROXY=1
cd "$T"
python3 -I p01_universe.py $R/raw/census-people/popest/2020-2025/cities/totals/sub-est2025.csv $R/raw/local-officials/wikidata/fips_places_pop30k.json $S/_universe_step1.csv
node p02_wikidata.mjs            # Wikidata: city base facts, P6, P194, holders of P1313 offices, parties (about 9 minutes uncached)
python3 -I p05_wd_heads.py $S > /dev/null   # first pass also writes $S/_wd_qids_nolabel.txt, the input of the two label passes
node p02b_labels.mjs; node p02c_labels_any.mjs
python3 -I p05_wd_heads.py $S
node p03_wp_pages.mjs ref1 "List of mayors of the 50 largest cities in the United States" "County executive" "Sheriffs in the United States" "District attorney" "County (United States)" "Local government in the United States" "Consolidated city-county" "Independent city (United States)" "Civil township" "New England town" "Off-year election" "Board of education" "Unorganized Borough, Alaska"
python3 -I p06_wp_lists.py $R/raw/local-officials/wikipedia $S
node p04_wp_city_leads.mjs       # 981 city/town article lead sections
python3 -I p09_wp_infobox.py $S
node p13_wp_mayor_leads.mjs      # 364 mayors' own articles
python3 -I p16_wp_mayor_parse.py $S
python3 -I p11_cities.py $S      # -> cities_50k_mayors.csv
node p07_wd_counties.mjs
python3 -I p14_counties.py $R/raw/local-officials/wikipedia $S      # -> county_executives.csv
node p15_wp_county_leads.mjs
python3 -I p17_wp_county_infobox.py $S $R/stage/census-geo/counties.csv   # -> counties_heads.csv
python3 -I p10_state_rules.py $CG/isd2012 $CG/elective_offices_1992_key_county_offices.csv $CG/isd2012_state_summary.csv $R/raw/local-officials/wikipedia $S $CG/elective_offices_1992.csv   # -> state_local_rules.csv
node p19_wd_sheriff_da.mjs       # coverage probe only
python3 -I p18_manifest.py $S    # MANIFEST.txt + compact_preview.json
