#!/bin/bash
# Whole pipeline, two cores. usage: run_all.sh <U: scratch root> <A: app dir (read only)>
set -e; U=$1; A=$2; H=$U/hist/scripts/cd-lines; W=$U/tmp/hist/cd-lines; R=$U/raw/hist; O=$U/stage/hist/cd-lines; export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1; mkdir -p $W $O
two(){ "$@" 0/2 & "$@" 1/2 & wait; }
bash $H/dl.sh $R $H/downloads.txt
python3 -I $H/lewis_find.py $U/stage/spine.json $R/lewis $O/lewis_files.csv
bash $A/tools/data/us/stage/census-geo/split_bef.sh $U/raw/census-geo/x $W/bef
two python3 -I $H/blocks.py $U/raw/census-people/dec2020/pl $W/bef $U/raw/census-geo/grf2026/public_grfc_cur26_09.txt $U/stage/faces_blocks.csv $W/blocks
node --experimental-strip-types $H/facts.mjs $U/stage/faces_blocks.csv $W/facts.json
for s in tl119 cb119 pv106 pv107 pv108 pv109 pv110 tl108 tl111 tl112 tl113 tl114 tl115 cb115 tl116 tl2021 tl118 lw107 lw111 lw115 lw117; do two python3 -I $H/assign.py $s $R $W/blocks $U/stage/spine.json $O/lewis_files.csv $W/asg; done
for s in 106 115 116 108c; do two python3 -I $H/bridge.py $s $R $W/blocks $U/stage/spine.json $W/asg; done
python3 -I $H/control.py $W/blocks $W/asg tl119 cb119
python3 -I $H/compare.py $W/blocks $W/asg $U/stage/spine.json pv107:br106 pv107:pv106 pv107:lw107 br106:lw107 tl108:br108c tl108:pv108 tl111:lw111 tl115:br115 tl115:lw115 tl116:br116 tl116:tl2021 tl116:lw117
python3 -I $H/build.py $U/stage/faces_blocks.csv $W/facts.json $W/blocks $W/asg $R $O
python3 -I $H/water.py $W/blocks $W/asg $O   # exact water areas of the split faces without land
python3 -I $H/changes.py $U/stage/faces_blocks.csv $U/stage/spine.json $W/blocks $W/asg $O
python3 -I $H/equalpop.py $R $U/stage/spine.json
python3 -I $H/cd111_header.py $R hi:15 nc:37 va:51 fl:12 ny:36 ca:06
python3 -I $H/restcheck.py $O   # districts off by more than 5 % in the two-district form
