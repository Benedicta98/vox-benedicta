import sys, os, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wptables import load
for fn in sys.argv[2:]:
    j, p = load(fn)
    txt = re.sub(r'[ \t]+', ' ', ''.join(p.text)); txt = re.sub(r'\n\s*\n+', '\n', txt)
    open(os.path.join(sys.argv[1], os.path.basename(fn).replace('.json', '.txt')), 'w', encoding='utf-8').write(txt)
