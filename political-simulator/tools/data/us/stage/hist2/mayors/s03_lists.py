"""Fetch the mayor lists: crawled titles + candidate titles per city + navbox templates -> store 'listpages'"""
import sys; sys.path.insert(0,sys.argv[1])
from pages import *
import csv
base={}
for b in json.load(open(U+'/stage/local-officials/_wd_base.json')):
    if b.get('enwiki'): base[b['item']]=b['enwiki']
u=[r for r in csv.DictReader(open(U+'/stage/local-officials/_universe_step1.csv'))]
t=list(json.load(open(TMP+'/lists.json')))+list(json.load(open(TMP+'/templates.json')))
for r in u:
    e=base.get(r['qid']); 
    if not e: print('no enwiki',r['name'],r['usps']); continue
    s=e.split(',')[0]
    t+=['List of mayors of '+e,'Mayor of '+e,'Template:Mayors of '+e]
    if s!=e: t+=['List of mayors of '+s,'Template:Mayors of '+s]
fetch('listpages',t,n=50)
