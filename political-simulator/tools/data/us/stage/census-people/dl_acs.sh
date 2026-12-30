#!/bin/bash
# Download the ACS 2020-2024 5-year table-based summary file tables needed for the profile vector.
cd "$(dirname "$0")"
R=../../raw/census-people/acs5y2024
B=https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData
for t in b01001 b01002 b03002 b15003 b19013 b19301 b19083 c17002 b23025 c24050 b24080 b05012 b05012pr b05001 b05001pr b21001 b27020 b25001 b25003 b25077 b25064 b29001 c16001 b11001; do
  ./get.sh $B/acsdt5y2024-$t.dat $R/acsdt5y2024-$t.dat
done
echo ALLDONE
