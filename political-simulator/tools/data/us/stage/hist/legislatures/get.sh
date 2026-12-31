#!/bin/bash
# get.sh <out-file> <url> [tries] [wait-seconds] : download with the project's generic user agent, log to downloads.tsv
set -u; out="$1"; url="$2"; tries="${3:-3}"; w="${4:-5}"
U=/tmp/claude-0/s/897627055868/scratchpad/us; LOG=$U/raw/hist/legislatures/downloads.tsv
[ -s "$out" ] && exit 0
mkdir -p "$(dirname "$out")"
for i in $(seq 1 "$tries"); do
  c=$(curl -sSL -A 'GPS-data-builder/2.0 (open-source political simulation; data tool)' -o "$out.part" -w '%{http_code}' "$url")
  if [ "$c" = 200 ]; then mv "$out.part" "$out"; printf '%s\t%s\t%s\t%s\t%s\n' "${out#$U/}" "$url" 2026-12-30 "$(stat -c %s "$out")" "$(sha256sum "$out"|cut -d' ' -f1)" >> $LOG; echo "ok $out"; exit 0; fi
  echo "$(date +%T) $c $url"; rm -f "$out.part"; [ "$c" = 404 ] && exit 1; sleep "$w"
done; exit 1
