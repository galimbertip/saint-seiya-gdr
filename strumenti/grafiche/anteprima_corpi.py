#!/usr/bin/env python3
"""
Fogli di controllo per l'output di corpi.py: per ogni tenuta (uomo + donna) le figure
dei fogli A, B, C, D in righe, numerate nell'ordine di lettura, con il pivot (piedi) in
rosso e l'ancora della testa in azzurro. Servono per assegnare le pose (pose.json) e
per verificare a occhio ritaglio e ancore.

Uso:  python3 anteprima_corpi.py CARTELLA_OUTPUT_CORPI CARTELLA_ANTEPRIME [--scala 1]
"""
import sys, json, argparse
from pathlib import Path
from PIL import Image, ImageDraw


def foglio_tenuta(cart, gruppi, dest, S):
    righe = []
    for g in gruppi:
        a = json.loads((cart / g / "atlante.json").read_text())
        for fg in "ABCD":
            fr = [f for f in a["frames"] if f["foglio"] == fg]
            if fr:
                righe.append((f"{g} {fg}", g, fr))
    if not righe:
        return
    pad, lab = 6, 14
    larg = max(sum(f["w"] + pad for f in fr) for _, _, fr in righe) + 90
    alt = sum(max(f["h"] for f in fr) + lab + pad for _, _, fr in righe)
    img = Image.new("RGB", (larg, alt), (52, 52, 64))
    d = ImageDraw.Draw(img)
    y = 0
    for titolo, g, fr in righe:
        h = max(f["h"] for f in fr)
        d.text((4, y + lab + h // 2), titolo, fill=(240, 200, 90))
        x = 90
        for f in fr:
            im = Image.open(cart / g / f["file"]).convert("RGBA")
            bg = Image.new("RGBA", im.size, (84, 84, 100, 255))
            bg.alpha_composite(im)
            dd = ImageDraw.Draw(bg)
            dd.point(tuple(f["pivot"]), fill=(255, 0, 0, 255))
            tx, ty = f["testa"]
            dd.point((tx, ty), fill=(0, 220, 255, 255))
            if ty > 0:
                dd.point((tx, ty - 1), fill=(0, 220, 255, 255))
            yy = y + lab + (h - f["h"])            # allinea i piedi in basso
            img.paste(bg.convert("RGB"), (x, yy))
            d.text((x + 1, y), str(f["indice"]), fill="white")
            x += f["w"] + pad
        y += h + lab + pad
    if S != 1:
        img = img.resize((img.width * S, img.height * S), Image.NEAREST)
    img.save(dest)
    print(dest, img.size)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cartella")
    ap.add_argument("dest")
    ap.add_argument("--scala", type=int, default=1)
    a = ap.parse_args()
    cart, dest = Path(a.cartella), Path(a.dest)
    dest.mkdir(parents=True, exist_ok=True)
    gruppi = sorted(p.name for p in cart.iterdir() if (p / "atlante.json").exists())
    tenute = sorted({g.split("_", 1)[1] for g in gruppi})
    for t in tenute:
        foglio_tenuta(cart, [g for g in gruppi if g.split("_", 1)[1] == t], dest / f"controllo_{t}.png", a.scala)


if __name__ == "__main__":
    sys.exit(main())
