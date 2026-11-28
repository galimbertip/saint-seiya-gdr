#!/usr/bin/env python3
"""
Pipeline capelli: dai fogli Arena capelli_{M,F}_{n}.png (teste piccole su verde) a teste
con acconciatura pronte per essere montate sui corpi al posto della testa calva.

Nei fogli ogni acconciatura e' disegnata in 3 viste (profilo verso destra, fronte, retro),
ma la disposizione cambia da foglio a foglio e ci sono varianti in piu': quali teste usare
lo dice dati/capelli.json ({foglio: {nome_stile: [lato, fronte, retro]}}, indici 1-based in
ordine di lettura). Per vedere i numeri: --numera CARTELLA scrive i fogli numerati.

La griglia dei fogli capelli e' larghezza/240 (~5.87 px per i fogli 1408x768, il doppio dei
fogli corpo): a quella griglia le teste native sono larghe 16-20 px, come la testa dei
corpi, quindi NON si ridimensionano.

Per ogni foglio:
  1. campionamento nativo alla griglia (--passo, default larghezza/240) con fase stimata
  2. teste = componenti connesse, in ordine di lettura; viste scelte da dati/capelli.json
  3. materiali per pixel: contorno / pelle / capelli / occhi (stessa logica di teste.py)
     -> rampe di colori comuni a tutti i fogli (ricolorazione runtime = sostituzione)
  4. ancora "collo" = centro della base della testa (moncone del collo)
  5. output: PNG per testa + atlante JSON {stili: [{id, sesso, viste: {lato, fronte, retro}}]}

Uso:
  python3 capelli.py CARTELLA_FOGLI --out CARTELLA [--passo 5.87] [--mappa dati/capelli.json] [--numera DIR]
"""
import argparse, json, re
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from corpi import verde, fase, campiona, togli_alone_verde, rampa, vicino
from teste import classifica, MAT_ID, LIVELLI

NOME = re.compile(r"capelli_([MF])_(\d+)\.png$")
VISTE = ("lato", "fronte", "retro")
MIN_PIXEL = 40


def righe_teste(img):
    """Componenti (teste) raggruppate in righe dall'alto, ognuna da sinistra a destra.
    Ritorna (etichette, [[(k, slice), ...] per riga])."""
    a = img[..., 3] > 0
    lab, _ = ndimage.label(a, structure=np.ones((3, 3)))
    sl = [(k, s) for k, s in enumerate(ndimage.find_objects(lab), 1) if (lab[s] == k).sum() >= MIN_PIXEL]
    if not sl:
        return lab, []
    h_med = np.median([s[0].stop - s[0].start for _, s in sl])
    info = sorted(((s[0].stop, s[1].start, k, s) for k, s in sl))   # per base della testa
    righe, cur = [], []
    for t in info:
        if cur and t[0] - cur[-1][0] > h_med / 2:
            righe.append(cur)
            cur = []
        cur.append(t)
    righe.append(cur)
    return lab, [[(k, s) for _, _, k, s in sorted(r, key=lambda t: t[1])] for r in righe]


def teste_in_ordine(img):
    lab, righe = righe_teste(img)
    out = []
    for r in righe:
        for k, s in r:
            crop = img[s].copy()
            crop[lab[s] != k] = 0
            out.append(crop)
    return out


def numera(img, dest, S=3, pad=16):
    """Foglio di controllo: le teste del foglio con il numero (ordine di lettura) sotto."""
    from PIL import ImageDraw
    lab, righe = righe_teste(img)
    bg = Image.new("RGBA", (img.shape[1], img.shape[0]), (70, 70, 86, 255))
    bg.alpha_composite(Image.fromarray(img))
    alt = sum((max(s[0].stop for _, s in r) - min(s[0].start for _, s in r)) * S + pad for r in righe)
    out = Image.new("RGB", (img.shape[1] * S, alt), (40, 40, 50))
    d = ImageDraw.Draw(out)
    Y, i = 0, 0
    for r in righe:
        y0, y1 = min(s[0].start for _, s in r), max(s[0].stop for _, s in r)
        out.paste(bg.crop((0, y0, img.shape[1], y1)).resize((img.shape[1] * S, (y1 - y0) * S), Image.NEAREST).convert("RGB"), (0, Y))
        for _, s in r:
            i += 1
            d.text((s[1].start * S + 4, Y + (y1 - y0) * S + 2), str(i), fill=(255, 230, 80))
        Y += (y1 - y0) * S + pad
    out.save(dest)


def elabora(cart, out, passo, mappa, numera_dir=None):
    out.mkdir(parents=True, exist_ok=True)
    teste = []
    for f in sorted(Path(cart).glob("capelli_*.png")):
        mt = NOME.search(f.name)
        if not mt:
            continue
        sesso, n = mt.groups()
        rgb = np.array(Image.open(f).convert("RGB"))
        gray = rgb.astype(float) @ np.array([0.299, 0.587, 0.114])
        p = passo or rgb.shape[1] / 240
        fx, fy = fase(gray, p)
        nat = campiona(rgb, ~verde(rgb.astype(int)), p, fx, fy)
        if numera_dir:
            Path(numera_dir).mkdir(parents=True, exist_ok=True)
            numera(nat, Path(numera_dir) / f"numerate_{f.stem}.png")
        lista = teste_in_ordine(nat)
        stili_foglio = mappa.get(f.stem, {})
        if not stili_foglio:
            print(f"{f.name}: {len(lista)} teste, nessuno stile in mappa: salto")
            continue
        print(f"{f.name}: {len(lista)} teste, {len(stili_foglio)} stili")
        for nome_stile, indici in stili_foglio.items():
            if len(indici) != 3 or min(indici) < 1 or max(indici) > len(lista):
                raise SystemExit(f"{f.stem}/{nome_stile}: indici non validi {indici} (teste: {len(lista)})")
            for v, i in zip(VISTE, indici):
                img = togli_alone_verde(lista[i - 1].copy())
                ys, xs = np.nonzero(img[..., 3])
                img = img[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
                teste.append({"stile": f"{sesso}_{nome_stile}", "sesso": sesso, "vista": v,
                              "sorgente": f"{f.name}#{i}", "img": img})
    if not teste:
        raise SystemExit("nessuna testa estratta: controlla la mappa")

    for t in teste:
        t["mat"] = classifica(t["img"])
    rampe = {}
    for mat, livelli in LIVELLI.items():
        px = np.concatenate([t["img"][t["mat"] == MAT_ID[mat]][:, :3] for t in teste])
        if len(px):
            rampe[mat] = rampa(px, livelli)
    visti = set()
    for cols in rampe.values():
        for c in cols:
            while tuple(c) in visti:
                c[2] = c[2] + 1 if c[2] < 255 else c[2] - 1
            visti.add(tuple(c))

    atl = {"palette": [], "stili": []}
    for mat, cols in rampe.items():
        atl["palette"] += [{"rgb": "#%02x%02x%02x" % tuple(int(v) for v in c), "materiale": mat} for c in cols]
    stili = {}
    for t in teste:
        img, mt = t["img"], t["mat"]
        for mat, cols in rampe.items():
            sel = mt == MAT_ID[mat]
            if sel.any():
                img[sel, :3] = cols[vicino(img[sel][:, :3], cols, True)]
        m = img[..., 3] > 0
        ys, xs = np.nonzero(m)
        base = ys.max()
        # collo: centro dei pixel di pelle nelle ultime 2 righe (se non c'e' pelle, dell'intera base)
        pelle = (mt == MAT_ID["pelle"]) & m
        py, px = np.nonzero(pelle)
        sel = px[py >= base - 1] if len(py) and (py >= base - 1).any() else xs[ys >= base - 1]
        collo = [int(round(sel.mean())), int(base)]
        nome = f"{t['stile']}_{t['vista']}.png"
        Image.fromarray(img, "RGBA").save(out / nome)
        s = stili.setdefault(t["stile"], {"id": t["stile"], "sesso": t["sesso"], "sorgente": t["sorgente"], "viste": {}})
        s["viste"][t["vista"]] = {"file": nome, "w": img.shape[1], "h": img.shape[0], "collo": collo}
    atl["stili"] = list(stili.values())
    (out / "atlante.json").write_text(json.dumps(atl, indent=1, ensure_ascii=False))
    print(f"scritti {len(atl['stili'])} stili ({len(teste)} teste), {len(atl['palette'])} colori -> {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cartella")
    ap.add_argument("--out", required=True)
    ap.add_argument("--passo", type=float, help="pixel del foglio per pixel nativo (default: larghezza/240)")
    ap.add_argument("--mappa", default=str(Path(__file__).parent / "dati" / "capelli.json"))
    ap.add_argument("--numera", help="cartella dove scrivere i fogli numerati (per compilare la mappa)")
    a = ap.parse_args()
    mappa = {k: v for k, v in json.loads(Path(a.mappa).read_text()).items() if not k.startswith("_")}
    elabora(a.cartella, Path(a.out), a.passo, mappa, a.numera)
