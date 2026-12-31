"""Shared geometry helpers: shapefile/GeoJSON reading, even-odd point-in-polygon for many points, nearest-edge distance. numpy only."""
import struct, zipfile, json
import numpy as np

def read_dbf(b):
    n, hl, rl = struct.unpack('<IHH', b[4:12]); fs = []; o = 32; p = 1
    while b[o] != 0x0D:
        nm = b[o:o + 11].split(b'\0')[0].decode('latin-1'); ln = b[o + 16]; fs.append((nm, p, ln)); p += ln; o += 32
    return [{nm: b[hl + i * rl + p:hl + i * rl + p + ln].decode('latin-1').strip() for nm, p, ln in fs} for i in range(n)]

def read_shp(b):
    out = []; o = 100
    while o < len(b):
        ln = struct.unpack('>I', b[o + 4:o + 8])[0] * 2; r = b[o + 8:o + 8 + ln]; o += 8 + ln
        t = struct.unpack('<i', r[:4])[0]
        if t == 0: out.append([]); continue
        assert t in (5, 15, 25), t
        np_, nq = struct.unpack('<ii', r[36:44]); parts = list(struct.unpack(f'<{np_}i', r[44:44 + 4 * np_])) + [nq]
        q = np.frombuffer(r, '<f8', nq * 2, 44 + 4 * np_).reshape(-1, 2)
        out.append([q[a:c] for a, c in zip(parts, parts[1:])])
    return out

def read_zip(path):
    z = zipfile.ZipFile(path); shp = [n for n in z.namelist() if n.lower().endswith('.shp')]; assert len(shp) == 1, path
    base = shp[0][:-4]; dbf = [n for n in z.namelist() if n.lower() == base.lower() + '.dbf'][0]
    a, g = read_dbf(z.read(dbf)), read_shp(z.read(shp[0])); assert len(a) == len(g), path
    return list(zip(a, g))

def read_geojson(path):
    out = []
    for f in json.load(open(path, encoding='utf-8'))['features']:
        g = f['geometry']; ps = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        out.append((f['properties'], [np.array(r)[:, :2].astype(float) for p in ps for r in p]))
    return out

def edges(rings):
    a = []
    for r in rings:
        if len(r) < 3: continue
        if (r[0] != r[-1]).any(): r = np.vstack([r, r[:1]])
        a.append(np.hstack([r[:-1], r[1:]]))
    return np.vstack(a) if a else np.zeros((0, 4))

class Points:
    def __init__(s, x, y):
        s.o = np.argsort(y, kind='stable'); s.x = x[s.o]; s.y = y[s.o]; s.n = len(x)
    def inside(s, E, chunk=8_000_000):
        """boolean mask (original order): even-odd rule against the edge list E (x1,y1,x2,y2)"""
        E = E[E[:, 1] != E[:, 3]]
        lo = np.searchsorted(s.y, np.minimum(E[:, 1], E[:, 3]), 'left'); hi = np.searchsorted(s.y, np.maximum(E[:, 1], E[:, 3]), 'left')
        xm = np.maximum(E[:, 0], E[:, 2]); c = np.zeros(s.n, np.int64)
        k = hi > lo; E = E[k]; lo = lo[k]; hi = hi[k]; m = hi - lo; cs = np.concatenate([[0], np.cumsum(m)]); a = 0
        while a < len(E):
            b = max(a + 1, int(np.searchsorted(cs, cs[a] + chunk, 'right')) - 1); b = min(b, len(E))
            mm = m[a:b]; ei = np.repeat(np.arange(a, b), mm); pi = np.arange(mm.sum()) - np.repeat(cs[a:b] - cs[a], mm) + np.repeat(lo[a:b], mm)
            e = E[ei]; X = e[:, 0] + (s.y[pi] - e[:, 1]) * (e[:, 2] - e[:, 0]) / (e[:, 3] - e[:, 1])
            c += np.bincount(pi[X > s.x[pi]], minlength=s.n); a = b
        r = np.zeros(s.n, bool); r[s.o] = c % 2 == 1; return r

def dist_km(px, py, E):
    """distance in km of one point from an edge list (local equirectangular)"""
    kx = 111.32 * np.cos(np.radians(py)); ky = 110.95
    ax = (E[:, 0] - px) * kx; ay = (E[:, 1] - py) * ky; bx = (E[:, 2] - px) * kx; by = (E[:, 3] - py) * ky
    dx = bx - ax; dy = by - ay; L = dx * dx + dy * dy
    t = np.clip(-(ax * dx + ay * dy) / np.where(L > 0, L, 1), 0, 1)
    return float(np.sqrt((ax + t * dx) ** 2 + (ay + t * dy) ** 2).min())
