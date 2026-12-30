# usage: python3 -I yaml2json.py <pylib> <in.yaml> <out.json>
import sys, json
sys.path.insert(0, sys.argv[1])
import yaml
try:
    L = yaml.CSafeLoader
except AttributeError:
    L = yaml.SafeLoader
with open(sys.argv[2], encoding='utf-8') as f:
    d = yaml.load(f, Loader=L)
def conv(o):
    import datetime
    if isinstance(o, (datetime.date, datetime.datetime)): return o.isoformat()
    raise TypeError(type(o))
with open(sys.argv[3], 'w', encoding='utf-8') as f:
    json.dump(d, f, ensure_ascii=False, default=conv)
print(sys.argv[2], type(d).__name__, len(d))
