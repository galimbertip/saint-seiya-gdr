#!/usr/bin/env python3
"""
Pipeline teste: da un foglio Arena LM (teste su verde #00FF00) a sprite pronti per il motore.

Passi, per ogni foglio:
  1. chroma-key del verde (con tolleranza) -> maschera del primo piano
  2. componenti connesse -> una testa per componente (frammenti piccoli scartati)
  3. stima della griglia di pixel del foglio (dimensione + fase) e campionamento
     a risoluzione nativa: ogni "pixel" del disegno = colore piu' frequente nella cella
  4. alpha binario; il verde e' escluso dal campionamento, e gli eventuali pixel di
     bordo tinti di verde finiscono comunque nella rampa del loro materiale (passo 6)
  5. classificazione materiali pixel per pixel (pelle / capelli / contorno / occhi)
  6. una rampa fissa di colori per materiale (pelle 4, capelli 4, contorno 1, occhi 1):
     ogni colore della palette appartiene a UN solo materiale -> ricolorazione runtime
     = semplice sostituzione di colori
  7. ancora = centro della base del collo; output PNG ritagliato + atlante JSON

Non modifica mai i file di input. Scrive solo nella cartella --out.

Uso:
  python3 teste.py FOGLIO.png [FOGLIO2.png ...] --out CARTELLA [--prefisso TM,TF]
"""
import argparse, json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

MIN_AREA = 500            # pixel (di foglio) sotto cui una componente e' rumore


# ---------------------------------------------------------------- chroma key
def maschera_verde(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (g > 140) & (g > r + 60) & (g > b + 60)


# ---------------------------------------------------------------- griglia
def stima_passo(rgb, fg):
    """Dimensione del pixel del disegno, in pixel del foglio: la lunghezza piu'
    frequente dei tratti di colore uguale dentro il primo piano."""
    diff_x = np.any(rgb[:, 1:] != rgb[:, :-1], axis=2) & fg[:, 1:]
    diff_y = np.any(rgb[1:] != rgb[:-1], axis=2) & fg[1:]
    corse = []
    for d in (diff_x, diff_y.T):
        for riga in d[::3]:
            idx = np.flatnonzero(riga)
            if len(idx) > 2:
                corse.extend(np.diff(idx).tolist())
    corse = np.array([c for c in corse if 2 <= c <= 15])
    if not len(corse):
        return 1
    # nei punti di dettaglio (occhi, contorni) un "pixel" del disegno e' largo
    # esattamente un passo: la lunghezza piu' frequente e' il passo
    return int(np.bincount(corse).argmax())


def stima_fase(rgb, fg, p):
    """Offset (0..p-1) in x e y che allinea meglio i confini di colore alla griglia."""
    fasi = []
    for asse in (1, 0):
        d = np.any(np.diff(rgb, axis=asse) != 0, axis=2)
        d &= (fg[:, 1:] if asse == 1 else fg[1:])
        pos = np.flatnonzero(d.any(axis=0) if asse == 1 else d.any(axis=1)) + 1
        conta = np.bincount(pos % p, minlength=p)
        fasi.append(int(conta.argmax()))
    return fasi[0], fasi[1]


def campiona(rgb, alpha, p, fx, fy):
    """Riduce a risoluzione nativa prendendo il colore piu' frequente di ogni cella."""
    H, W = alpha.shape
    nx, ny = (W - fx) // p, (H - fy) // p
    out = np.zeros((ny, nx, 4), np.uint8)
    for j in range(ny):
        for i in range(nx):
            y0, x0 = fy + j * p, fx + i * p
            a = alpha[y0:y0 + p, x0:x0 + p]
            if a.mean() < 0.5:
                continue
            c = rgb[y0:y0 + p, x0:x0 + p][a].reshape(-1, 3)
            chiavi, cnt = np.unique(c, axis=0, return_counts=True)
            out[j, i, :3] = chiavi[cnt.argmax()]
            out[j, i, 3] = 255
    return out


# ---------------------------------------------------------------- materiali
MAT_ID = {"contorno": 1, "pelle": 2, "capelli": 3, "occhi": 4}
LIVELLI = {"contorno": 1, "pelle": 4, "capelli": 4, "occhi": 1}


def classifica(img):
    """Mappa materiale per pixel. Regole:
       - quasi bianco e quasi senza colore -> occhi (bianco dell'occhio)
       - luminosita' >= 0.33 -> pelle
       - scuro dentro una zona piena (spessa >= 2 px) e non sul bordo della figura -> capelli
       - toni medi (0.18-0.33) -> capelli (riflessi), salvo sul bordo
       - il resto dello scuro -> contorno (linee di 1 px, pupille, sopracciglia)"""
    m = img[..., 3] > 0
    f = img[..., :3].astype(float) / 255
    mx, mn = f.max(-1), f.min(-1)
    l = (mx + mn) / 2
    bordo = m & ~ndimage.binary_erosion(m)
    scuro = m & (l < 0.33)
    pieno = ndimage.binary_opening(scuro, structure=np.ones((2, 2)))
    pieno = ndimage.binary_dilation(pieno) & scuro & ~bordo
    medio = m & (l >= 0.18) & (l < 0.33) & ~bordo
    out = np.zeros(m.shape, np.uint8)
    out[m] = MAT_ID["contorno"]
    out[m & (l >= 0.33)] = MAT_ID["pelle"]
    out[pieno | medio] = MAT_ID["capelli"]
    out[m & (l > 0.80) & (mx - mn < 0.15)] = MAT_ID["occhi"]   # quasi bianco, poco colore
    return out


def rampa(px, n):
    """n colori rappresentativi ordinati per luminosita' (k-means 1D sulla luminosita')."""
    lum = px @ np.array([0.299, 0.587, 0.114])
    if n == 1 or len(px) < n:
        return np.median(px, 0, keepdims=True).astype(np.uint8)
    cent = np.quantile(lum, (np.arange(n) + 0.5) / n)
    for _ in range(30):
        k = np.argmin(abs(lum[:, None] - cent[None]), 1)
        cent = np.array([lum[k == i].mean() if (k == i).any() else cent[i] for i in range(n)])
    return np.array([np.median(px[k == i], 0) for i in range(n)]).astype(np.uint8)


def assegna(px, cols):
    lum = px @ np.array([0.299, 0.587, 0.114])
    lc = cols.astype(float) @ np.array([0.299, 0.587, 0.114])
    return np.argmin(abs(lum[:, None] - lc[None]), 1)


def ordine_lettura(sl):
    """Righe dall'alto in basso, poi da sinistra a destra. Una nuova riga inizia
    quando il centro verticale salta di piu' di meta' altezza tipica."""
    if not sl:
        return sl
    h_med = np.median([s[0].stop - s[0].start for s in sl])
    cy = lambda s: (s[0].start + s[0].stop) / 2
    righe, cur = [], []
    for s in sorted(sl, key=cy):
        if cur and cy(s) - cy(cur[-1]) > h_med / 2:
            righe.append(cur); cur = []
        cur.append(s)
    righe.append(cur)
    return [s for r in righe for s in sorted(r, key=lambda s: s[1].start)]


# ---------------------------------------------------------------- principale
def elabora(fogli, out, prefisso):
    out.mkdir(parents=True, exist_ok=True)
    teste = []
    for n_foglio, f in enumerate(fogli):
        rgb = np.array(Image.open(f).convert("RGB")).astype(np.int16)
        fg = ~maschera_verde(rgb)
        p = stima_passo(rgb, fg)
        fx, fy = stima_fase(rgb, fg, p)
        lab, n = ndimage.label(ndimage.binary_closing(fg, iterations=2))
        aree = ndimage.sum(fg, lab, range(1, n + 1))
        sl = [s for a, s in zip(aree, ndimage.find_objects(lab)) if a >= MIN_AREA]
        sl = ordine_lettura(sl)
        nat = campiona(rgb.astype(np.uint8), fg, p, fx, fy)
        print(f"{Path(f).name}: {len(sl)} teste, pixel {p}x{p}, fase ({fx},{fy})")
        for s in sl:
            y0, y1 = (s[0].start - fy) // p, -(-(s[0].stop - fy) // p)
            x0, x1 = (s[1].start - fx) // p, -(-(s[1].stop - fx) // p)
            crop = nat[max(0, y0):y1, max(0, x0):x1]
            # tieni solo la componente principale (niente pixel orfani da bordi)
            m = crop[..., 3] > 0
            l2, k = ndimage.label(m)
            if k > 1:
                big = 1 + np.argmax(ndimage.sum(m, l2, range(1, k + 1)))
                crop[l2 != big] = 0
            ys, xs = np.nonzero(crop[..., 3])
            crop = crop[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
            teste.append({"sorgente": Path(f).name, "foglio": n_foglio, "passo": p, "img": crop})

    # --- classificazione per materiale, pixel per pixel (non per colore: i capelli
    #     scuri hanno lo stesso colore del contorno, li distingue la FORMA)
    for t in teste:
        t["mat"] = classifica(t["img"])

    # --- una rampa fissa di colori per materiale, comune a tutte le teste
    rampe = {}
    for mat, n in LIVELLI.items():
        px = np.concatenate([t["img"][t["mat"] == MAT_ID[mat]][:, :3] for t in teste])
        if len(px):                       # materiale assente in tutti i fogli: nessuna rampa
            rampe[mat] = rampa(px, n)

    # ogni colore deve appartenere a UN solo materiale (lo usa la ricolorazione runtime):
    # se due rampe producono lo stesso colore esatto, sposto di 1 il canale blu
    visti = set()
    for cols in rampe.values():
        for c in cols:
            while tuple(c) in visti:
                c[2] = c[2] + 1 if c[2] < 255 else c[2] - 1
            visti.add(tuple(c))

    atlante = {"palette": [], "teste": []}
    for mat, cols in rampe.items():
        for c in cols:
            atlante["palette"].append({"rgb": "#%02x%02x%02x" % tuple(int(v) for v in c), "materiale": mat})
    prefissi = prefisso.split(",")
    contatori = {}
    for t in teste:
        img, mt = t["img"], t["mat"]
        for mat, cols in rampe.items():
            sel = mt == MAT_ID[mat]
            if sel.any():
                img[sel, :3] = cols[assegna(img[sel][:, :3], cols)]
        pre = prefissi[min(t["foglio"], len(prefissi) - 1)]
        contatori[pre] = contatori.get(pre, 0) + 1
        nome = f"{pre}_{contatori[pre]:02d}"
        Image.fromarray(img, "RGBA").save(out / f"{nome}.png")
        m = img[..., 3] > 0
        # ancora: centro dei pixel di PELLE nelle ultime righe (il collo), non dei capelli
        ys, xs = np.nonzero(mt == MAT_ID["pelle"])
        if not len(ys):
            ys, xs = np.nonzero(m)
        collo = xs[ys >= ys.max() - 2]
        atlante["teste"].append({
            "id": nome, "file": f"{nome}.png", "sorgente": t["sorgente"],
            "w": img.shape[1], "h": img.shape[0],
            "ancora": [int(round(collo.mean())), int(np.nonzero(m)[0].max())],  # x: centro collo, y: base
        })
    (out / "atlante_teste.json").write_text(json.dumps(atlante, indent=1, ensure_ascii=False))
    print(f"scritte {len(teste)} teste, {len(atlante['palette'])} colori, in {out}")
    return atlante


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("fogli", nargs="+")
    ap.add_argument("--out", required=True)
    ap.add_argument("--prefisso", default="T", help="uno per foglio, separati da virgola (es. TM,TF)")
    a = ap.parse_args()
    elabora(a.fogli, Path(a.out), a.prefisso)
