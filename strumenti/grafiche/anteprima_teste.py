#!/usr/bin/env python3
"""
Foglio di controllo per l'output di teste.py: tutte le teste a risoluzione nativa
(ingrandite), ancora del collo in rosso, piu' una riga di prova di ricolorazione
pelle/capelli. La ricolorazione qui e' il riferimento per quella del motore JS:
per ogni colore del materiale si tiene la luminosita' e si sostituiscono tinta
e saturazione con quelle del colore scelto.

Uso:  python3 anteprima_teste.py CARTELLA_OUTPUT_TESTE  FILE_ANTEPRIMA.png
"""
import sys, json, colorsys
from pathlib import Path
from PIL import Image, ImageDraw

PELLI = {"chiara": "#f0c8a0", "olivastra": "#c89060", "scura": "#8a5a3a", "ebano": "#5a3a28"}
CAPELLI = {"nero": "#2a2228", "biondo": "#d8b050", "rosso": "#b04828", "bianco": "#d8d8d8"}
S = 4


def hls(hexc):
    r, g, b = (int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return colorsys.rgb_to_hls(r, g, b)


def ricolora(img, palette, pelle=None, capelli=None):
    mappa = {}
    # luminosita' media per materiale: serve a spostare l'intera rampa sul colore scelto
    for mat, target in (("pelle", pelle), ("capelli", capelli)):
        if not target:
            continue
        cols = [p["rgb"] for p in palette if p["materiale"] == mat]
        if not cols:
            continue
        lm = sum(hls(c)[1] for c in cols) / len(cols)
        th, tl, ts = hls(target)
        for c in cols:
            _, l, s = hls(c)
            nl = max(0.04, min(0.96, l + (tl - lm)))
            r, g, b = colorsys.hls_to_rgb(th, nl, ts * (0.7 + 0.6 * s))
            mappa[tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))] = (int(r * 255), int(g * 255), int(b * 255))
    out = img.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            p = px[x, y]
            if p[3] and p[:3] in mappa:
                px[x, y] = mappa[p[:3]] + (255,)
    return out


def main(cart, dest):
    cart = Path(cart)
    a = json.loads((cart / "atlante_teste.json").read_text())
    teste = a["teste"]
    cw, ch = 34 * S, 36 * S
    cols = 12
    righe = (len(teste) + cols - 1) // cols + 2
    sheet = Image.new("RGB", (cols * cw, righe * (ch + 12) + 4), (70, 70, 84))
    d = ImageDraw.Draw(sheet)

    def metti(img, i, r, etichetta, anc=None):
        x, y = i * cw, r * (ch + 12)
        bg = Image.new("RGBA", img.size, (96, 96, 112, 255))
        bg.alpha_composite(img)
        if anc:
            bg.putpixel(tuple(anc), (255, 0, 0, 255))
        big = bg.resize((img.width * S, img.height * S), Image.NEAREST)
        sheet.paste(big, (x + (cw - big.width) // 2, y + 12 + ch - big.height))
        d.text((x + 3, y), etichetta, fill="white")

    for k, t in enumerate(teste):
        im = Image.open(cart / t["file"]).convert("RGBA")
        metti(im, k % cols, k // cols, t["id"], t["ancora"])
    r0 = (len(teste) + cols - 1) // cols
    prove = [("TM_01", "chiara", "biondo"), ("TM_01", "ebano", "nero"), ("TM_11", "olivastra", "bianco"),
             ("TM_12", "scura", "rosso"), ("TF_02", "chiara", "rosso"), ("TF_02", "ebano", "nero"),
             ("TF_03", "olivastra", "biondo"), ("TF_07", "scura", "bianco")]
    for k, (tid, p, c) in enumerate(prove):
        t = next(x for x in teste if x["id"] == tid)
        im = ricolora(Image.open(cart / t["file"]).convert("RGBA"), a["palette"], PELLI[p], CAPELLI[c])
        metti(im, k % cols, r0 + k // cols, f"{tid} {p[:4]}/{c[:4]}")
    sheet.save(dest)
    print(dest, sheet.size)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
