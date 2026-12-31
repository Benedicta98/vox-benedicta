#!/bin/bash
# run.sh <us root> : rebuild the staged tables from the cached downloads
set -e; U=$1; S=$U/hist2/scripts/committees; T=$U/tmp/hist2/committees
[ -s $T/pack.json ] || node --experimental-strip-types $S/pack_dump.mts $T/pack.json
python3 -I $S/import_later.py $U; python3 -I $S/extract.py $U $T/pack.json $T/cand.json; python3 $S/build.py $U $T/pack.json $T/cand.json $U/stage/hist2/committees
