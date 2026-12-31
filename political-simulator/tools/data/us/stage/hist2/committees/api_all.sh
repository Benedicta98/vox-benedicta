#!/bin/bash
# api_all.sh <outdir> <path>... : api.sh for each path, slowly, waiting on 429
d=$(dirname "$0"); o=$1; shift
for p in "$@"; do for i in $(seq 1 40); do m=$("$d/api.sh" "$o" "$p"); echo "$m" | head -1; case "$m" in FAIL\ 429*) sleep 60;; *) break;; esac; done; sleep 4; done
