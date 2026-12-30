#!/bin/bash
# Splits the four national block equivalency files by state into <outdir>/<kind>_<SS>.txt ("blockGEOID,district").
# usage: split_bef.sh <extract_root (raw/census-geo/x)> <outdir>
X="$1"; D="$2"; mkdir -p "$D"
for k in cd119:bef_cd119/NationalCD119.txt cd120:bef_cd120/NationalCD120.txt sldu26:bef_sldu26/NationalSLDU26.txt sldl26:bef_sldl26/NationalSLDL26.txt; do
  n=${k%%:*}; f=${k#*:}
  awk -F, -v n="$n" -v d="$D" 'NR>1{ s=substr($1,1,2); gsub(/\r/,"",$NF); print $1 "," $NF > (d "/" n "_" s ".txt") }' "$X/$f"
done
