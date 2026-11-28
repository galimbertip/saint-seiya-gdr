#!/usr/bin/env python3
"""
Sfondi del prototipo a 640 px di larghezza, dagli originali Arena 1376x768.

Per ogni voce di dati/sfondi.json: originale -> LANCZOS a 640x357 (stessa proporzione)
-> quantizzazione a --colori colori (median-cut). L'immagine resta INTERA: la fascia di
288 righe mostrata in scena la sceglie il motore con il campo "taglio" di dati_scene.js.

Non modifica gli originali. Scrive solo in --out.

Uso:
  python3 sfondi.py CARTELLA_ORIGINALI --out avventura/assets/scene [--colori 64] [--mappa dati/sfondi.json]
"""
import argparse, json
from pathlib import Path
from PIL import Image

LARGHEZZA = 640


def main():
    qui = Path(__file__).parent
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("originali")
    ap.add_argument("--out", required=True)
    ap.add_argument("--colori", type=int, default=64)
    ap.add_argument("--mappa", default=str(qui / "dati" / "sfondi.json"))
    a = ap.parse_args()
    mappa = {k: v for k, v in json.loads(Path(a.mappa).read_text()).items() if not k.startswith("_")}
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    mancanti = [v for v in mappa.values() if not (Path(a.originali) / v).exists()]
    if mancanti:
        raise SystemExit("originali mancanti: " + ", ".join(mancanti))
    for dest, orig in sorted(mappa.items()):
        im = Image.open(Path(a.originali) / orig).convert("RGB")
        h = round(im.height * LARGHEZZA / im.width)
        im = im.resize((LARGHEZZA, h), Image.LANCZOS)
        q = im.quantize(colors=a.colori, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        q.save(out / dest, optimize=True)
        print(f"{orig} -> {dest}  {LARGHEZZA}x{h}, {a.colori} colori")


if __name__ == "__main__":
    main()
