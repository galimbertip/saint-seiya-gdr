#!/usr/bin/env python3
"""
Pipeline corpi: dai fogli Arena (corpo_{A,B,C,D}_{M,F}_{Tn}_{nome}.png, figure su verde)
a sprite nativi pronti per il motore, raggruppati per tenuta+sesso.

Arena disegna su una tela di circa 480 px di larghezza e la ingrandisce di un fattore
NON intero (~2.93 per i fogli 1408x768): i "pixel" del disegno hanno bordi sfumati.
Le figure native risultano alte ~105-120 px. Per questo:
  1. stima del passo della griglia (periodicita' dei bordi, FFT) e della fase
  2. campionamento a risoluzione nativa: colore = mediana della parte centrale di
     ogni cella (i bordi sfumati vengono ignorati); cella opaca se il centro non e' verde
  3. rimozione delle linee di pavimento (tratti orizzontali di 1 px isolati)
  4. figure = componenti connesse; figure attaccate tra loro vengono separate
  5. materiali per pixel: contorno / pelle / metallo / altro
     -> rampe di colori fisse per tenuta+sesso (ricolorazione runtime = sostituzione)
  6. pivot = centro dei piedi (base della figura); ancora testa = sommita' del cranio
  7. output: un PNG per figura + atlante JSON con foglio, indice, pivot, testa, posa

Le pose si assegnano con un file JSON (--pose): {"corpo_A_M_T1_tunica": ["idle", ...]}
nell'ordine di lettura delle figure. Senza assegnazione la posa resta "fig_NN".

Non modifica mai i file di input. Scrive solo nella cartella --out.

Uso:
  python3 corpi.py CARTELLA_FOGLI --out CARTELLA [--pose pose.json] [--passo 2.933]
"""
import argparse, json, re
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

NOME = re.compile(r"corpo_([ABCD])_([MF])_(T\d)_(\w+)\.png$")
MIN_PIXEL_FIGURA = 60     # pixel nativi sotto cui una componente e' rumore
PASSO_MIN = 2.6           # passo di griglia minimo accettato (pixel del foglio)
POSE_BASE = ["idle", "cammina_1", "cammina_2", "cammina_3", "cammina_4", "pugno", "parata", "cosmo",
             "fronte_idle", "retro_idle", "colpito", "a_terra", "in_ginocchio", "raccogli", "usa",
             "parla", "vittoria"]


# ---------------------------------------------------------------- verde
def verde(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (g > 120) & (g > r + 50) & (g > b + 50)


# ---------------------------------------------------------------- griglia
def passo_griglia(gray):
    """Periodo dei bordi (in pixel del foglio), uguale sui due assi.
    Lo spettro ha picchi sul passo vero e sui suoi multipli (pattern di 2 pixel ecc.):
    si sceglie il periodo PIU' PICCOLO tra quelli con un picco marcato. Verificato a
    occhio: con il passo piu' fine la figura campionata e' fedele all'originale, con il
    doppio perde contorni e dettagli."""
    spettro = 0
    for asse in (1, 0):
        prof = np.abs(np.diff(gray, axis=asse)).sum(axis=1 - asse)
        prof = prof - prof.mean()
        F = np.abs(np.fft.rfft(prof, n=4096))
        spettro = spettro + F / F.max()
    fr = np.fft.rfftfreq(4096)
    # limite inferiore 2.6: trame fitte (piume, maglie) creano picchi spuri piu' fini
    # della griglia vera; nei fogli Arena la griglia e' sempre ~2.9 px o piu'
    m = (fr > 1 / 16) & (fr < 1 / PASSO_MIN)
    F = np.where(m, spettro, 0)
    forti = np.flatnonzero(F > 0.35 * F.max())
    # tra i picchi forti, il periodo piu' piccolo = frequenza piu' alta (massimo locale)
    k = forti.max()
    while k + 1 < len(F) and F[k + 1] > F[k]:
        k += 1
    while k - 1 >= 0 and F[k - 1] > F[k]:
        k -= 1
    p = 1 / fr[k]
    # il foglio e' (quasi) un multiplo intero della tela nativa: arrotonda al divisore
    W = gray.shape[1]
    return W / round(W / p)


def fase(gray, p):
    """Offset (x, y) in [0, p) che porta i bordi della griglia sui bordi di colore."""
    out = []
    for asse in (1, 0):
        prof = np.abs(np.diff(gray, axis=asse)).sum(axis=1 - asse)
        pos = np.arange(len(prof)) + 0.5
        best, bs = 0.0, -1
        for f in np.arange(0, p, 0.25):
            d = np.abs(((pos - f) % p))
            d = np.minimum(d, p - d)
            s = prof[d < 0.75].sum()
            if s > bs:
                best, bs = f, s
        out.append(best)
    return out


def campiona(rgb, fg, p, fx, fy):
    H, W = fg.shape
    nx, ny = int((W - fx) // p), int((H - fy) // p)
    out = np.zeros((ny, nx, 4), np.uint8)
    m = p * 0.25                          # margine ignorato su ogni lato della cella
    for j in range(ny):
        y0, y1 = int(round(fy + j * p + m)), int(round(fy + (j + 1) * p - m))
        for i in range(nx):
            x0, x1 = int(round(fx + i * p + m)), int(round(fx + (i + 1) * p - m))
            c = fg[y0:y1, x0:x1]
            if c.size == 0 or c.mean() < 0.5:
                continue
            out[j, i, :3] = np.median(rgb[y0:y1, x0:x1][c], axis=0)
            out[j, i, 3] = 255
    return out


# ---------------------------------------------------------------- pulizia
def togli_linee_pavimento(img):
    """Tratti orizzontali lunghi >= 12 px, spessi 1 px, con poco o niente sopra e sotto."""
    a = img[..., 3] > 0
    H, W = a.shape
    for y in range(H):
        riga = a[y]
        x = 0
        while x < W:
            if not riga[x]:
                x += 1
                continue
            x1 = x
            while x1 < W and riga[x1]:
                x1 += 1
            if x1 - x >= 12:
                sopra = a[y - 1, x:x1].mean() if y > 0 else 0
                sotto = a[y + 1, x:x1].mean() if y < H - 1 else 0
                if sopra < 0.4 and sotto < 0.4:
                    img[y, x:x1] = 0
            x = x1
    return img


def figure(img):
    """Componenti (8-connesse) ordinate per righe e colonne; separa figure attaccate."""
    a = img[..., 3] > 0
    lab, n = ndimage.label(a, structure=np.ones((3, 3)))
    sl = [s for k, s in enumerate(ndimage.find_objects(lab), 1)
          if (lab[s] == k).sum() >= MIN_PIXEL_FIGURA]
    if not sl:
        return []
    h_med = np.median([s[0].stop - s[0].start for s in sl])
    w_med = np.median([s[1].stop - s[1].start for s in sl])
    pezzi = []
    for s in sl:
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        idx = np.bincount(lab[s].ravel())[1:].argmax() + 1   # componente principale del riquadro
        mask = np.zeros(a.shape, bool)
        mask[s] = lab[s] == idx
        # figure in piedi attaccate: alte quanto le altre ma molto piu' larghe
        if h > 0.7 * h_med and w > 1.6 * w_med:
            cols = mask[s].sum(axis=0)
            n_fig = int(round(w / w_med))
            tagli = []
            for t in range(1, n_fig):
                c = int(t * w / n_fig)
                lo, hi = max(1, c - int(w_med * 0.4)), min(w - 1, c + int(w_med * 0.4))
                tagli.append(lo + int(np.argmin(cols[lo:hi])))
            bordi = [0] + tagli + [w]
            for b0, b1 in zip(bordi[:-1], bordi[1:]):
                sub = np.zeros(a.shape, bool)
                sub[s[0], s[1].start + b0:s[1].start + b1] = mask[s][:, b0:b1]
                pezzi.append(sub)
        else:
            pezzi.append(mask)
    # ordine di lettura: righe (salto del centro > meta' altezza), poi x
    info = []
    for m in pezzi:
        ys, xs = np.nonzero(m)
        info.append((ys.max(), xs.mean(), m))
    info.sort(key=lambda t: t[0])
    righe, cur = [], []
    for t in info:
        if cur and t[0] - cur[-1][0] > h_med / 2:
            righe.append(cur)
            cur = []
        cur.append(t)
    righe.append(cur)
    return [t[2] for r in righe for t in sorted(r, key=lambda t: t[1])]


# ---------------------------------------------------------------- materiali
MAT_ID = {"contorno": 1, "pelle": 2, "metallo": 3, "altro": 4}
LIVELLI = {"contorno": 1, "pelle": 4, "metallo": 6, "altro": 8}


def hls(img):
    f = img[..., :3].astype(float) / 255
    mx, mn = f.max(-1), f.min(-1)
    l = (mx + mn) / 2
    c = mx - mn
    den = np.where(l > 0.5, 2 - mx - mn, mx + mn)
    s = np.divide(c, den, out=np.zeros_like(den), where=den > 0)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    nz = c > 0
    hr = ((g - b) / np.where(nz, c, 1)) % 6
    hg = (b - r) / np.where(nz, c, 1) + 2
    hb = (r - g) / np.where(nz, c, 1) + 4
    h = np.where(mx == r, hr, np.where(mx == g, hg, hb)) * 60
    return h, l, s, c


def togli_alone_verde(img):
    """Pixel verdastri lasciati dal chroma-key: sul bordo della figura si tolgono,
    all'interno diventano contorno (in pratica sono bordi scuri contaminati dal verde)."""
    m = img[..., 3] > 0
    h, l, s, c = hls(img)
    verdastro = m & (h >= 70) & (h <= 170) & (s > 0.2)
    bordo = m & ~ndimage.binary_erosion(m)
    img[verdastro & bordo] = 0
    resto = verdastro & ~bordo
    img[resto, :3] = 20
    return img


def classifica(img):
    m = img[..., 3] > 0
    h, l, s, c = hls(img)
    scuro = m & (l < 0.16)
    pieno = ndimage.binary_opening(scuro, structure=np.ones((2, 2)))
    out = np.zeros(m.shape, np.uint8)
    out[m] = MAT_ID["altro"]
    out[m & (c < 0.10) & ~scuro] = MAT_ID["metallo"]           # grigi
    out[m & (h >= 8) & (h <= 40) & (s > 0.35) & (l >= 0.28) & (l <= 0.80)] = MAT_ID["pelle"]
    out[scuro & ~pieno] = MAT_ID["contorno"]
    out[pieno] = MAT_ID["metallo"]                              # zone nere piene: armature scure
    return out


def rampa(px, n):
    lum = px @ np.array([0.299, 0.587, 0.114])
    if n == 1 or len(px) <= n:
        return np.median(px, 0, keepdims=True).astype(np.uint8) if len(px) else np.zeros((0, 3), np.uint8)
    cent = np.quantile(lum, (np.arange(n) + 0.5) / n)
    for _ in range(30):
        k = np.argmin(abs(lum[:, None] - cent[None]), 1)
        cent = np.array([lum[k == i].mean() if (k == i).any() else cent[i] for i in range(n)])
    k = np.argmin(abs(lum[:, None] - cent[None]), 1)
    return np.array([np.median(px[k == i], 0) for i in range(n) if (k == i).any()]).astype(np.uint8)


def tavolozza_altro(px, n):
    """Colori 'altro' (mantelli, cuoio, corde, effetti): median-cut, non solo luminosita'."""
    if not len(px):
        return np.zeros((0, 3), np.uint8)
    strip = Image.fromarray(px.reshape(1, -1, 3).astype(np.uint8))
    q = strip.quantize(colors=min(n, len(np.unique(px, axis=0))), method=Image.Quantize.MEDIANCUT)
    k = len(q.getcolors())
    return np.array(q.getpalette()[:k * 3], np.uint8).reshape(-1, 3)


def vicino(px, cols, solo_lum):
    if solo_lum:
        w = np.array([0.299, 0.587, 0.114])
        return np.argmin(abs((px @ w)[:, None] - (cols.astype(float) @ w)[None]), 1)
    return np.argmin(((px[:, None, :].astype(int) - cols[None].astype(int)) ** 2).sum(-1), 1)


# ---------------------------------------------------------------- ancore
def ancore(img, mat):
    m = img[..., 3] > 0
    ys, xs = np.nonzero(m)
    base = ys.max()
    piedi = xs[ys >= base - 1]
    pivot = [int(round((piedi.min() + piedi.max()) / 2)), int(base)]
    pelle = mat == MAT_ID["pelle"]
    alto = ys.min() + max(4, (base - ys.min()) // 4)
    py, px = np.nonzero(pelle[:alto + 1])
    if len(py):
        top = py.min()
        sel = px[py <= top + 4]
        testa = [int(round(sel.mean())), int(top)]
    else:
        testa = [int(round(xs[ys <= ys.min() + 3].mean())), int(ys.min())]
    return pivot, testa


# ---------------------------------------------------------------- principale
def elabora(cart, out, pose_file=None, passo=None):
    out.mkdir(parents=True, exist_ok=True)
    pose = json.loads(Path(pose_file).read_text()) if pose_file else {}
    # primo passaggio: passo di griglia di ogni foglio; i fogli dello stesso lotto
    # hanno la stessa griglia, quindi chi si scosta >3% dalla mediana usa la mediana
    fogli = []
    for f in sorted(Path(cart).glob("corpo_*.png")):
        mt = NOME.search(f.name)
        if mt:
            rgb = np.array(Image.open(f).convert("RGB"))
            gray = rgb.astype(float) @ np.array([0.299, 0.587, 0.114])
            fogli.append((f, mt.groups(), rgb, gray, passo or passo_griglia(gray)))
    if not fogli:
        raise SystemExit(f"nessun foglio corpo_*.png in {cart}")
    mediana = float(np.median([x[4] for x in fogli]))
    gruppi = {}
    for f, (foglio, sesso, tenuta, nome), rgb, gray, p in fogli:
        if abs(p / mediana - 1) > 0.03:
            print(f"  {f.name}: passo stimato {p:.3f} anomalo, uso la mediana del lotto {mediana:.3f}")
            p = mediana
        fx, fy = fase(gray, p)
        nat = campiona(rgb, ~verde(rgb.astype(int)), p, fx, fy)
        nat = togli_linee_pavimento(nat)
        figs = figure(nat)
        chiave = f"{sesso}_{tenuta}_{nome}"
        nomi_pose = pose.get(f.stem, [])
        avviso = ""
        if nomi_pose and len(nomi_pose) != len(figs):
            avviso = f"  !! pose assegnate: {len(nomi_pose)}"
        print(f"{f.name}: passo {p:.3f}, fase ({fx:.2f},{fy:.2f}), "
              f"tela {nat.shape[1]}x{nat.shape[0]}, {len(figs)} figure{avviso}")
        for i, m in enumerate(figs):
            posa = nomi_pose[i] if i < len(nomi_pose) else f"fig_{i + 1:02d}"
            if posa == "scarta":
                continue
            ys, xs = np.nonzero(m)
            crop = nat[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
            crop[~m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]] = 0
            crop = togli_alone_verde(crop)
            ys2, xs2 = np.nonzero(crop[..., 3])             # ritaglio di nuovo, stretto
            crop = crop[ys2.min():ys2.max() + 1, xs2.min():xs2.max() + 1].copy()
            gruppi.setdefault(chiave, []).append(
                {"foglio": foglio, "sorgente": f.name, "indice": i + 1, "posa": posa, "img": crop})

    indice = {}
    for chiave, frames in gruppi.items():
        for fr in frames:
            fr["mat"] = classifica(fr["img"])
        rampe = {}
        for mat, n in LIVELLI.items():
            px = np.concatenate([fr["img"][fr["mat"] == MAT_ID[mat]][:, :3] for fr in frames])
            rampe[mat] = tavolozza_altro(px, n) if mat == "altro" else rampa(px, n)
        visti = set()
        for cols in rampe.values():
            for c in cols:
                while tuple(c) in visti:
                    c[2] = c[2] + 1 if c[2] < 255 else c[2] - 1
                visti.add(tuple(c))
        dest = out / chiave
        dest.mkdir(exist_ok=True)
        atl = {"tenuta": chiave, "palette": [], "frames": []}
        for mat, cols in rampe.items():
            atl["palette"] += [{"rgb": "#%02x%02x%02x" % tuple(int(v) for v in c), "materiale": mat} for c in cols]
        for fr in frames:
            img, mt = fr["img"], fr["mat"]
            for mat, cols in rampe.items():
                sel = mt == MAT_ID[mat]
                if sel.any() and len(cols):
                    img[sel, :3] = cols[vicino(img[sel][:, :3], cols, mat != "altro")]
            pivot, testa = ancore(img, mt)
            nomefile = f"{fr['foglio']}_{fr['indice']:02d}_{fr['posa']}.png"
            Image.fromarray(img, "RGBA").save(dest / nomefile)
            atl["frames"].append({"file": nomefile, "foglio": fr["foglio"], "indice": fr["indice"],
                                  "posa": fr["posa"], "w": img.shape[1], "h": img.shape[0],
                                  "pivot": pivot, "testa": testa, "sorgente": fr["sorgente"]})
        (dest / "atlante.json").write_text(json.dumps(atl, indent=1, ensure_ascii=False))
        indice[chiave] = len(frames)
        presenti = {fr["posa"] for fr in frames}
        mancano = [x for x in POSE_BASE if x not in presenti]
        if mancano:
            print(f"  {chiave}: mancano le pose {', '.join(mancano)}")
    (out / "indice.json").write_text(json.dumps(indice, indent=1))
    print(f"scritte {sum(indice.values())} figure in {len(indice)} gruppi -> {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cartella")
    ap.add_argument("--out", required=True)
    ap.add_argument("--pose")
    ap.add_argument("--passo", type=float, help="forza il passo di griglia (pixel del foglio per pixel nativo)")
    a = ap.parse_args()
    elabora(a.cartella, Path(a.out), a.pose, a.passo)
