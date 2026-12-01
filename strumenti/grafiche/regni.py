"""Scene dei regni (sfondi Arena 30..101): schema comune per tipo di stanza +
correzioni per immagine. Uso:
  python3 regni.py --sovrapponi CARTELLA_ORIGINALI CARTELLA_USCITA   (fogli di controllo)
  python3 regni.py --js ../../avventura/dati_regni.js                  (dati per il motore)
Coordinate nei pixel dell'originale 1376x768 (come dati_scene.js)."""
import json, sys, os, glob

REGNI = [  # prefisso file, numero iniziale, divinità del server, nome del luogo
    ("isola", 30, "Black Saint", "Isola della Regina Nera"),
    ("inferi", 36, "Hades", "Regno dei Morti"),
    ("atlantide", 42, "Nettuno", "Atlantide"),
    ("asgard", 48, "Odino", "Asgard"),
    ("olimpo", 54, "Zeus", "Olimpo"),
    ("sole", 60, "Apollo", "Santuario del Sole"),
    ("luna", 66, "Artemide", "Foresta della Luna"),
    ("marte", 72, "Ares", "Campo di Marte"),
    ("crono", 78, "Crono", "Tempio del Tempo"),
    ("saturno", 84, "Saturno", "Fortezza di Saturno"),
    ("eris", 90, "Eris", "Terra della Discordia"),
    ("abisso", 96, "Lucifero", "Abisso di Fuoco"),
]
STANZE = ["approdo", "campo_addestramento", "alloggio", "taverna", "arena", "sala_capo"]
NOMI = {"approdo": "{luogo}", "campo_addestramento": "Campo d'addestramento", "alloggio": "Alloggio",
        "taverna": "Taverna", "arena": "Arena", "sala_capo": "Sala del Signore"}
GIU = [420, 742, 540, 26]

def schema(tipo):
    """walk + hotspot di base per tipo di stanza. 'esce' = stanza di destinazione."""
    if tipo == "approdo":
        return {"walk": [[100, 766], [1280, 766], [1100, 560], [300, 560]], "hs": [
            {"id": "alloggio", "nome": "Alloggio", "r": [230, 300, 300, 240], "esce": "alloggio"},
            {"id": "taverna", "nome": "Taverna", "r": [1000, 250, 376, 320], "esce": "taverna"},
            {"id": "palazzo", "nome": "Palazzo del Signore", "r": [560, 150, 300, 250], "esce": "sala_capo"},
            {"id": "campo", "nome": "Campo d'addestramento", "r": [0, 520, 110, 248], "esce": "campo_addestramento"},
            {"id": "arena", "nome": "Arena", "r": [1266, 520, 110, 248], "esce": "arena"},
            {"id": "viaggio", "nome": "Strada per altre terre", "r": GIU, "usa": "__viaggio__", "vai": "__viaggio__"}]}
    if tipo == "campo_addestramento":
        return {"walk": [[200, 766], [1180, 766], [1030, 540], [350, 540]], "hs": [
            {"id": "manichini", "nome": "Bersagli", "r": [40, 250, 300, 330], "usa": "__colpisci__"},
            {"id": "armi", "nome": "Rastrelliera", "r": [820, 250, 330, 250], "usa": "__pesi__"},
            {"id": "masso", "nome": "Masso", "r": [1150, 250, 226, 330], "usa": "__colpisci__"},
            {"id": "terreno", "nome": "Terreno", "r": [350, 545, 680, 190], "floor": True, "usa": "__carica__"},
            {"id": "giu", "nome": "Torna indietro", "r": GIU, "esce": "approdo"}]}
    if tipo == "alloggio":
        return {"walk": [[200, 766], [1250, 766], [1100, 560], [520, 560]], "hs": [
            {"id": "letto", "nome": "Letto", "r": [60, 330, 520, 230], "usa": "__riposa__"},
            {"id": "baule", "nome": "Baule", "r": [20, 520, 330, 248], "apri": "__armatura__", "usa": "__armatura__"},
            {"id": "scrivania", "nome": "Tavolo", "r": [560, 300, 420, 220], "usa": "__diario__", "apri": "__diario__"},
            {"id": "porta", "nome": "Porta", "r": [1150, 200, 226, 520], "esce": "approdo"}]}
    if tipo == "taverna":
        return {"walk": [[250, 766], [1150, 766], [980, 560], [420, 560]], "hs": [
            {"id": "bancone", "nome": "Bancone", "r": [0, 300, 420, 460], "parla": "__taverna__"},
            {"id": "tavoli", "nome": "Tavoli", "r": [380, 440, 600, 180], "floor": True, "parla": "__taverna__"},
            {"id": "camino", "nome": "Fuoco", "r": [1000, 280, 376, 400], "usa": "__scalda__"},
            {"id": "giu", "nome": "Esci", "r": GIU, "esce": "approdo"}]}
    if tipo == "arena":
        return {"walk": [[250, 745], [1130, 745], [1020, 530], [360, 530]], "hs": [
            {"id": "porta", "nome": "Ingresso dei lottatori", "r": [1180, 250, 196, 380], "usa": "__sfida__"},
            {"id": "sabbia", "nome": "Terreno di lotta", "r": [330, 545, 720, 190], "floor": True, "usa": "__sfida__"},
            {"id": "giu", "nome": "Esci", "r": GIU, "esce": "approdo"}]}
    if tipo == "sala_capo":
        return {"walk": [[150, 766], [1250, 766], [1080, 600], [350, 600]], "hs": [
            {"id": "trono", "nome": "Trono", "r": [700, 250, 360, 330], "parla": "__missioni__", "usa": "__gerarchia__"},
            {"id": "esci", "nome": "Uscita", "r": [0, 300, 220, 460], "esce": "approdo"}]}

# correzioni per immagine: walk e/o rettangoli dei singoli hotspot (id -> r)
CORREZIONI = json.load(open(os.path.join(os.path.dirname(__file__), "dati", "regni_correzioni.json")))

def scene():
    out = []
    for pre, n0, div, luogo in REGNI:
        for i, tipo in enumerate(STANZE):
            num = n0 + i
            base = f"{num}_{pre}_{tipo}"
            s = schema(tipo)
            c = CORREZIONI.get(base, {})
            if "walk" in c: s["walk"] = c["walk"]
            for h in s["hs"]:
                if h["id"] in c: h["r"] = c[h["id"]]
            s["hs"] = [h for h in s["hs"] if c.get(h["id"], 1) is not None]
            out.append({"id": f"{pre}_{tipo}", "orig": base + ".png", "img": f"sfondo_{pre}_{tipo}.png", "regno": pre,
                        "divinita": div, "tipo": tipo, "nome": NOMI[tipo].format(luogo=luogo), "taglio": c.get("taglio", 148), **s})
    return out

def sovrapponi(src, dst):
    from PIL import Image, ImageDraw
    os.makedirs(dst, exist_ok=True)
    sc = scene()
    for k in range(0, len(sc), 6):
        W, H = 688, 384
        sheet = Image.new("RGB", (W * 3, (H + 20) * 2), "black"); d = ImageDraw.Draw(sheet)
        for i, s in enumerate(sc[k:k + 6]):
            im = Image.open(os.path.join(src, s["orig"])).convert("RGB").resize((W, H))
            dd = ImageDraw.Draw(im)
            f = lambda p: (p[0] / 2, p[1] / 2)
            dd.polygon([f(p) for p in s["walk"]], outline=(0, 255, 255))
            dd.line([(0, s["taglio"] / 2), (W, s["taglio"] / 2)], fill=(255, 0, 0))
            for h in s["hs"]:
                x, y, w, hh = [v / 2 for v in h["r"]]
                col = (255, 220, 0) if "esce" in h else (130, 130, 255) if h.get("floor") else (255, 60, 60)
                dd.rectangle([x, y, x + w, y + hh], outline=col, width=2); dd.text((x + 3, y + 3), h["id"], fill=col)
            x, y = (i % 3) * W, (i // 3) * (H + 20)
            sheet.paste(im, (x, y + 20)); d.text((x + 4, y + 4), s["orig"], fill="yellow")
        sheet.save(os.path.join(dst, f"controllo_{k // 6:02d}.png"))

GUARDA = {
    "alloggio": "Il mio alloggio. Ci dormo, e nel baule tengo le mie cose.",
    "taverna": "La taverna: si beve, si parla, si ascoltano storie.",
    "palazzo": "Il palazzo del signore di questa terra. Lì si ricevono gli incarichi.",
    "campo": "Da questa parte si va al campo d'addestramento.",
    "arena": "Da questa parte si va all'arena.",
    "viaggio": "La strada che porta via da qui, verso le altre terre.",
    "manichini": "Bersagli d'addestramento, segnati da mille colpi.",
    "armi": "Armi e pesi per l'allenamento.",
    "masso": "Porta i segni di chi ci si è allenato prima di me.",
    "terreno": "Il terreno d'addestramento.",
    "letto": "Il mio letto. Niente di comodo, ma ci si dorme.",
    "baule": "Il baule con le mie cose.",
    "scrivania": "Ci scrivo il mio diario.",
    "porta": "La porta.",
    "bancone": "Il bancone. Il taverniere sa tutto di tutti.",
    "tavoli": "Gente ai tavoli, a bere e a parlare.",
    "camino": "Il fuoco scalda le ossa.",
    "sabbia": "Il terreno di lotta.",
    "trono": "Il trono del signore di questa terra.",
    "esci": "L'uscita.",
    "giu": "Si torna indietro.",
}
SCALA = {"approdo": (0.5, 0.85), "campo_addestramento": (0.5, 0.85), "arena": (0.5, 0.85),
         "alloggio": (0.6, 1.0), "taverna": (0.6, 1.0), "sala_capo": (0.6, 1.0)}

def _fondo(walk):
    ys = [p[1] for p in walk]; y = max(ys)
    xs = [p[0] for p in walk if p[1] == y]
    return [round(sum(xs) / len(xs)), y - 15]

def js(path):
    sc = scene()
    per_id = {s["id"]: s for s in sc}
    righe = ["// Generato da strumenti/grafiche/regni.py: NON modificare a mano.",
             "// Scene dei 12 regni (sfondi Arena 30..101). Stesso formato di dati_scene.js.",
             "const REGNI = " + json.dumps({pre: {"divinita": div, "luogo": luogo} for pre, _, div, luogo in REGNI}, ensure_ascii=False) + ";",
             "const SCENE_REGNI = {"]
    for s in sc:
        hs = []
        for h in s["hs"]:
            h = dict(h)
            h.setdefault("guarda", GUARDA.get(h["id"], ""))
            if "esce" in h:
                tipo_dest = h.pop("esce"); dest = per_id[f'{s["regno"]}_{tipo_dest}']
                pos = _fondo(dest["walk"])
                if tipo_dest == "approdo":     # si torna davanti all'edificio da cui si è entrati
                    for hh in dest["hs"]:
                        if hh.get("esce") == s["tipo"]:
                            x, y, w, hgt = hh["r"]; pos = [x + w // 2, y + hgt]
                h["exit"] = {"a": dest["id"], "pos": pos}
            hs.append(h)
        ys = [p[1] for p in s["walk"]]; lo, hi = SCALA[s["tipo"]]
        righe.append(f'  {s["id"]}: ' + json.dumps({"nome": s["nome"], "img": s["img"], "taglio": s["taglio"], "walk": s["walk"],
                     "scala": [min(ys), lo, max(ys), hi], "regno": s["regno"], "tipo": s["tipo"], "hotspot": hs}, ensure_ascii=False) + ",")
    righe.append("};")
    open(path, "w").write("\n".join(righe) + "\n")

def controlla():
    """Segnala gli oggetti coperti per più di metà dai riquadri dell'interfaccia sopra la scena
    (barre in alto a sinistra, calendario in alto a destra): lì il clic apre la scheda."""
    K = 640 / 1376
    hud = [(8, 8, 264, 84), (476, 8, 632, 62)]
    problemi = 0
    for s in scene():
        for h in s["hs"]:
            x, y, w, hh = h["r"]; t = s["taglio"]
            X0, Y0, X1, Y1 = x * K, max(0, (y - t) * K), (x + w) * K, (y + hh - t) * K
            area = (X1 - X0) * (Y1 - Y0)
            cop = sum(max(0, min(X1, c) - max(X0, a)) * max(0, min(Y1, d) - max(Y0, b)) for a, b, c, d in hud)
            if area <= 0 or cop / area > 0.5:
                problemi += 1; print(s["orig"], h["id"], "fuori scena" if area <= 0 else f"coperto {cop / area:.0%}")
    print("nessun problema" if not problemi else f"{problemi} problemi")

if __name__ == "__main__":
    if sys.argv[1] == "--controlla": controlla()
    if sys.argv[1] == "--sovrapponi": sovrapponi(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == "--js": js(sys.argv[2])
