// Saint Seiya: Sacro Imperio — motore avventura grafica (prototipo)
// Schermo logico 640x400: scena 640x288 + pannello comandi 112 px.
// L'interfaccia (HUD, pannello, testi, cursore) è disegnata in uno spazio 320x200
// ingrandito 2x, così resta "a blocchi" come nelle avventure VGA; scena e personaggi
// sono a piena risoluzione 640.
(() => {
"use strict";
const W = 640, H = 400, SH = 288, K = 640 / 1376;     // mondo
const U = 2, UW = W / U, UH = H / U, USH = SH / U;     // interfaccia (320x200, scena 144)
const ALT_RIF = 128;    // altezza in pixel (scala 1.0) del personaggio in posa ferma
const FONT = '8px "Tiny5", monospace';
const cv = document.getElementById("schermo");
const ctx = cv.getContext("2d");
ctx.imageSmoothingEnabled = false;

const COL = {
  oro: "#c9a227", oroChiaro: "#f3d36b", navy: "#0e1020", navy2: "#171a30",
  testo: "#f4e7b2", dim: "#8d86a8", ciano: "#6fd3ff", verde: "#8fe08a", rosso: "#ff5a5a"
};
const VERBI = [["guarda","Guarda"],["parla","Parla"],["usa","Usa"],["prendi","Prendi"],
               ["apri","Apri"],["chiudi","Chiudi"],["spingi","Spingi"],["tira","Tira"]];
const NOMI_VERBO = Object.fromEntries(VERBI);
const DEF = {
  guarda: "Non c'è niente di particolare.", parla: "Non mi risponde.",
  usa: "Non saprei come usarlo.", prendi: "Non mi serve.", apri: "Non si apre.",
  chiudi: "È già chiuso.", spingi: "Non si muove.", tira: "Non si muove."
};
const VERSIONE = "V.0.4.0";        // versione del prototipo avventura (V.maggiore.minore.patch)
// Costumi del protagonista: gruppo di sprite per sesso (assets/personaggi/<gruppo>) e tinte
// runtime per materiale (le tavolozze degli atlanti hanno pelle/metallo/altro).
const COSTUMI = {
  civile: { gruppo: { M: "M_T1_tunica", F: "F_T1_tunica" }, tinte: {} },
  pegaso: { gruppo: { M: "M_T2_bronze", F: "F_T2_bronze" }, tinte: { metallo: "#dfe8f6" } }
};
// Scelte della creazione del personaggio (null = colore originale del disegno)
const COLORI_CAPELLI = [["castano", null], ["nero", "#2a2228"], ["mogano", "#6a3424"], ["biondo", "#d8b050"],
                        ["rosso", "#b04828"], ["bianco", "#d8d8d8"]];
const COLORI_PELLE = [["ambrata", null], ["chiara", "#f0c8a0"], ["olivastra", "#c89060"], ["scura", "#8a5a3a"],
                      ["ebano", "#5a3a28"]];
const TENUTE_ANTEPRIMA = [["T1_tunica", "Tunica"], ["T2_bronze", "Bronze"], ["T3_silver", "Silver"], ["T4_gold", "Gold"],
                          ["T5_surplice_scale", "Surplice"], ["T6_god_robe", "God Robe"], ["T7_divina", "Divina"]];
const POSE_ANTEPRIMA = [["fermo", "Ferma"], ["cammina", "Cammina"], ["attacco", "Pugno"], ["carica", "Cosmo"],
                        ["fronte_cammina", "Di fronte"], ["retro_cammina", "Di schiena"]];
const SALVA_CHIAVE = "ss_proto2";   // nuova chiave: le posizioni del vecchio 320x180 non valgono più

// ---------- stato ----------
const S = {
  scena: null, px: 0, py: 0, verso: 1, vista: "lato", costume: "civile",
  cosmo: 120, cosmoMax: 163, stamina: 80, staminaMax: 100, settimana: 12, anno: 1,
  verbo: null, mouse: { x: 0, y: 0, dentro: false }, hover: null,
  camm: null, camminaT: 0, anim: null, timer: [],
  testo: null, coda: [], fade: { v: 0, dir: 0, cb: null }, banner: { s: "", t: 0 },
  debug: false, caricato: false, occupato: false,
  modo: "carica",            // "carica" | "crea" (creazione personaggio) | "gioco"
  nome: "", aspetto: null    // aspetto: {sesso, capelli, tintaCapelli, tintaPelle, ritratto}
};

// ---------- conversione dati scene ----------
const MONDO = {};
for (const [id, d] of Object.entries(SCENE)) {
  const t = d.taglio || 0;
  const conv = p => [p[0] * K, (p[1] - t) * K];
  MONDO[id] = {
    id, nome: d.nome, img: d.img, taglio: t,
    walk: d.walk.map(conv),
    scala: [(d.scala[0] - t) * K, d.scala[1], (d.scala[2] - t) * K, d.scala[3]],
    hotspot: d.hotspot.map(h => ({
      ...h, rl: [h.r[0] * K, (h.r[1] - t) * K, h.r[2] * K, h.r[3] * K],
      appr: h.approach ? conv(h.approach) : null,
      // la posizione d'arrivo è nella scena di destinazione: si converte con il SUO taglio
      exitL: h.exit ? { a: h.exit.a, pos: [h.exit.pos[0] * K, (h.exit.pos[1] - (SCENE[h.exit.a].taglio || 0)) * K] } : null
    }))
  };
}

// ---------- ricolorazione (stessa regola dello script di anteprima) ----------
function hexRgb(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
function rgbHls(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, l, 0];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6 < 0 ? h / 6 + 1 : h / 6, l, s];
}
function hlsRgb(h, l, s) {
  if (s === 0) return [l, l, l].map(v => Math.round(v * 255));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255));
}
// mappa colore-originale -> colore-nuovo per i materiali con una tinta
function mappaTinte(palette, tinte) {
  const m = new Map();
  for (const [mat, tgt] of Object.entries(tinte)) {
    const cols = palette.filter(p => p.materiale === mat).map(p => hexRgb(p.rgb));
    if (!cols.length) continue;
    const L = cols.map(c => rgbHls(...c)[1]), lm = L.reduce((a, b) => a + b, 0) / L.length;
    const [th, tl, ts] = rgbHls(...hexRgb(tgt));
    cols.forEach((c, i) => m.set(c.join(","), hlsRgb(th, Math.min(0.95, Math.max(0.05, L[i] + (tl - lm) * 0.8)), ts)));
  }
  return m;
}
function ricolora(img, mappa) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  if (!mappa.size) return c;
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const n = mappa.get(p[i] + "," + p[i + 1] + "," + p[i + 2]);
    if (n) { p[i] = n[0]; p[i + 1] = n[1]; p[i + 2] = n[2]; }
  }
  x.putImageData(d, 0, 0); return c;
}

// ---------- caricamento ----------
const IMG = { scene: {}, sprite: {} };
function carica(src) {
  return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(src); i.src = src; });
}
// pose del motore <- nomi delle pose negli atlanti (pipeline strumenti/grafiche/corpi.py)
function posePerNome(frames) {
  const idx = nome => frames.map((f, i) => f.posa === nome ? i : -1).filter(i => i >= 0);
  const serie = pre => frames.map((f, i) => [f.posa, i])
    .filter(([p]) => new RegExp("^" + pre + "_\\d+$").test(p))
    .sort((a, b) => +a[0].split("_").pop() - +b[0].split("_").pop()).map(x => x[1]);
  return {
    fermo: idx("idle"), cammina: serie("cammina"),
    fronte_fermo: idx("fronte_idle"), fronte_cammina: serie("fronte_cammina"),
    retro_fermo: idx("retro_idle"), retro_cammina: serie("retro_cammina"),
    attacco: idx("pugno"), parata: idx("parata"), carica: idx("cosmo"),
    vittoria: idx("vittoria"), ko: idx("a_terra"), colpito: idx("colpito")
  };
}
// vista della testa per un fotogramma: dal nome della posa
const vistaTesta = posa => posa.startsWith("fronte") ? "fronte" : posa.startsWith("retro") ? "retro" : "lato";
const lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const json = url => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.json(); });

// Immagini grezze (caricate una volta); i personaggi ricolorati si ricostruiscono da qui
const RAW = { gruppi: {}, capelli: null, ritratti: null };
async function caricaGruppo(g) {
  if (RAW.gruppi[g]) return RAW.gruppi[g];
  const base = `assets/personaggi/${g}/`, at = await json(base + "atlante.json");
  const imgs = await Promise.all(at.frames.map(async f => ({
    img: await carica(base + f.file), st: f.senza_testa ? await carica(base + f.senza_testa) : null })));
  return (RAW.gruppi[g] = { at, imgs });
}
async function caricaCapelliRitratti() {
  const ac = await json("assets/personaggi/capelli/atlante.json"), imgC = {};
  await Promise.all(ac.stili.flatMap(st => Object.values(st.viste)).map(v => carica("assets/personaggi/capelli/" + v.file).then(i => imgC[v.file] = i)));
  RAW.capelli = { at: ac, imgs: imgC };
  const ar = await json("assets/ritratti/atlante_teste.json"), imgR = {};
  await Promise.all(ar.teste.map(t => carica("assets/ritratti/" + t.file).then(i => imgR[t.id] = i)));
  RAW.ritratti = { at: ar, imgs: imgR };
}
const stiliCapelli = sesso => RAW.capelli.at.stili.filter(s => s.sesso === sesso);
const ritrattiSesso = sesso => RAW.ritratti.at.teste.filter(t => t.id.startsWith("T" + sesso));
// tinte dell'aspetto: pelle per corpo/testa/ritratto, capelli per testa/ritratto
const tintePelle = a => a.tintaPelle ? { pelle: a.tintaPelle } : {};
const tinteCapelli = a => a.tintaCapelli ? { capelli: a.tintaCapelli } : {};

// Teste con capelli per un set: la pelle della testa prende le sfumature della pelle del
// corpo (abbinate per luminosità), così collo e volto hanno lo stesso tono.
function costruisciTeste(palCorpo, mappaCorpo, aspetto) {
  const stile = RAW.capelli.at.stili.find(s => s.id === aspetto.capelli);
  if (!stile) throw new Error("acconciatura sconosciuta: " + aspetto.capelli);
  const tono = c => mappaCorpo.get(c.join(",")) || c;
  const pc = palCorpo.filter(p => p.materiale === "pelle").map(p => tono(hexRgb(p.rgb))).sort((a, b) => lum(a) - lum(b));
  const pt = RAW.capelli.at.palette.filter(p => p.materiale === "pelle").map(p => hexRgb(p.rgb)).sort((a, b) => lum(a) - lum(b));
  const mappa = mappaTinte(RAW.capelli.at.palette, tinteCapelli(aspetto));
  if (pc.length) pt.forEach((c, i) => mappa.set(c.join(","), pc[Math.round(i * (pc.length - 1) / Math.max(1, pt.length - 1))]));
  const teste = {};
  for (const [vista, v] of Object.entries(stile.viste))
    teste[vista] = { img: ricolora(RAW.capelli.imgs[v.file], mappa), w: v.w, h: v.h, collo: v.collo };
  return teste;
}
// Set di sprite pronto da disegnare: gruppo + tinte del costume + aspetto del personaggio
function costruisciSet(g, tinteCostume, aspetto) {
  const { at, imgs } = RAW.gruppi[g];
  const mappa = mappaTinte(at.palette, { ...tinteCostume, ...tintePelle(aspetto) });
  const frames = at.frames.map((f, i) => ({
    img: ricolora(imgs[i].img, mappa), st: imgs[i].st ? ricolora(imgs[i].st, mappa) : null,
    w: f.w, h: f.h, pivot: f.pivot, testa: f.testa, collo: f.collo || null, posa: f.posa }));
  const pose = posePerNome(frames);
  if (!pose.fermo.length) throw new Error(`${g}: manca la posa idle`);
  return { pose, frames, teste: costruisciTeste(at.palette, mappa, aspetto), fattore: ALT_RIF / frames[pose.fermo[0]].h };
}
function costruisciRitratto(aspetto) {
  const t = RAW.ritratti.at.teste.find(x => x.id === aspetto.ritratto) || ritrattiSesso(aspetto.sesso)[0];
  return ricolora(RAW.ritratti.imgs[t.id], mappaTinte(RAW.ritratti.at.palette, { ...tintePelle(aspetto), ...tinteCapelli(aspetto) }));
}
async function costruisciCostumi() {
  for (const [nome, cfg] of Object.entries(COSTUMI)) {
    const g = cfg.gruppo[S.aspetto.sesso];
    await caricaGruppo(g);
    IMG.sprite[nome] = costruisciSet(g, cfg.tinte, S.aspetto);
  }
  IMG.ritratto = costruisciRitratto(S.aspetto);
}
async function caricaTutto() {
  disegnaCaricamento("Caricamento…");
  try { await document.fonts.load(FONT); } catch (e) {}
  const lavori = [caricaCapelliRitratti(), carica("assets/scene/sfondo_creazione_personaggio.png").then(i => IMG.creazione = i)];
  for (const sc of Object.values(MONDO)) lavori.push(carica("assets/scene/" + sc.img).then(i => IMG.scene[sc.id] = i));
  await Promise.all(lavori);
}
function ui() { ctx.setTransform(U, 0, 0, U, 0, 0); }
function mondo() { ctx.setTransform(1, 0, 0, 1, 0, 0); }
function disegnaCaricamento(t) {
  mondo(); ctx.fillStyle = "#05060d"; ctx.fillRect(0, 0, W, H);
  ui(); ctx.font = FONT; ctx.fillStyle = COL.testo; ctx.textBaseline = "top";
  ctx.fillText(t, Math.round((UW - ctx.measureText(t).width) / 2), 96);
}

// ---------- geometria ----------
function inPoly(x, y, P) {
  let d = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
function vicino(x, y, P) {
  if (inPoly(x, y, P)) return [x, y];
  let best = null, bd = 1e9;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    let t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy); t = Math.max(0, Math.min(1, t));
    const qx = a[0] + t * dx, qy = a[1] + t * dy, d = (qx - x) ** 2 + (qy - y) ** 2;
    if (d < bd) { bd = d; best = [qx, qy]; }
  }
  return best;
}
function scalaA(y) {
  const [yf, sf, yn, sn] = S.scena.scala;
  const t = Math.max(0, Math.min(1, (y - yf) / (yn - yf)));
  return sf + t * (sn - sf);
}
function hotspotA(x, y) {
  const L = S.scena.hotspot;
  for (let i = L.length - 1; i >= 0; i--) {
    const h = L[i], [rx, ry, rw, rh] = h.rl;
    if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) {
      if (h.floor && !S.verbo) continue;
      return h;
    }
  }
  return null;
}

// ---------- scene ----------
function entraScena(id, pos, senzaBanner) {
  S.scena = MONDO[id];
  S.px = pos[0]; S.py = pos[1]; S.camm = null; S.hover = null; S.vista = "lato";
  [S.px, S.py] = vicino(S.px, S.py, S.scena.walk);
  if (!senzaBanner) S.banner = { s: S.scena.nome, t: 2.4 };
  salva();
}
function vaiScena(ex) {
  S.occupato = true;
  S.fade = { v: 0, dir: 1, cb: () => { entraScena(ex.a, ex.pos); S.occupato = false; } };
}
function dissolvenza(cb) {
  S.occupato = true;
  S.fade = { v: 0, dir: 1, cb: () => { cb(); S.occupato = false; } };
}

// ---------- salvataggio locale ----------
function salva() {
  try {
    localStorage.setItem(SALVA_CHIAVE, JSON.stringify({ scena: S.scena.id, px: S.px, py: S.py, costume: S.costume,
      cosmo: S.cosmo, stamina: S.stamina, settimana: S.settimana, anno: S.anno, nome: S.nome, aspetto: S.aspetto }));
  } catch (e) {}
}
function leggi() {
  try {
    if (location.search.includes("nuovo")) { localStorage.removeItem(SALVA_CHIAVE); return null; }
    return JSON.parse(localStorage.getItem(SALVA_CHIAVE) || "null");
  } catch (e) { return null; }
}

// ---------- testo / dialoghi ----------
function parla(s, chi) {
  (Array.isArray(s) ? s : [s]).forEach(x => S.coda.push({ s: x, chi: chi || (S.nome || "Cavaliere").toUpperCase() }));
  if (!S.testo) prossimoTesto();
}
function prossimoTesto() {
  const n = S.coda.shift();
  S.testo = n ? { s: n.s, chi: n.chi, t: 0 } : null;
}
function testoClick() {
  const t = S.testo; if (!t) return false;
  const tipo = t.s.length / 45;
  if (t.t < tipo) { t.t = tipo; return true; }
  prossimoTesto(); return true;
}
function dopo(sec, fn) { S.timer.push({ t: sec, fn }); }

// ---------- azioni ----------
const now = () => performance.now() / 1000;
function animazione(tipo, dur) { S.anim = { tipo, fino: now() + dur, t0: now() }; S.vista = "lato"; }

const EFFETTI = {
  __riposa__() {
    parla("Mi stendo sul letto e chiudo gli occhi.");
    dopo(1.6, () => dissolvenza(() => {
      S.stamina = S.staminaMax; S.cosmo = S.cosmoMax; S.settimana++;
      if (S.settimana > 52) { S.settimana = 1; S.anno++; }
      salva();
      parla("Mi sveglio riposato. Cosmo e forze sono al massimo.");
    }));
  },
  __armatura__() {
    if (S.costume === "civile") {
      S.costume = "pegaso"; animazione("carica", 1.4);
      parla(["Apro il baule. Dentro c'è la Pandora Box di Pegaso.", "L'armatura si ricompone su di me. Il Cosmo risponde!"]);
    } else {
      S.costume = "civile";
      parla("Ripongo l'armatura nel baule. Per oggi basta.");
    }
    salva();
  },
  __colpisci__() {
    if (S.stamina < 5) { parla("Sono troppo stanco per allenarmi."); return; }
    S.stamina = Math.max(0, S.stamina - 5); S.cosmo = Math.max(0, S.cosmo - 2);
    S.occupato = true;
    for (let k = 0; k < 3; k++) dopo(k * 0.45, () => animazione("attacco", 0.3));
    dopo(1.45, () => {
      S.occupato = false;
      parla(S.costume === "pegaso" ? "Fulmine di Pegasus! Il manichino è ridotto in pezzi." : "Colpisco il manichino. Non è male, per un principiante.");
    });
  },
  __pesi__() {
    if (S.stamina < 10) { parla("Sono troppo stanco per i pesi."); return; }
    S.stamina -= 10; parla("Sollevo i pesi. Sento i muscoli che bruciano.");
  },
  __carica__() {
    S.occupato = true; animazione("carica", 1.6);
    S.cosmo = Math.min(S.cosmoMax, S.cosmo + 8);
    dopo(1.7, () => { S.occupato = false; parla("Concentro il Cosmo. Lo sento crescere dentro di me."); });
  },
  __scalda__() {
    S.stamina = Math.min(S.staminaMax, S.stamina + 15);
    parla("Mi scaldo davanti al camino. Le forze tornano.");
  },
  __sfida__() {
    S.cosmo = Math.max(0, S.cosmo - 3);
    S.occupato = true;
    for (let k = 0; k < 2; k++) dopo(k * 0.45, () => animazione("attacco", 0.3));
    dopo(1.1, () => { S.occupato = false; parla("Qui si combatte per davvero. Per ora mi alleno a vuoto: gli scontri arriveranno presto."); });
  }
};

function camminaA(x, y, fine) {
  const [tx, ty] = vicino(x, y, S.scena.walk);
  S.camm = { tx, ty, fine: fine || null };
  if (Math.abs(tx - S.px) > 0.5) S.verso = tx >= S.px ? 1 : -1;
}
function puntoApproccio(h) {
  if (h.appr) return h.appr;
  const [x, y, w, hh] = h.rl;
  return [x + w / 2, y + hh];
}
function guardaVerso(h) { const [x, , w] = h.rl; S.verso = (x + w / 2) >= S.px ? 1 : -1; S.vista = "lato"; }
function eseguiVerbo(h, v) {
  if (v === "guarda") { guardaVerso(h); parla(h.guarda || DEF.guarda); return; }
  const [ax, ay] = puntoApproccio(h);
  camminaA(ax, ay, () => azione(h, v));
}
function azione(h, v) {
  guardaVerso(h);
  if (h.exitL && ["vai", "apri", "spingi", "usa"].includes(v)) { vaiScena(h.exitL); return; }
  const r = h[v];
  if (typeof r === "string" && r.startsWith("__")) { EFFETTI[r](); return; }
  parla(r || DEF[v]);
}

// ---------- input ----------
// pannello in coordinate interfaccia (320x200); la scena finisce a USH = 144
const PANNELLO = {
  verbi: VERBI.map((v, i) => ({ id: v[0], nome: v[1], x: 8 + Math.floor(i / 4) * 50, y: USH + 4 + (i % 4) * 13, w: 48, h: 12 }))
};
function posMouse(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
const dentro = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
cv.addEventListener("contextmenu", e => e.preventDefault());
cv.addEventListener("pointermove", e => { const p = posMouse(e); S.mouse = { x: p.x, y: p.y, dentro: true }; });
cv.addEventListener("pointerleave", () => { S.mouse.dentro = false; });
cv.addEventListener("pointerdown", e => {
  e.preventDefault();
  if (!S.caricato) return;
  const p = posMouse(e); S.mouse = { x: p.x, y: p.y, dentro: true };
  if (S.modo === "crea") { if (e.button === 0) creaClick(p.x / U, p.y / U); return; }
  if (S.modo !== "gioco") return;
  if (e.button === 2) { S.verbo = null; return; }
  if (S.fade.dir !== 0) return;
  if (S.debug) console.log("click sorgente", Math.round(p.x / K), Math.round(p.y / K + S.scena.taglio), "| mondo", p.x.toFixed(1), p.y.toFixed(1));
  if (testoClick()) return;
  if (S.occupato) return;
  if (p.y < SH) {
    const h = hotspotA(p.x, p.y);
    if (h) { const v = S.verbo || (h.exitL ? "vai" : "guarda"); S.verbo = null; eseguiVerbo(h, v); }
    else { S.verbo = null; camminaA(p.x, p.y); }
  } else {
    const ux = p.x / U, uy = p.y / U;
    for (const b of PANNELLO.verbi) if (dentro(b, ux, uy)) { S.verbo = S.verbo === b.id ? null : b.id; return; }
  }
});
addEventListener("keydown", e => {
  if (S.modo !== "gioco" || document.activeElement === inputNome) return;
  if (e.key === "d" || e.key === "D") S.debug = !S.debug;
  if (e.key === "c" || e.key === "C") apriCreazione();          // C = cambia aspetto
});

function adattaSchermo() {
  const iw = innerWidth, ih = innerHeight;
  let s = Math.floor(Math.min(iw / W, ih / H));
  if (s < 1) s = Math.min(iw / W, ih / H); // schermi più piccoli di 640x400: scala frazionaria
  cv.style.width = Math.round(W * s) + "px"; cv.style.height = Math.round(H * s) + "px";
}
addEventListener("resize", adattaSchermo); adattaSchermo();

// ---------- aggiornamento ----------
function seq(set, nome, ripiego) {
  const L = set.pose[nome];
  return L && L.length ? L : set.pose[ripiego];
}
function cicloCammina(set, nome) {
  const c = seq(set, nome, "cammina");
  if (c.length >= 3) return c;
  const f = set.pose.fermo[0];                     // 1-2 fotogrammi: alterna con la posa ferma
  return c.length === 2 ? [f, c[0], f, c[1]] : [f, c[0]];
}
function frameCorrente() {
  const set = IMG.sprite[S.costume], t = now();
  if (S.anim && t < S.anim.fino) {
    const L = seq(set, S.anim.tipo, "fermo");
    return set.frames[L[Math.floor((t - S.anim.t0) * 6) % L.length]];
  }
  if (S.camm) {
    const c = cicloCammina(set, S.vista === "lato" ? "cammina" : S.vista + "_cammina");
    return set.frames[c[Math.floor(S.camminaT * 8) % c.length]];
  }
  return set.frames[seq(set, S.vista === "lato" ? "fermo" : S.vista + "_fermo", "fermo")[0]];
}
function aggiorna(dt) {
  if (S.fade.dir !== 0) {
    S.fade.v += S.fade.dir * dt * 4.2;
    if (S.fade.dir > 0 && S.fade.v >= 1) { S.fade.v = 1; const cb = S.fade.cb; S.fade.dir = -1; S.fade.cb = null; if (cb) cb(); }
    else if (S.fade.dir < 0 && S.fade.v <= 0) { S.fade.v = 0; S.fade.dir = 0; }
  }
  for (let i = S.timer.length - 1; i >= 0; i--) { S.timer[i].t -= dt; if (S.timer[i].t <= 0) { const f = S.timer[i].fn; S.timer.splice(i, 1); f(); } }
  if (S.camm) {
    const sc = scalaA(S.py), v = Math.max(68, 170 * sc), c = S.camm;
    const dx = c.tx - S.px, dy = c.ty - S.py, d = Math.hypot(dx, dy), passo = v * dt;
    S.camminaT += dt;
    // vista: di fronte se scende verso lo schermo, di schiena se sale, altrimenti di lato
    if (d > 1) S.vista = Math.abs(dy) > Math.abs(dx) * 1.2 ? (dy > 0 ? "fronte" : "retro") : "lato";
    if (d <= passo) { S.px = c.tx; S.py = c.ty; S.camm = null; S.camminaT = 0; if (c.fine) c.fine(); }
    else { S.px += dx / d * passo; S.py += dy / d * passo; if (Math.abs(dx) > 0.3) S.verso = dx >= 0 ? 1 : -1; }
  }
  if (S.testo) {
    S.testo.t += dt;
    const tipo = S.testo.s.length / 45, tot = tipo + 1.1 + S.testo.s.length * 0.03;
    if (S.testo.t > tot) prossimoTesto();
  }
  if (S.banner.t > 0) S.banner.t -= dt;
  S.hover = null;
  if (S.mouse.dentro && S.mouse.y < SH && !S.occupato && S.fade.dir === 0) S.hover = hotspotA(S.mouse.x, S.mouse.y);
}

// ---------- disegno: mondo ----------
function disegnaScena() {
  const img = IMG.scene[S.scena.id], sy = S.scena.taglio * img.height / 768;
  ctx.drawImage(img, 0, sy, img.width, SH * img.width / W, 0, 0, W, SH);
}
// disegna un fotogramma con i piedi in (x, y), scala s (già moltiplicata per set.fattore)
function disegnaFigura(set, f, x, y, s, verso) {
  const dw = Math.round(f.w * s), dh = Math.round(f.h * s);
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(verso, 1);
  const x0 = -Math.round(f.pivot[0] * s), y0 = -dh;
  const t = f.collo && f.st && set.teste[vistaTesta(f.posa)];
  if (t) {
    // corpo senza testa + testa con capelli agganciata al collo (1 px sotto, per coprire la giuntura)
    ctx.drawImage(f.st, x0, y0, dw, dh);
    ctx.drawImage(t.img, x0 + Math.round((f.collo[0] - t.collo[0]) * s), y0 + Math.round((f.collo[1] + 1 - t.collo[1]) * s),
                  Math.round(t.w * s), Math.round(t.h * s));
  } else {
    ctx.drawImage(f.img, x0, y0, dw, dh);
  }
  ctx.restore();
}
function ombra(x, y, sc) {
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), ALT_RIF * 0.15 * sc + 3, ALT_RIF * 0.035 * sc + 1, 0, 0, 7); ctx.fill();
}
function disegnaSprite() {
  const set = IMG.sprite[S.costume], sc = scalaA(S.py);
  ombra(S.px, S.py, sc);
  disegnaFigura(set, frameCorrente(), S.px, S.py, sc * set.fattore, S.verso);
}
function disegnaDebug() {
  ctx.strokeStyle = "#00ffff"; ctx.lineWidth = 1; ctx.beginPath();
  S.scena.walk.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
  for (const h of S.scena.hotspot) {
    ctx.strokeStyle = h.exitL ? "#ffdd00" : (h.floor ? "#8888ff" : "#ff3030"); ctx.strokeRect(h.rl[0] + .5, h.rl[1] + .5, h.rl[2], h.rl[3]);
  }
}

// ---------- disegno: interfaccia (spazio 320x200) ----------
function box(x, y, w, h, fill) {
  ctx.fillStyle = fill || COL.navy; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = COL.oro;
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
}
function testo(s, x, y, col) { ctx.fillStyle = col || COL.testo; ctx.fillText(s, Math.round(x), Math.round(y)); }
function righe(s, maxw) {
  const out = []; let cur = "";
  for (const w of s.split(" ")) {
    const prova = cur ? cur + " " + w : w;
    if (ctx.measureText(prova).width <= maxw) cur = prova; else { if (cur) out.push(cur); cur = w; }
  }
  if (cur) out.push(cur); return out;
}
function barra(x, y, w, h, frac, c1, c2) {
  ctx.fillStyle = "#07080f"; ctx.fillRect(x, y, w, h);
  const n = Math.floor(w / 6), pieni = Math.round(n * Math.max(0, Math.min(1, frac)));
  for (let i = 0; i < n; i++) { ctx.fillStyle = i < pieni ? (i < n / 2 ? c1 : c2) : "#1b1d33"; ctx.fillRect(x + 1 + i * 6, y + 1, 5, h - 2); }
}
function disegnaHUD() {
  box(4, 4, 128, 27);
  testo("COSMO", 9, 7, COL.ciano); barra(46, 7, 80, 7, S.cosmo / S.cosmoMax, "#6a5acd", "#b9b4f2");
  testo("STAMINA", 9, 18, COL.verde); barra(46, 18, 80, 7, S.stamina / S.staminaMax, "#3da35d", "#a6e68a");
  box(238, 4, 78, 27);
  ctx.fillStyle = COL.ciano; ctx.fillRect(245, 11, 12, 2); ctx.fillRect(246, 14, 10, 1);
  for (let i = 0; i < 4; i++) ctx.fillRect(247 + i * 3, 15, 2, 9);
  ctx.fillRect(245, 24, 12, 2);
  testo("SETT. " + S.settimana, 263, 8, COL.testo); testo("ANNO " + S.anno, 263, 18, COL.dim);
}
function disegnaPannello() {
  const Y = USH;                                   // il pannello occupa le righe 144..199
  ctx.fillStyle = COL.navy; ctx.fillRect(0, Y, UW, UH - Y);
  ctx.fillStyle = COL.oro; ctx.fillRect(0, Y, UW, 1);
  const ux = S.mouse.x / U, uy = S.mouse.y / U;
  for (const b of PANNELLO.verbi) {
    const sel = S.verbo === b.id, ov = S.mouse.dentro && dentro(b, ux, uy);
    ctx.fillStyle = sel ? "#3a3016" : COL.navy2; ctx.fillRect(b.x, b.y, b.w, b.h);
    testo(b.nome, b.x + 4, b.y + 3, sel || ov ? COL.oroChiaro : COL.testo);
  }
  // finestra dialogo: intestazione + 5 righe
  box(110, Y + 2, 124, 54);
  let intest = "", corpo = "", col = COL.dim;
  if (S.testo) {
    intest = S.testo.chi + ":"; col = COL.oroChiaro;
    corpo = S.testo.s.slice(0, Math.floor(S.testo.t * 45));
  } else {
    const h = S.hover;
    if (S.verbo) intest = NOMI_VERBO[S.verbo] + (h ? " " + h.nome : "");
    else if (h) intest = (h.exitL ? "Vai a " : "Guarda ") + h.nome;
    col = COL.ciano;
  }
  testo(intest, 115, Y + 5, col);
  if (corpo) righe(corpo, 114).slice(0, 5).forEach((r, i) => testo(r, 115, Y + 14 + i * 8, COL.testo));
  // inventario
  box(240, Y + 2, 76, 54);
  testo("INVENTARIO", 252, Y + 5, COL.dim);
  for (let i = 0; i < 2; i++) { ctx.fillStyle = COL.navy2; ctx.fillRect(246 + i * 28, Y + 18, 24, 24); testo("+", 256 + i * 28, Y + 26, "#3b3a5a"); }
  ctx.fillStyle = COL.oro;
  ctx.fillRect(303, Y + 21, 7, 2); ctx.fillRect(304, Y + 19, 5, 2); ctx.fillRect(305, Y + 17, 3, 2);
  ctx.fillRect(303, Y + 37, 7, 2); ctx.fillRect(304, Y + 39, 5, 2); ctx.fillRect(305, Y + 41, 3, 2);
}
function disegnaCursore() {
  if (!S.mouse.dentro || S.fade.dir !== 0) return;
  const x = Math.round(S.mouse.x / U), y = Math.round(S.mouse.y / U);
  ctx.fillStyle = S.hover ? COL.oroChiaro : COL.rosso;
  ctx.fillRect(x - 4, y, 3, 1); ctx.fillRect(x + 2, y, 3, 1); ctx.fillRect(x, y - 4, 1, 3); ctx.fillRect(x, y + 2, 1, 3);
  ctx.fillRect(x, y, 1, 1);
}
function disegna() {
  mondo();
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  disegnaScena();
  disegnaSprite();
  if (S.debug) disegnaDebug();
  ui();
  ctx.font = FONT; ctx.textBaseline = "top";
  disegnaHUD();
  if (S.banner.t > 0) {
    ctx.globalAlpha = Math.min(1, S.banner.t * 2);
    const w = ctx.measureText(S.banner.s).width + 12; box(Math.round((UW - w) / 2), 36, Math.round(w), 13);
    testo(S.banner.s, (UW - w) / 2 + 6, 40, COL.oroChiaro); ctx.globalAlpha = 1;
  }
  if (S.debug) testo(`src ${Math.round(S.mouse.x / K)},${Math.round(S.mouse.y / K + S.scena.taglio)}  [D=debug]`, 140, USH - 10, "#ffffff");
  disegnaPannello();
  ctx.fillStyle = COL.oro; ctx.fillRect(0, 0, UW, 1); ctx.fillRect(0, UH - 1, UW, 1); ctx.fillRect(0, 0, 1, UH); ctx.fillRect(UW - 1, 0, 1, UH);
  if (S.fade.v > 0) { ctx.fillStyle = `rgba(0,0,0,${S.fade.v})`; ctx.fillRect(0, 0, UW, UH); }
  disegnaCursore();
}

// ---------- creazione del personaggio ----------
// Schermo intero: sfondo della stanza (640x357), ritratto nello specchio a sinistra,
// anteprima animata sul cerchio, pannello delle scelte a destra (spazio interfaccia).
const CR = {
  sesso: "M", stile: 0, capelli: 0, pelle: 0, ritratto: 0, tenuta: 0, posa: 0,
  set: null, ritrattoImg: null, inAttesa: false, errore: "", t0: 0, bottoni: [], turno: 0
};
const SPECCHIO = { x: 56, y: 128, w: 64, h: 150 };      // cornice dello specchio nello sfondo (mondo)
const PIEDI = { x: 330, y: 318 };                         // centro del cerchio, dove sta l'anteprima
const NOME_MAX = 14;
function aspettoDaScelte() {
  const st = stiliCapelli(CR.sesso), rt = ritrattiSesso(CR.sesso);
  return { sesso: CR.sesso, capelli: st[CR.stile % st.length].id,
           tintaCapelli: COLORI_CAPELLI[CR.capelli][1], tintaPelle: COLORI_PELLE[CR.pelle][1],
           ritratto: rt[CR.ritratto % rt.length].id };
}
// ricostruisce anteprima e ritratto; carica il gruppo dell'armatura se serve
async function aggiornaAnteprima() {
  const a = aspettoDaScelte(), g = CR.sesso + "_" + TENUTE_ANTEPRIMA[CR.tenuta][0];
  const turno = ++CR.turno;
  CR.inAttesa = true;
  try {
    await caricaGruppo(g);
    if (turno !== CR.turno) return;          // nel frattempo è cambiata la scelta: vale l'ultima
    CR.set = costruisciSet(g, {}, a);
    CR.ritrattoImg = costruisciRitratto(a);
    CR.errore = "";
  } catch (e) { CR.errore = "Errore: " + e.message; console.error(e); }
  finally { if (turno === CR.turno) CR.inAttesa = false; }
}
function apriCreazione() {
  if (S.aspetto) {                                         // ripropone le scelte già fatte
    const a = S.aspetto;
    CR.sesso = a.sesso;
    CR.stile = Math.max(0, stiliCapelli(a.sesso).findIndex(x => x.id === a.capelli));
    CR.capelli = Math.max(0, COLORI_CAPELLI.findIndex(x => x[1] === a.tintaCapelli));
    CR.pelle = Math.max(0, COLORI_PELLE.findIndex(x => x[1] === a.tintaPelle));
    CR.ritratto = Math.max(0, ritrattiSesso(a.sesso).findIndex(x => x.id === a.ritratto));
  }
  S.modo = "crea"; CR.t0 = now();
  aggiornaAnteprima();
}
const giro = (v, n, d) => (v + d + n) % n;
const AZIONI_CR = {
  sesso: d => { CR.sesso = CR.sesso === "M" ? "F" : "M"; CR.stile = 0; CR.ritratto = 0; },
  stile: d => { CR.stile = giro(CR.stile, stiliCapelli(CR.sesso).length, d); },
  ritratto: d => { CR.ritratto = giro(CR.ritratto, ritrattiSesso(CR.sesso).length, d); },
  tenuta: d => { CR.tenuta = giro(CR.tenuta, TENUTE_ANTEPRIMA.length, d); },
  posa: d => { CR.posa = giro(CR.posa, POSE_ANTEPRIMA.length, d); CR.t0 = now(); }
};
async function confermaCreazione() {
  if (CR.inAttesa) return;
  if (!S.nome.trim()) { CR.errore = "Scegli un nome."; focusNome(); return; }
  S.nome = S.nome.trim();
  S.aspetto = aspettoDaScelte();
  CR.inAttesa = true;
  try { await costruisciCostumi(); } catch (e) { CR.errore = "Errore: " + e.message; CR.inAttesa = false; return; }
  CR.inAttesa = false;
  inputNome.blur();
  S.modo = "gioco";
  if (!S.scena) {
    const t = SCENE[PARTENZA.scena].taglio || 0;
    entraScena(PARTENZA.scena, [PARTENZA.pos[0] * K, (PARTENZA.pos[1] - t) * K]);
    parla("La piazza del Grande Tempio. Qui comincia il mio addestramento.");
  } else entraScena(S.scena.id, [S.px, S.py], true);
}
// nome: un campo di testo nascosto porta la tastiera anche su telefono
const inputNome = document.createElement("input");
Object.assign(inputNome, { type: "text", maxLength: NOME_MAX, autocomplete: "off", spellcheck: false });
Object.assign(inputNome.style, { position: "fixed", left: "-200px", top: "0", opacity: "0", width: "10px" });
document.body.appendChild(inputNome);
inputNome.addEventListener("input", () => { S.nome = inputNome.value.replace(/[^\p{L}\p{N} '\-]/gu, "").slice(0, NOME_MAX); inputNome.value = S.nome; });
inputNome.addEventListener("keydown", e => { if (e.key === "Enter") confermaCreazione(); });
function focusNome() { inputNome.value = S.nome; inputNome.focus(); }

function creaClick(ux, uy) {
  for (const b of CR.bottoni) if (dentro(b, ux, uy)) { b.fai(); return; }
  inputNome.blur();
}
// pannello: righe con etichetta e frecce, campioni di colore, pulsante
function rigaScelta(y, etichetta, valore, chiave) {
  testo(etichetta, 210, y + 2, COL.dim);
  const xa = 246, xb = 306;
  for (const [x, d, s] of [[xa, -1, "<"], [xb, 1, ">"]]) {
    const b = { x, y, w: 9, h: 11, fai: () => { AZIONI_CR[chiave](d); aggiornaAnteprima(); } };
    CR.bottoni.push(b);
    const ov = S.mouse.dentro && dentro(b, S.mouse.x / U, S.mouse.y / U);
    ctx.fillStyle = ov ? "#3a3016" : COL.navy2; ctx.fillRect(b.x, b.y, b.w, b.h);
    testo(s, x + 2, y + 2, ov ? COL.oroChiaro : COL.testo);
  }
  const v = valore.length > 10 ? valore.slice(0, 10) : valore;
  testo(v, Math.round(xa + 9 + (xb - xa - 9 - ctx.measureText(v).width) / 2), y + 2, COL.testo);
}
function rigaColori(y, etichetta, lista, sel, imposta, ripiego) {
  testo(etichetta, 210, y + 2, COL.dim);
  lista.forEach(([nome, c], i) => {
    const b = { x: 246 + i * 11, y, w: 9, h: 9, fai: () => { imposta(i); aggiornaAnteprima(); } };
    CR.bottoni.push(b);
    ctx.fillStyle = i === sel ? COL.oroChiaro : "#05060d"; ctx.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
    ctx.fillStyle = c || ripiego; ctx.fillRect(b.x, b.y, b.w, b.h);
  });
  testo(lista[sel][0], 246, y + 11, COL.dim);
}
function disegnaCreazione() {
  const t = now();
  mondo();
  ctx.fillStyle = "#05060d"; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(IMG.creazione, 0, 0, W, IMG.creazione.height);
  ctx.fillStyle = "rgba(5,6,13,.35)"; ctx.fillRect(0, 0, W, H);
  // ritratto nello specchio
  if (CR.ritrattoImg) {
    const r = CR.ritrattoImg, s = 2;                       // ritratti larghi al massimo ~33 px
    const x = SPECCHIO.x + Math.round((SPECCHIO.w - r.width * s) / 2), y = SPECCHIO.y + 18;
    ctx.fillStyle = "rgba(20,14,30,.75)"; ctx.fillRect(x - 3, y - 3, r.width * s + 6, r.height * s + 6);
    ctx.drawImage(r, x, y, r.width * s, r.height * s);
  }
  // anteprima animata
  if (CR.set) {
    const [nome] = POSE_ANTEPRIMA[CR.posa];
    const L = nome === "fermo" ? CR.set.pose.fermo : (nome.endsWith("cammina") ? cicloCammina(CR.set, nome) : seq(CR.set, nome, "fermo"));
    const f = CR.set.frames[L[Math.floor((t - CR.t0) * (nome.endsWith("cammina") ? 8 : 3)) % L.length]];
    ombra(PIEDI.x, PIEDI.y, 1);
    disegnaFigura(CR.set, f, PIEDI.x, PIEDI.y, CR.set.fattore, 1);
  }
  // pannello
  ui(); ctx.font = FONT; ctx.textBaseline = "top";
  CR.bottoni = [];
  box(70, 4, 180, 15);
  const tit = "CREAZIONE DEL CAVALIERE";
  testo(tit, Math.round(160 - ctx.measureText(tit).width / 2), 8, COL.oroChiaro);
  box(204, 24, 112, 172);
  // nome
  testo("Nome", 210, 30, COL.dim);
  const bn = { x: 210, y: 39, w: 100, h: 12, fai: focusNome };
  CR.bottoni.push(bn);
  const attivo = document.activeElement === inputNome;
  ctx.fillStyle = attivo ? "#231d3a" : COL.navy2; ctx.fillRect(bn.x, bn.y, bn.w, bn.h);
  testo(S.nome + (attivo && Math.floor(t * 2) % 2 ? "_" : ""), 213, 41, S.nome ? COL.testo : COL.dim);
  if (!S.nome && !attivo) testo("clicca e scrivi", 213, 41, COL.dim);
  const st = stiliCapelli(CR.sesso), rt = ritrattiSesso(CR.sesso);
  rigaScelta(56, "Sesso", CR.sesso === "M" ? "Uomo" : "Donna", "sesso");
  rigaScelta(70, "Capelli", st[CR.stile % st.length].id.slice(2).replace(/_/g, " "), "stile");
  rigaColori(84, "Colore", COLORI_CAPELLI, CR.capelli, i => CR.capelli = i, "#3a1c14");
  rigaColori(104, "Pelle", COLORI_PELLE, CR.pelle, i => CR.pelle = i, "#c8774f");
  rigaScelta(124, "Volto", `${CR.ritratto % rt.length + 1} di ${rt.length}`, "ritratto");
  ctx.fillStyle = COL.oro; ctx.fillRect(210, 139, 100, 1);
  testo("Anteprima", 210, 142, COL.dim);
  rigaScelta(152, "Armatura", TENUTE_ANTEPRIMA[CR.tenuta][1], "tenuta");
  rigaScelta(165, "Posa", POSE_ANTEPRIMA[CR.posa][1], "posa");
  const bi = { x: 226, y: 180, w: 68, h: 13, fai: confermaCreazione };
  CR.bottoni.push(bi);
  const ov = S.mouse.dentro && dentro(bi, S.mouse.x / U, S.mouse.y / U);
  box(bi.x, bi.y, bi.w, bi.h, ov ? "#3a3016" : COL.navy2);
  const lab = S.scena ? "CONFERMA" : "INIZIA";
  testo(lab, Math.round(bi.x + (bi.w - ctx.measureText(lab).width) / 2), bi.y + 3, COL.oroChiaro);
  if (CR.errore) testo(CR.errore, 8, 186, COL.rosso);
  else if (CR.inAttesa) testo("Preparo l'anteprima…", 8, 186, COL.dim);
  testo(VERSIONE, 8, 4, COL.dim);
  ctx.fillStyle = COL.oro; ctx.fillRect(0, 0, UW, 1); ctx.fillRect(0, UH - 1, UW, 1); ctx.fillRect(0, 0, 1, UH); ctx.fillRect(UW - 1, 0, 1, UH);
  disegnaCursore();
}

// ---------- avvio ----------
let ultimo = 0;
function ciclo(t) {
  const dt = Math.min(0.05, (t - ultimo) / 1000 || 0); ultimo = t;
  if (S.modo === "crea") disegnaCreazione();
  else { aggiorna(dt); disegna(); }
  requestAnimationFrame(ciclo);
}
caricaTutto().then(async () => {
  const s = leggi();
  if (s) Object.assign(S, { costume: COSTUMI[s.costume] ? s.costume : "civile", cosmo: s.cosmo, stamina: s.stamina,
                            settimana: s.settimana, anno: s.anno, nome: s.nome || "", aspetto: s.aspetto || null });
  const valido = S.aspetto && stiliCapelli(S.aspetto.sesso).some(x => x.id === S.aspetto.capelli);
  if (valido) {
    await costruisciCostumi();
    S.modo = "gioco";
    if (s && MONDO[s.scena]) entraScena(s.scena, [s.px, s.py]);
    else { const t = SCENE[PARTENZA.scena].taglio || 0; entraScena(PARTENZA.scena, [PARTENZA.pos[0] * K, (PARTENZA.pos[1] - t) * K]); }
  } else {
    // nessun personaggio: creazione; la partita salvata (se c'è) riprende dopo la conferma
    if (s && MONDO[s.scena]) { S.scena = MONDO[s.scena]; S.px = s.px; S.py = s.py; }
    apriCreazione();
  }
  S.caricato = true; requestAnimationFrame(ciclo);
}).catch(e => { disegnaCaricamento("Errore di caricamento: " + e); console.error(e); });

// hook per i test automatici
window.__gioco = { S, MONDO, K, IMG, CR, RAW, vaiScena, entraScena, apriCreazione, confermaCreazione };
})();
