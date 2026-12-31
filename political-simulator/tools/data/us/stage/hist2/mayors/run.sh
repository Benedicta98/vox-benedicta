#!/bin/bash
# offline rebuild from the raw cache (network only for files that are not cached yet)
set -e; S=/tmp/claude-0/s/897627055868/scratchpad/us/hist2/scripts/mayors; T=/tmp/claude-0/s/897627055868/scratchpad/us/tmp/hist2/mayors
python3 -I $S/s05_parse_lists.py $S > $T/s05.out; python3 -I $S/s06_parse_bios.py $S > $T/s06.out
[ -f $T/snaps.json ] && python3 -I $S/s14_parse_snaps.py $S > $T/s14.out
[ -f $S/s10_text.py ] && python3 -I $S/s10_text.py $S > $T/s10.out
python3 -I $S/s16_judge.py $S
python3 -I $S/s07_resolve.py $S; python3 -I $S/s20_check.py $S > $T/check.out; python3 -I $S/s21_readme.py $S; python3 -I $S/s22_cross.py $S > $T/cross.out
