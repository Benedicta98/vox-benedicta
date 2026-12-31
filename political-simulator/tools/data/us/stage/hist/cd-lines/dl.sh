#!/bin/bash
# usage: dl.sh <raw_hist_dir> <list>   (list: "<subdir> <url>" per line). Skips existing files; logs url,size,sha256 to downloads-cd-lines.csv
R=$1; UA='GPS-data-builder/2.0 (open-source political simulation; data tool)'
LOG=$R/downloads-cd-lines.csv; [ -f $LOG ] || echo 'file,url,date,size,sha256' > $LOG
while read -r d u; do [ -z "$u" ] && continue; mkdir -p $R/$d; f=$R/$d/$(basename "$u"); [ -s $f ] && continue
 c=$(curl -sS --retry 4 --retry-delay 5 -A "$UA" -o $f.part -w '%{http_code}' "$u")
 # a firewall page can come back with status 200: a .zip must start with PK
 case "$f" in *.zip) [ "$(head -c2 $f.part)" = PK ] || c="$c-not-a-zip";; esac
 if [ "$c" = 200 ]; then mv $f.part $f; echo "$d/$(basename $f),$u,2026-12-30,$(stat -c%s $f),$(sha256sum $f|cut -c1-64)" >> $LOG; else rm -f $f.part; echo "FAIL $c $u"; fi
done < $2
