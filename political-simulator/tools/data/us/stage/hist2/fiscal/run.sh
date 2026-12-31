#!/bin/sh
# Rebuild from cached downloads. arg: scratch root U
set -e; U=$1; S=$U/hist2/scripts/fiscal; T=$U/tmp/hist2/fiscal; mkdir -p $T
node $S/parse_archives.mjs $U/raw/hist2/archives-laws $T/ofr_laws.csv
pdftotext $U/raw/hist2/whitehouse/ap_11_borrowing_fy2027.pdf $T/ap11.txt 2>/dev/null
node $S/build.mjs $U
node $S/check_pack.mjs $U
