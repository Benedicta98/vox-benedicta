"""Full articles of the cities -> store 'cityart'"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *
import csv
base={b['item']:b.get('enwiki','') for b in json.load(open(U+'/stage/local-officials/_wd_base.json'))}
wl=json.load(open(TMP+'/wl_terms.json')); u=list(csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv')))
fetch('cityart',[base.get(r['qid']) for r in u],n=50)
