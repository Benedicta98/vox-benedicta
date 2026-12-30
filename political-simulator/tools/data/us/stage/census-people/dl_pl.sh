#!/bin/bash
# Download the 2020 PL 94-171 state files (one zip per state + DC + PR).
cd "$(dirname "$0")"
R=../../raw/census-people/dec2020/pl
B=https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171
while read d; do
  f=$(./ls.sh $B/$d | awk '{print $1}' | grep 'pl\.zip$' | head -1)
  [ -n "$f" ] && ./get.sh $B/$d$f $R/$f
done < pl_states.txt
echo ALLDONE
