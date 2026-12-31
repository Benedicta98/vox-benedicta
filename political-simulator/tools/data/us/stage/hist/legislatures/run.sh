U=/tmp/claude-0/s/897627055868/scratchpad/us; S=$U/hist/scripts/legislatures; W=$U/raw/hist/legislatures/wikipedia; T=${1:-$U/tmp/hist/legislatures}; cd $T
python3 -I $S/strength.py $S $W > strength.jsonl; python3 -I $S/elections.py $S $W > elections.jsonl
for y in 2009 2017 2021 2025; do f="$W/List_of_United_States_state_legislatures@$y-01-21.wikitext"; [ -f "$f" ] && python3 -I $S/listpage.py $S "$f" > list$y.jsonl; done
python3 -I $S/collect.py $S $U/raw/hist/legislatures $T $U/stage/state-rules-government/bos2021/tables/t3_3.txt
for y in 2021 2025; do python3 -I $S/vacant.py $S $W $y-01-21 > vac$y.jsonl; done
# before this script, once: node $S/pack.mjs > pack.json
# after it: python3 -I $S/build.py $S $U/raw/hist/legislatures $T - $U/stage/hist/legislatures ; then governors.py and check.py (arguments in their first lines)
