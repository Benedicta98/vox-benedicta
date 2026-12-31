#!/bin/sh
# sh run.sh <U> : rebuilds the staged tables from the downloaded files (network steps are cached and skipped when the files exist)
set -e; U=$1; S=$U/hist2/scripts/officers; T=$U/tmp/hist2/officers; W=$U/raw/hist2/wikipedia; L=$U/raw/hist/legislatures/wikipedia; Q=$U/raw/hist2/wikidata/officers; cd $T
python3 -I $S/titles.py $L titles.txt office_titles.json
node $S/wiki_batch.mjs $W/officers titles.txt 20
node $S/wd_statements.mjs $Q $W/officers/_index.jsonl office_titles.json $U/raw/state-officials/wikidata/positions_by_jurisdiction.json
python3 -I $S/strength.py $S $L $W/officers strength.json > strength.txt
python3 -I $S/list_terms.py $S $W/officers office_titles.json terms.json v > terms.txt
python3 -I $S/people_titles.py terms.json strength.json $Q people_titles.txt
node $S/wiki_batch.mjs $W/officers-people people_titles.txt 20
node $S/wd_people.mjs $Q $W/officers-people/_index.jsonl
node $S/wiki_dated.mjs $W/officers-dated
python3 -I $S/asof.py $S $W/officers-dated asof.json
node --experimental-strip-types $S/pack_dump.mts
python3 -I $S/evidence.py $S terms.json strength.json $W/officers $W/officers-people $Q ev.json
python3 -I $S/build.py $S ev.json pack.json $W/officers $W/officers-people $U/stage/hist2/officers asof.json > build.txt
python3 -I $S/sources.py $U $U/stage/hist2/officers
