# A választási hatalomváltás dokumentált adatai a V-Dem Country-Year csomagból: data/world/vdem-elections.json
#   python3 -I tools/data/vdem-elections.py <pyreadr mappa> <vdem.RData> data/world/vdem-elections.json
# A letöltött adatcsomag nem megbízható bemenet: a programot -I kapcsolóval, a csomagtól külön mappából kell futtatni.
import sys, json
sys.path.insert(0, sys.argv[1])
import pyreadr, pandas as pd
d = pyreadr.read_r(sys.argv[2])['vdem']
d = d[['country_text_id', 'year', 'v2x_regime', 'v2eltvrexo', 'v2eltvrig', 'v2elturnhog']][(d.year >= 1990) & (d.year <= 2025)]
iv = lambda x: None if pd.isna(x) else int(round(x))
rows = [[r.country_text_id, int(r.year), iv(r.v2eltvrexo), iv(r.v2eltvrig), iv(r.v2elturnhog), iv(r.v2x_regime)] for _, r in d.iterrows() if pd.notna(r.v2eltvrexo) or pd.notna(r.v2eltvrig) or pd.notna(r.v2elturnhog)]
doc = {'source': 'V-Dem Country-Year v16 (Varieties of Democracy Institute, CC BY-SA 4.0)', 'note': 'Választási évek 1990–2025. Sorok: [ország, év, v2eltvrexo (a végrehajtó hatalom választási váltása: 0 nincs, 1 részleges, 2 teljes), v2eltvrig (az alsóház többségének váltása), v2elturnhog (kormányfőváltás a választás nyomán), v2x_regime (a forrás saját rezsimbesorolása)]. A hiányzó érték null. Előállítás: tools/data/vdem-elections.py.', 'rows': rows}
open(sys.argv[3], 'w', encoding='utf-8').write(json.dumps(doc, ensure_ascii=False, separators=(',', ':')) + '\n'); print(len(rows), 'sor')
