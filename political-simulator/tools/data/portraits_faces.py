"""Arckeresés a letöltött portrékon, a kivágás igazításához.

    python3 -I tools/data/portraits_faces.py <gyorsítótár>

Bemenet: <gyorsítótár>/img/<azonosító>.jpg; kimenet: <gyorsítótár>/faces.json: azonosító -> [[x, y, szélesség, magasság], ...] a kép méretének arányában,
a legnagyobb arc elöl. A lépés csak az arcok helyét keresi meg (OpenCV, Haar-kaszkád); senkit nem azonosít, és a képet nem módosítja.
Az OpenCV 4-es kiadása kell hozzá (pip install "opencv-python-headless<5"); az 5-ös kiadásból a kaszkádok hiányoznak.
Ha a lépés kimarad, az atlaszkészítő a kép alakja alapján vág.
"""
import json
import os
import sys

import cv2


def main(cache):
    img_dir = os.path.join(cache, 'img')
    front = cv2.CascadeClassifier(os.path.join(cv2.data.haarcascades, 'haarcascade_frontalface_alt2.xml'))
    out = {}
    names = sorted(f for f in os.listdir(img_dir) if f.endswith('.jpg'))
    for f in names:
        im = cv2.imread(os.path.join(img_dir, f), cv2.IMREAD_COLOR)
        if im is None:
            continue
        h, w = im.shape[:2]
        gray = cv2.equalizeHist(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY))
        m = max(24, int(min(w, h) * 0.09))
        boxes = front.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=5, minSize=(m, m))
        faces = sorted(([float(x) / w, float(y) / h, float(bw) / w, float(bh) / h] for (x, y, bw, bh) in boxes), key=lambda b: -b[2] * b[3] * w * h)
        out[f[:-4]] = [[round(v, 4) for v in b] for b in faces[:6]]
    with open(os.path.join(cache, 'faces.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh)
    n0 = sum(1 for v in out.values() if not v)
    n1 = sum(1 for v in out.values() if len(v) == 1)
    print(f'képek: {len(out)} | egy arc: {n1} | több arc: {len(out) - n0 - n1} | nem talált arcot: {n0}')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('TMPDIR', '/tmp'), 'gps-wd'))
