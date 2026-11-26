#!/usr/bin/env bash
# Regenerates the EN/HU string resources from tools/strings/strings_table.py.
set -euo pipefail
cd "$(dirname "$0")/../.."
keys=$(mktemp)
grep -rhoE "R\.string\.[a-z0-9_]+" app/src/main/kotlin | sort -u | sed 's/R.string.//' > "$keys"
python3 tools/strings/gen_strings.py tools/strings app/src/main/res "$keys"
rm -f "$keys"
