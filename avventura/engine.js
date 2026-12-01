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
const VERSIONE = "V.0.12.0";        // versione del prototipo avventura (V.maggiore.minore.patch)
// Costumi del protagonista: gruppo di sprite per sesso (assets/personaggi/<gruppo>) e tinte
// runtime per materiale (le tavolozze degli atlanti hanno pelle/metallo/altro).
const COSTUMI = {
  civile: { gruppo: { M: "M_T1_tunica", F: "F_T1_tunica" }, tinte: {} },
  // senza server: Bronze bianco-azzurro (Pegaso); con il gioco vero: l'armatura del personaggio
  armatura: { gruppo: { M: "M_T2_bronze", F: "F_T2_bronze" }, tinte: { metallo: "#dfe8f6" } }
};
// Armatura del gioco (divinità + fazione) -> sagoma dei disegni e colore del metallo
function tenutaDaArmatura(a) {
  const f = (a.faction || "").toLowerCase(), d = a.divinity || "";
  if (/divinit|olimpo|cloth di athena|angel/.test(f) || d === "Zeus" && /^zeus$/.test(f)) return "T7_divina";
  if (["Hades", "Nettuno", "Black Saint", "Eris", "Lucifero"].includes(d)) return "T5_surplice_scale";
  if (d === "Odino") return "T6_god_robe";
  if (/gold|re celeste|titano|corona|guardia divina|1° grado|2° grado/.test(f)) return "T4_gold";
  if (/silver|satellite|strega|élite|leader|3° grado|comandante/.test(f)) return "T3_silver";
  return "T2_bronze";
}
const TINTA_DIVINITA = { Hades: "#3a3448", Nettuno: "#d8b048", "Black Saint": "#2c2a34", Odino: "#6878a0",
  Apollo: "#f0c860", Artemide: "#dde4f2", Ares: "#a8402e", Crono: "#6a5444", Saturno: "#7a6a9e",
  Eris: "#6a5878", Lucifero: "#5a1e2c", Zeus: "#f4f0e0" };
const TINTA_ATHENA = { T2_bronze: "#c8915a", T3_silver: "#d4dbe4", T4_gold: "#e2b33c", T7_divina: "#ecd060" };
function tintaDaArmatura(a, tenuta) {
  return a.divinity === "Athena" ? (TINTA_ATHENA[tenuta] || TINTA_ATHENA.T2_bronze) : (TINTA_DIVINITA[a.divinity] || null);
}
function impostaArmatura(a) {
  const t = tenutaDaArmatura(a), c = tintaDaArmatura(a, t);
  COSTUMI.armatura = { gruppo: { M: "M_" + t, F: "F_" + t }, tinte: c ? { metallo: c } : {} };
}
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
  nome: "", aspetto: null,   // aspetto: {sesso, capelli, tintaCapelli, tintaPelle, ritratto}
  pgId: null, pg: null       // personaggio del gioco vero (API /characters), se il server c'è
};

// ---------- conversione dati scene ----------
// le scene dei 12 regni (dati_regni.js, generato da strumenti/grafiche/regni.py) si aggiungono al Santuario
if (typeof SCENE_REGNI !== "undefined") Object.assign(SCENE, SCENE_REGNI);
const MONDO = {};
for (const [id, d] of Object.entries(SCENE)) {
  const t = d.taglio || 0;
  const conv = p => [p[0] * K, (p[1] - t) * K];
  MONDO[id] = {
    id, nome: d.nome, img: d.img, taglio: t, regno: d.regno || null, tipo: d.tipo || null,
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
  // all'avvio solo il Santuario: le scene dei regni si caricano quando ci si entra (caricaScena)
  for (const sc of Object.values(MONDO)) if (!sc.regno) lavori.push(carica("assets/scene/" + sc.img).then(i => IMG.scene[sc.id] = i));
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
  const c = typeof comparsaA === "function" && comparsaA(x, y);
  if (c) return c;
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
// il regno del personaggio: quello della divinità della sua armatura (null = Santuario di Atena)
function regnoPG() {
  const d = S.pg && S.pg.armor && S.pg.armor.divinity;
  if (typeof REGNI === "undefined" || !d) return null;
  return Object.keys(REGNI).find(k => REGNI[k].divinita === d) || null;
}
// il punto d'arrivo in fondo all'area camminabile di una scena (coordinate del mondo)
function arrivoScena(id) {
  const w = MONDO[id].walk, y = Math.max(...w.map(p => p[1])), xs = w.filter(p => p[1] === y).map(p => p[0]);
  return [xs.reduce((a, b) => a + b, 0) / xs.length, y - 8];
}
// la scena di "casa": il villaggio del proprio regno, o la piazza del Grande Tempio
function scenaCasa() { const r = regnoPG(); return r ? r + "_approdo" : PARTENZA.scena; }
// l'arena dove si combatte: quella del regno in cui ci si trova, o del proprio, o del Santuario
function scenaArena() { const r = S.scena && S.scena.regno || regnoPG(); return r ? r + "_arena" : "arena"; }
function entraScena(id, pos, senzaBanner) {
  if (MONDO[id].regno) caricaScena(id);
  S.scena = MONDO[id];
  COMP.lista = []; COMP.scena = id; popolaScena();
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
      cosmo: S.cosmo, stamina: S.stamina, settimana: S.settimana, anno: S.anno, nome: S.nome, aspetto: S.aspetto,
      pgId: S.pgId, visita: S.visita || false }));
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
    if (S.pg) { parla("Mi stendo un po' sul letto. Il tempo, qui, scorre con l'allenamento."); return; }
    parla("Mi stendo sul letto e chiudo gli occhi.");
    dopo(1.6, () => dissolvenza(() => {
      S.stamina = S.staminaMax; S.cosmo = S.cosmoMax; S.settimana++;
      if (S.settimana > 52) { S.settimana = 1; S.anno++; }
      salva();
      parla("Mi sveglio riposato. Cosmo e forze sono al massimo.");
    }));
  },
  __armatura__() {
    if (S.pg && !S.pg.is_knight) {
      parla(`Il baule è vuoto. L'armatura ${S.pg.armor_name} sarà mia solo dopo la Prova Finale.`); return;
    }
    if (S.costume === "civile") {
      S.costume = "armatura"; animazione("carica", 1.4);
      parla(S.pg ? [`Apro il baule. Dentro c'è la Pandora Box: ${S.pg.armor_name}.`, "L'armatura si ricompone su di me. Il Cosmo risponde!"]
                 : ["Apro il baule. Dentro c'è la Pandora Box di Pegaso.", "L'armatura si ricompone su di me. Il Cosmo risponde!"]);
    } else {
      S.costume = "civile";
      parla("Ripongo l'armatura nel baule. Per oggi basta.");
    }
    salva();
  },
  __colpisci__() {
    if (S.pg) { EFFETTI.__allenamento__(); return; }
    if (S.stamina < 5) { parla("Sono troppo stanco per allenarmi."); return; }
    S.stamina = Math.max(0, S.stamina - 5); S.cosmo = Math.max(0, S.cosmo - 2);
    S.occupato = true;
    for (let k = 0; k < 3; k++) dopo(k * 0.45, () => animazione("attacco", 0.3));
    dopo(1.45, () => {
      S.occupato = false;
      parla(S.costume === "armatura" ? "Fulmine di Pegasus! Il manichino è ridotto in pezzi." : "Colpisco il manichino. Non è male, per un principiante.");
    });
  },
  __pesi__() {
    if (S.pg) { EFFETTI.__allenamento__(); return; }
    if (S.stamina < 10) { parla("Sono troppo stanco per i pesi."); return; }
    S.stamina -= 10; parla("Sollevo i pesi. Sento i muscoli che bruciano.");
  },
  __carica__() {
    if (S.pg) { EFFETTI.__allenamento__(); return; }
    S.occupato = true; animazione("carica", 1.6);
    S.cosmo = Math.min(S.cosmoMax, S.cosmo + 8);
    dopo(1.7, () => { S.occupato = false; parla("Concentro il Cosmo. Lo sento crescere dentro di me."); });
  },
  __scalda__() {
    if (S.pg) { parla("Mi scaldo davanti al camino. Fa bene allo spirito, se non alle statistiche."); return; }
    S.stamina = Math.min(S.staminaMax, S.stamina + 15);
    parla("Mi scaldo davanti al camino. Le forze tornano.");
  },
  __sfida__() {
    if (S.pg) {
      if (soldato()) { parla("L'arena è per i Cavalieri. Io servo il Santuario in altro modo."); return; }
      if (!S.pg.is_knight) { parla("L'arena non è per gli Apprendisti. Prima devo superare la Prova Finale."); return; }
      if (S.pg.mission_id) { parla("Sono in missione: l'arena dovrà aspettare."); return; }
      sfidaArena(); return;
    }
    S.cosmo = Math.max(0, S.cosmo - 3);
    S.occupato = true;
    for (let k = 0; k < 2; k++) dopo(k * 0.45, () => animazione("attacco", 0.3));
    dopo(1.1, () => { S.occupato = false; parla("Qui si combatte per davvero. Per ora mi alleno a vuoto: gli scontri arriveranno presto."); });
  },
  // con il gioco vero: Apprendista -> tappe del maestro; Cavaliere -> programma settimanale
  __allenamento__() {
    apriModale({ titolo: "CENTRO ALLENAMENTO", testo: "", bottoni: [] });
    inModale(async () => { await aggiornaPG(); S.pg.is_knight ? apriAllenamento() : soldato() ? await apriServizio() : await apriPercorso(); });
  },
  __meditazione__() { if (!S.pg) { parla("Non oso."); return; } apriMeditazione(); },
  __viaggio__() {
    const mio = regnoPG(), vai = (id, visita) => { chiudiModale(); dissolvenza(() => { S.visita = visita; entraScena(id, arrivoScena(id)); }); };
    const mete = [["Santuario di Atena", "colle_villaggio", null], ...Object.entries(REGNI).map(([k, r]) => [r.luogo, k + "_approdo", k])]
      .filter(([, id]) => !S.scena || id !== S.scena.id);
    apriModale({ titolo: "VIAGGIO", testo: "Dove vuoi andare?" + (mio ? `\n\nCasa tua è ${REGNI[mio].luogo}.` : ""),
      bottoni: mete.map(([nome, id, k]) => ({ label: nome, colore: k === mio || (!k && !mio) ? COL.oroChiaro : null, fai: () => vai(id, k !== mio) }))
        .concat([{ label: "Resta qui", fai: chiudiModale }]) });
  },
  __taverna__() {
    if (!S.pg) { parla("Nessuno serve al bancone, per ora."); return; }
    TAV.regno = S.scena.regno ? REGNI[S.scena.regno].divinita : "Athena";
    apriModale({ titolo: "TAVERNA", testo: "", bottoni: [] }); inModale(apriTaverna);
  },
  __missioni__() {
    if (!S.pg) { parla("Nessuno risponde. Il trono è vuoto."); return; }
    apriModale({ titolo: "MISSIONI", testo: "", bottoni: [] }); inModale(() => apriMissioni());
  },
  __diario__() { if (!S.pg) { parla("Per ora non ho niente da scrivere."); return; } apriDiario(); },
  __gerarchia__() {
    if (!S.pg) { parla("Non mi permetterei mai di sedermi lì."); return; }
    apriModale({ titolo: "GERARCHIA", testo: "", bottoni: [] }); inModale(() => apriGerarchia());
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
  if (typeof r === "function") { r(); return; }              // comparse: azioni dirette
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
  if (S.modo !== "gioco" && S.modo !== "lotta" && S.modo !== "difesa") return;
  if (MOD.attivo) { if (e.button === 0) modaleClick(p.x / U, p.y / U); return; }
  if (S.modo === "lotta") { if (e.button === 0) lottaClick(p.x / U, p.y / U, p.x, p.y); return; }
  if (S.modo === "difesa") { if (e.button === 0) difesaClick(p.x / U, p.y / U, p.x, p.y); return; }
  if (e.button === 2) { S.verbo = null; return; }
  if (S.fade.dir !== 0) return;
  if (S.debug) console.log("click sorgente", Math.round(p.x / K), Math.round(p.y / K + S.scena.taglio), "| mondo", p.x.toFixed(1), p.y.toFixed(1));
  if (testoClick()) return;
  if (S.occupato) return;
  if (dentro(BOTTONE_AIUTO, p.x / U, p.y / U)) { apriAiuto(); return; }
  if (dentro({ x: 4, y: 4, w: 128, h: S.pg ? 38 : 27 }, p.x / U, p.y / U)) { apriScheda(); return; }   // clic sulle barre: scheda
  if (p.y < SH) {
    const h = hotspotA(p.x, p.y);
    if (h) { const v = S.verbo || h.def || (h.exitL ? "vai" : "guarda"); S.verbo = null; eseguiVerbo(h, v); }
    else { S.verbo = null; camminaA(p.x, p.y); }
  } else {
    const ux = p.x / U, uy = p.y / U;
    for (const b of PANNELLO.verbi) if (dentro(b, ux, uy)) { S.verbo = S.verbo === b.id ? null : b.id; return; }
  }
});
addEventListener("keydown", e => {
  if (S.modo === "lotta" || S.modo === "difesa") { if (e.key === "Escape" && MOD.attivo) chiudiModale(); return; }
  if (S.modo !== "gioco" || document.activeElement === inputNome || document.activeElement === inputCampo) return;
  if (e.key === "d" || e.key === "D") S.debug = !S.debug;
  if (e.key === "Escape" && MOD.attivo) { chiudiModale(); return; }
  if (MOD.attivo) return;
  if (e.key === "c" || e.key === "C") apriCreazione();          // C = cambia aspetto / personaggio
  if (e.key === "s" || e.key === "S") apriScheda();             // S = scheda del personaggio
  if (e.key === "?" || e.key === "h" || e.key === "H") apriAiuto();   // ? / H = cosa posso fare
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
    if (d > 1) S.vista = L || (D && S.modo === "difesa") ? "lato" : Math.abs(dy) > Math.abs(dx) * 1.2 ? (dy > 0 ? "fronte" : "retro") : "lato";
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
  if (L) aggiornaLotta(dt); else if (S.modo === "gioco") aggiornaComparse(dt);
  if (S.modo === "gioco" && S.mouse.dentro && S.mouse.y < SH && !S.occupato && !MOD.attivo && S.fade.dir === 0) S.hover = hotspotA(S.mouse.x, S.mouse.y);
}

// ---------- disegno: mondo ----------
const IN_CARICO = {};
function caricaScena(id) {
  if (!IN_CARICO[id]) IN_CARICO[id] = carica("assets/scene/" + MONDO[id].img).then(i => IMG.scene[id] = i);
  return IN_CARICO[id];
}
function disegnaScena() {
  const img = IMG.scene[S.scena.id];
  if (!img) { ctx.fillStyle = "#05060d"; ctx.fillRect(0, 0, W, SH); caricaScena(S.scena.id); return; }
  const sy = S.scena.taglio * img.height / 768;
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
const MESI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
function disegnaHUD() {
  box(4, 4, 128, S.pg ? 38 : 27);
  testo("COSMO", 9, 7, COL.ciano); barra(46, 7, 80, 7, S.cosmo / S.cosmoMax, "#6a5acd", "#b9b4f2");
  testo("STAMINA", 9, 18, COL.verde); barra(46, 18, 80, 7, S.stamina / S.staminaMax, "#3da35d", "#a6e68a");
  if (S.pg) { testo("VITA", 9, 29, COL.rosso); barra(46, 29, 80, 7, S.pg.vita_cur / S.pg.vita_max, "#b8342c", "#f08a6a"); }
  if (L || (D && S.modo === "difesa")) return;
  box(238, 4, 78, 27);
  ctx.fillStyle = COL.ciano; ctx.fillRect(245, 11, 12, 2); ctx.fillRect(246, 14, 10, 1);
  for (let i = 0; i < 4; i++) ctx.fillRect(247 + i * 3, 15, 2, 9);
  ctx.fillRect(245, 24, 12, 2);
  const c = S.pg && S.pg.calendar;
  if (c) {                                             // calendario del gioco vero
    testo(`${c.day_of_month} ${MESI[c.month_index] || ""}`, 263, 8, COL.testo);
    testo(`${c.year} ${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")}`, 263, 18, COL.dim);
  } else {
    testo("SETT. " + S.settimana, 263, 8, COL.testo); testo("ANNO " + S.anno, 263, 18, COL.dim);
  }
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
  if (L) disegnaCombattenti(); else if (D && S.modo === "difesa") disegnaDifesa(); else disegnaConComparse();
  if (S.debug) disegnaDebug();
  ui();
  ctx.font = FONT; ctx.textBaseline = "top";
  disegnaHUD();
  if (L) disegnaRivaleHUD(); else if (D && S.modo === "difesa") disegnaDifesaHUD(); else disegnaBottoneAiuto();
  if (S.banner.t > 0) {
    ctx.globalAlpha = Math.min(1, S.banner.t * 2);
    const w = ctx.measureText(S.banner.s).width + 12; box(Math.round((UW - w) / 2), 36, Math.round(w), 13);
    testo(S.banner.s, (UW - w) / 2 + 6, 40, COL.oroChiaro); ctx.globalAlpha = 1;
  }
  if (S.debug) testo(`src ${Math.round(S.mouse.x / K)},${Math.round(S.mouse.y / K + S.scena.taglio)}  [D=debug]`, 140, USH - 10, "#ffffff");
  if (L) disegnaPannelloLotta(); else if (D && S.modo === "difesa") disegnaPannelloDifesa(); else disegnaPannello();
  ctx.fillStyle = COL.oro; ctx.fillRect(0, 0, UW, 1); ctx.fillRect(0, UH - 1, UW, 1); ctx.fillRect(0, 0, 1, UH); ctx.fillRect(UW - 1, 0, 1, UH);
  if (S.fade.v > 0) { ctx.fillStyle = `rgba(0,0,0,${S.fade.v})`; ctx.fillRect(0, 0, UW, UH); }
  disegnaModale();
  disegnaCursore();
}

// ---------- gioco vero (API del server) ----------
// L'avventura è servita dal server del gioco su /avventura/: le API sono sulla stessa origine.
// Senza server (pagina aperta da sola) tutto resta locale come nel prototipo.
const API = { online: false };
async function api(url, corpo) {
  const r = await fetch(url, corpo === undefined ? {} :
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) throw new Error((j && j.detail) || ("errore " + r.status));
  if (j === null) throw new Error("risposta non valida da " + url);
  return j;
}
async function rilevaApi() {
  try { API.online = (await api("/")).status === "ok"; } catch (e) { API.online = false; }
}
// aspetto (capelli, volto, colori) per personaggio: il server non ha questi campi
const ASPETTI_CHIAVE = "ss_aspetti";
function aspettiSalvati() { try { return JSON.parse(localStorage.getItem(ASPETTI_CHIAVE) || "{}"); } catch (e) { return {}; } }
function salvaAspetto(id, a) { try { const m = aspettiSalvati(); m[id] = a; localStorage.setItem(ASPETTI_CHIAVE, JSON.stringify(m)); } catch (e) {} }
// valori del personaggio vero -> HUD e costume armatura
function applicaPG(pg) {
  S.pg = pg; S.pgId = pg.id; S.nome = pg.raw_name;
  S.cosmo = pg.cosmo_cur; S.cosmoMax = pg.cosmo_max; S.stamina = pg.stamina; S.staminaMax = 100;
  if (pg.armor) impostaArmatura(pg.armor);
  if (!pg.is_knight && S.costume === "armatura") S.costume = "civile";
}
async function aggiornaPG() { applicaPG(await api(`/characters/${S.pgId}`)); }

// ---------- finestre (scheda, percorso, allenamento) ----------
// Riquadro modale nello spazio interfaccia: titolo, testo a pagine, pulsanti.
const MOD = { attivo: null, bottoni: [] };
function apriModale(m) { MOD.attivo = { pagina: 0, attesa: false, errore: "", ...m }; }
function chiudiModale() { MOD.attivo = null; if (CAMPO.attivo) rilasciaCampo(); }
// esegue una chiamata mostrando l'attesa; gli errori finiscono nella finestra
async function inModale(fn) {
  const m = MOD.attivo; if (!m || m.attesa) return;
  m.attesa = true; m.errore = "";
  try { await fn(); } catch (e) { if (MOD.attivo) MOD.attivo.errore = e.message; console.error(e); }
  if (MOD.attivo) MOD.attivo.attesa = false;
}
function disegnaModale() {
  const m = MOD.attivo; if (!m) return;
  ctx.fillStyle = "rgba(5,6,13,.6)"; ctx.fillRect(0, 0, UW, UH);
  box(12, 8, 296, 186);
  testo(m.titolo, 18, 12, COL.oroChiaro);
  ctx.fillStyle = COL.oro; ctx.fillRect(18, 21, 284, 1);
  // pulsanti: prima si calcolano le righe (dal basso), il testo usa lo spazio che resta
  const misure = (m.bottoni || []).map(b => Math.round(ctx.measureText(b.label).width) + 10);
  const pos = []; let x = 18, riga = 0;
  misure.forEach(w => { if (x + w > 302) { x = 18; riga++; } pos.push([x, riga]); x += w + 4; });
  const nRighe = misure.length ? riga + 1 : 0, yB = 180 - (nRighe - 1) * 14;
  // campi di testo in basso (sopra i pulsanti): il testo si ferma prima
  if (m.campi && m.campiInBasso) m.yCampo = yB - 18 - 22 * m.campi.length;
  const fondo = m.campi && m.yCampo ? m.yCampo - 4 : yB - 14;
  const righeTesto = Math.max(m.campi ? 1 : 3, Math.floor((fondo - 25) / 8));
  const linee = [];
  for (const par of (m.testo || "").split("\n")) { if (!par) { linee.push(""); continue; } linee.push(...righe(par, 280)); }
  const pagine = Math.max(1, Math.ceil(linee.length / righeTesto));
  m.pagina = Math.min(m.pagina, pagine - 1);
  linee.slice(m.pagina * righeTesto, (m.pagina + 1) * righeTesto).forEach((r, i) => testo(r, 18, 25 + i * 8, COL.testo));
  MOD.bottoni = [];
  if (m.disegna) m.disegna();
  const bott = (x, y, label, fai, colore) => {
    const w = Math.round(ctx.measureText(label).width) + 10, b = { x, y, w, h: 12, fai };
    MOD.bottoni.push(b);
    const ov = S.mouse.dentro && dentro(b, S.mouse.x / U, S.mouse.y / U);
    ctx.fillStyle = ov ? "#3a3016" : COL.navy2; ctx.fillRect(b.x, b.y, b.w, b.h);
    testo(label, x + 5, y + 2, colore || (ov ? COL.oroChiaro : COL.testo));
  };
  if (pagine > 1) {
    testo(`${m.pagina + 1}/${pagine}`, 268, 12, COL.dim);
    if (m.pagina > 0) bott(250, yB - 14, "<", () => m.pagina--);
    if (m.pagina < pagine - 1) bott(286, yB - 14, ">", () => m.pagina++);
  }
  if (m.attesa) { testo("…", 18, yB, COL.dim); return; }
  if (m.errore) testo(righe(m.errore, 220)[0], 18, yB - 12, COL.rosso);
  (m.bottoni || []).forEach((b, i) => bott(pos[i][0], yB + pos[i][1] * 14, b.label, b.fai, b.colore));
}
function modaleClick(ux, uy) {
  if (MOD.attivo && MOD.attivo.attesa) return;
  for (const b of MOD.bottoni) if (dentro(b, ux, uy)) { b.fai(); return; }
}

// scheda del personaggio
const STATS = [["str", "Forza"], ["dex", "Destrezza"], ["con", "Costituzione"], ["tec", "Tecnica"], ["vol", "Volontà"]];
function apriScheda() {
  if (!S.pg) { apriModale({ titolo: "SCHEDA", testo: "Senza il server del gioco la scheda non è disponibile.", bottoni: [{ label: "Chiudi", fai: chiudiModale }] }); return; }
  const p = S.pg, sensi = Object.entries(p.senses || {}).filter(([, v]) => v).map(([k]) => k[0].toUpperCase() + k.slice(1));
  const tec = (p.techniques || []).map(t => `- ${t.name}${t.power ? " (potenza " + t.power + ")" : ""}`);
  const t = [
    `${p.formal_name}`, `${p.is_knight ? "Cavaliere" : "Apprendista"} · livello ${p.player_level} · ${p.renown_title || ""}`,
    `Armatura: ${p.armor_name}${p.armor ? " (" + p.armor.divinity + " - " + p.armor.faction + ")" : ""}`,
    `Maestro: ${p.master_name} · Compagni: ${p.companion1_name}, ${p.companion2_name}`,
    "",
    `Cosmo ${p.cosmo_cur}/${p.cosmo_max} · Vita ${p.vita_cur}/${p.vita_max} · Stamina ${p.stamina}`,
    STATS.map(([k, n]) => `${n} ${p[k]}`).join(" · "),
    `Esperienza ${p.xp} · Denaro ${p.denaro} · Fama ${p.renown}`,
    `Età ${p.age} · ${p.calendar ? p.calendar.label : ""}`,
    sensi.length ? `Sensi risvegliati: ${sensi.join(", ")}` : "",
    "", "Tecniche:", ...(tec.length ? tec : ["(nessuna ancora: le insegna il maestro)"])
  ].join("\n");
  apriModale({ titolo: "SCHEDA DEL CAVALIERE", testo: t, bottoni: [
    { label: "Aggiorna", fai: () => inModale(async () => { await aggiornaPG(); apriScheda(); }) },
    { label: "Diario", fai: () => apriDiario() },
    { label: "Tecniche", fai: () => inModale(() => apriTecniche()) },
    { label: "Chiudi", fai: chiudiModale }] });
}

// percorso dell'Apprendista (tappe del maestro)
async function apriPercorso(esito) {
  if (soldato()) return apriServizio();
  const tp = await api(`/characters/${S.pgId}/training-path`);
  if (tp.is_knight) { await aggiornaPG(); return apriAllenamento(); }
  const chiudi = { label: "Chiudi", fai: chiudiModale };
  const avanti = { label: "Continua", fai: () => inModale(async () => {
    const r = await api(`/characters/${S.pgId}/training-path/advance`, {});
    await aggiornaPG();
    await apriPercorso(r.leveled_up_to ? `Livello ${r.leveled_up_to} raggiunto!` : null);
  }) };
  if (tp.ready_for_trial) {
    apriModale({ titolo: "LA PROVA FINALE", testo: (esito ? esito + "\n\n" : "") +
      "Hai completato l'addestramento. Resta uno scontro vero contro chi ti ha accompagnato fin qui. Puoi fallire: in quel caso tornerai a prepararti e potrai riprovare.",
      bottoni: [{ label: "Affronta la Prova Finale", colore: COL.oroChiaro, fai: () => inModale(() => iniziaDaPercorso("trial")) }, chiudi] });
    return;
  }
  const st = tp.stage;
  const testoBase = (esito ? esito + "\n\n" : "") + st.text;
  const titolo = `TAPPA ${st.stage_number} DI ${st.total_stages} - ${st.title.toUpperCase()}`;
  const finale = (r, extra) => apriModale({ titolo, testo: testoBase + "\n\n" + r, bottoni: extra });
  if (st.type === "narrative") {
    apriModale({ titolo, testo: testoBase, bottoni: [avanti, chiudi] });
  } else if (st.type === "choice") {
    apriModale({ titolo, testo: testoBase, bottoni: st.options.map(o => ({ label: o.label, fai: () => inModale(async () => {
      const r = await api(`/characters/${S.pgId}/training-path/choose`, { option_index: o.index });
      await aggiornaPG(); finale(r.text, [avanti]);
    }) })).concat([chiudi]) });
  } else if (st.type === "choice_check") {
    const prova = () => apriModale({ titolo, testo: testoBase + "\n\nCome vuoi affrontarla?", bottoni: st.approaches.map(a => ({ label: a.label, fai: () => inModale(async () => {
      const r = await api(`/characters/${S.pgId}/training-path/attempt`, { option_index: a.index });
      await aggiornaPG();
      if (r.success) finale(r.text + `\n(+1 ${r.stat.toUpperCase()} permanente)`, [avanti]);
      else finale(r.text, [{ label: "Riprova", fai: prova }, { label: "Vai avanti comunque", fai: avanti.fai }]);
    }) })).concat([chiudi]) });
    prova();
  } else if (st.type === "spar") {
    apriModale({ titolo, testo: testoBase, bottoni: [{ label: "Inizia lo scontro di prova", colore: COL.oroChiaro, fai: () => inModale(() => iniziaDaPercorso("spar")) }, chiudi] });
  } else {
    apriModale({ titolo, testo: testoBase, bottoni: [avanti, chiudi] });
  }
}

// programma settimanale del Cavaliere
const FOCUS = ["Cosmo", "Forza", "Destrezza", "Costituzione", "Tecnica", "Volontà", "Cascata del Sacrificio", "Sparring con i Compagni", "Riposo"];
const FOCUS_BREVE = { Cosmo: "Cos", Forza: "For", Destrezza: "Des", Costituzione: "Cost", Tecnica: "Tec",
  "Volontà": "Vol", "Cascata del Sacrificio": "Casc", "Sparring con i Compagni": "Spar", Riposo: "Rip" };
const GIORNI = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
function apriAllenamento(log) {
  const p = S.pg;
  if (!p.is_knight) return apriPercorso();
  if (p.mission_id) { apriModale({ titolo: "CENTRO ALLENAMENTO", testo: "Sei in missione: l'allenamento resta chiuso finché non la completi o l'abbandoni.", bottoni: [{ label: "Chiudi", fai: chiudiModale }] }); return; }
  const prog = (p.weekly_schedule_list && p.weekly_schedule_list.length === 7) ? p.weekly_schedule_list.slice() : (p.weekly_schedule || "").split(",");
  while (prog.length < 7) prog.push("Riposo");
  const mostra = (righeLog) => {
    const testo = "Clicca un giorno per cambiare cosa alleni.\n\n" +
      GIORNI.map((g, i) => `${g}: ${prog[i]}`).join("   ") +
      (righeLog && righeLog.length ? "\n\nUltimo avanzamento:\n" + righeLog.join("\n") : "");
    apriModale({ titolo: "PROGRAMMA SETTIMANALE", testo, bottoni: [
      ...GIORNI.map((g, i) => ({ label: `${g} ${FOCUS_BREVE[prog[i]] || prog[i]}`, fai: () => {
        prog[i] = FOCUS[(FOCUS.indexOf(prog[i]) + 1) % FOCUS.length]; const pg = MOD.attivo.pagina; mostra(righeLog); MOD.attivo.pagina = pg; } })),
      { label: "Avanza settimana", colore: COL.oroChiaro, fai: () => fai("settimana") },
      { label: "Avanza mese", fai: () => fai("mese") },
      { label: "Chiudi", fai: chiudiModale }] });
  };
  const fai = modo => inModale(async () => {
    const r = await api(`/characters/${S.pgId}/train`, { mode: modo, schedule: prog });
    applicaPG(r.character);
    mostra(r.log.map(e => (e.day ? `${e.day} ${e.focus}: ` : "") + e.message));
  });
  mostra(log);
}

// ---------- campi di testo nei riquadri ----------
// Un input nascosto porta la tastiera (anche su telefono); il campo si disegna sul canvas.
const CAMPO = { attivo: null };
const inputCampo = document.createElement("input");
Object.assign(inputCampo, { type: "text", autocomplete: "off", spellcheck: false });
Object.assign(inputCampo.style, { position: "fixed", left: "-200px", top: "0", opacity: "0", width: "10px" });
document.body.appendChild(inputCampo);
inputCampo.addEventListener("input", () => {
  const c = CAMPO.attivo; if (!c) return;
  c.valore = inputCampo.value.slice(0, c.max); inputCampo.value = c.valore;
});
inputCampo.addEventListener("keydown", e => {
  if (e.key === "Enter" && MOD.attivo && MOD.attivo.invio) { e.preventDefault(); MOD.attivo.invio(); return; }
  if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); const m = MOD.attivo; if (m && m.campi) attivaCampo(m.campi[(m.campi.indexOf(CAMPO.attivo) + 1) % m.campi.length]); }
  if (e.key === "Escape") { inputCampo.blur(); CAMPO.attivo = null; }
});
function attivaCampo(c) { CAMPO.attivo = c; inputCampo.maxLength = c.max; inputCampo.value = c.valore; inputCampo.focus(); }
function rilasciaCampo() { CAMPO.attivo = null; inputCampo.blur(); }
// disegna i campi di MOD.attivo.campi a partire da y; ogni campo: {etichetta, valore, max}
function disegnaCampi(y0) {
  const m = MOD.attivo;
  m.campi.forEach((c, i) => {
    const y = y0 + i * 22, att = CAMPO.attivo === c;
    testo(c.etichetta, 18, y, COL.dim);
    const r = { x: 18, y: y + 9, w: 284, h: 11, fai: () => attivaCampo(c) };
    ctx.fillStyle = att ? "#22264a" : COL.navy2; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = att ? COL.oro : "#3a3f6a"; ctx.fillRect(r.x, r.y + r.h - 1, r.w, 1);
    let v = c.valore;
    while (v && ctx.measureText(v).width > r.w - 10) v = v.slice(1);
    testo(v || (att ? "" : c.suggerimento || ""), r.x + 3, r.y + 2, v ? COL.testo : "#4a4868");
    if (att && Math.floor(now() * 2) % 2 === 0) { ctx.fillStyle = COL.oroChiaro; ctx.fillRect(r.x + 4 + ctx.measureText(v).width, r.y + 2, 1, 7); }
    MOD.bottoni.push(r);
  });
}

// ---------- tecniche personalizzate (dalla scheda) ----------
async function apriTecniche(esito) {
  const t = await api(`/characters/${S.pgId}/custom-techniques`);
  const elenco = t.techniques.map(x => `- ${x.name} (${x.tech_type}, potenza ${x.power})` + (x.launch_desc ? `\n  ${x.launch_desc}` : "") + (x.effect_desc ? `\n  ${x.effect_desc}` : ""));
  const liberi = t.slots_total - t.slots_used;
  const testoT = (esito ? esito + "\n\n" : "") + `Slot: ${t.slots_used} usati su ${t.slots_total}. Altri slot si sbloccano salendo di livello.\n\n` +
    (elenco.length ? elenco.join("\n") : "Nessuna tecnica tua, per ora.") +
    (liberi > 0 && !t.allowed_elements.length ? "\n\nHai uno slot libero, ma nessun elemento a cui legarla: le tue tecniche d'armatura non ne hanno e non hai una provenienza." : "");
  apriModale({ titolo: "LE MIE TECNICHE", testo: testoT, bottoni: [
    ...(liberi > 0 && t.allowed_elements.length ? [{ label: "Crea una tecnica", colore: COL.oroChiaro, fai: () => nuovaTecnica(t.allowed_elements) }] : []),
    { label: "< Scheda", fai: () => apriScheda() }, { label: "Chiudi", fai: () => chiudiModale() }] });
}
function nuovaTecnica(elementi) {
  const campi = [{ etichetta: "Nome della tecnica", valore: "", max: 40, suggerimento: "clic qui e scrivi" },
                 { etichetta: "Come la lanci (facoltativo)", valore: "", max: 140 },
                 { etichetta: "Cosa fa (facoltativo)", valore: "", max: 140 }];
  const f = { elemento: elementi[0], difensiva: false };
  const bottoni = () => [
    ...elementi.map(e => ({ label: e, colore: f.elemento === e ? COL.oroChiaro : COL.dim, fai: () => { f.elemento = e; MOD.attivo.bottoni = bottoni(); } })),
    { label: f.difensiva ? "Difensiva: sì" : "Difensiva: no", colore: f.difensiva ? COL.ciano : COL.dim, fai: () => { f.difensiva = !f.difensiva; MOD.attivo.bottoni = bottoni(); } },
    { label: "Crea", colore: COL.verde, fai: () => {
        if (!campi[0].valore.trim()) { MOD.attivo.errore = "Serve un nome."; return; }
        rilasciaCampo();
        inModale(async () => {
          const r = await api(`/characters/${S.pgId}/custom-techniques`, { name: campi[0].valore.trim(), tech_type: f.elemento,
            is_defensive: f.difensiva, launch_desc: campi[1].valore.trim(), effect_desc: campi[2].valore.trim() });
          await aggiornaPG(); await apriTecniche(`Hai creato ${campi[0].valore.trim()} (potenza ${r.power}).`);
        });
      } },
    { label: "Annulla", fai: () => { rilasciaCampo(); inModale(() => apriTecniche()); } }];
  apriModale({ titolo: "NUOVA TECNICA", testo: "La potenza la decide il tuo livello. Scegli l'elemento qui sotto.", campi, yCampo: 44, bottoni: bottoni(),
    disegna: () => disegnaCampi(44) });
  attivaCampo(campi[0]);
}

// ---------- taverna: tredici regni, tavoli, conversazioni ----------
const TAV = { regno: "Athena", mappa: null, conv: null, png: null, tono: "neutro", offerta: null };
const RELAZIONE = { alleata: "alleata", neutrale: "neutrale", diffidente: "diffidente", ostile: "ostile" };
async function caricaMappaTaverna() {
  TAV.mappa = await api(`/characters/${S.pgId}/tavern-map/${encodeURIComponent(TAV.regno)}`);
  return TAV.mappa;
}
async function apriTaverna() {
  const m = await caricaMappaTaverna();
  const righeT = [`Fazione di questo regno verso la tua: ${RELAZIONE[m.relation] || m.relation}.`, "", `Al bancone: ${m.bartender.name}, il taverniere.`];
  const png = [];
  for (const t of m.tables) {
    if (!t.occupants.length) { righeT.push(`${t.label}: vuoto`); continue; }
    righeT.push(`${t.label}: ` + t.occupants.map(o => { png.push(o); return `${o.npc_name} (${o.armor_name})`; }).join(", "));
  }
  // l'Osservatore (con abbastanza fama) segnala chi ha già un'affinità promettente
  try {
    const os = await api(`/characters/${S.pgId}/scouted-allies`);
    if (os.unlocked && os.allies.length) righeT.push("", "L'Osservatore ti segnala:", ...os.allies.map(a => `- ${a.npc_name || a.armor_name} (${a.armor_name}${a.divinity ? ", " + a.divinity : ""}), affinità ${a.affinity}`));
  } catch (e) {}
  apriModale({ titolo: m.name.toUpperCase(), testo: righeT.join("\n") + "\n\nCon chi vuoi parlare?",
    bottoni: [{ label: m.bartender.name + " (bancone)", fai: () => inModale(() => apriConversazione(m.bartender.armor_name)) }]
      .concat(png.map(o => ({ label: o.npc_name, fai: () => inModale(() => apriConversazione(o.armor_name)) })))
      .concat([{ label: "Altre taverne", fai: () => inModale(scegliTaverna) }, chiudiB]) });
}
async function scegliTaverna() {
  const elenco = await api(`/characters/${S.pgId}/taverns`);
  apriModale({ titolo: "LE TAVERNE DEI REGNI", testo: "Ogni regno ha la sua taverna. Più la fazione è lontana dalla tua, più fredda sarà l'accoglienza.\n\n" +
    elenco.map(t => `${t.name} (${t.divinity}): ${RELAZIONE[t.relation] || t.relation}`).join("\n"),
    bottoni: elenco.map(t => ({ label: t.divinity, colore: t.divinity === TAV.regno ? COL.oroChiaro : null,
      fai: () => inModale(async () => { TAV.regno = t.divinity; await apriTaverna(); }) })).concat([chiudiB]) });
}
async function apriConversazione(armor) {
  TAV.png = armor; TAV.tono = "neutro"; TAV.offerta = null;
  TAV.conv = await api(`/characters/${S.pgId}/tavern?armor_name=${encodeURIComponent(armor)}`);
  mostraConversazione();
}
function mostraConversazione(errore) {
  const c = TAV.conv, campo = { etichetta: "Cosa dici? (Invio per inviare)", valore: "", max: 200, suggerimento: "clic qui e scrivi" };
  const storia = c.messages.slice(-10).map(x => (x.speaker === "player" ? "Tu: " : c.npc_name + ": ") + x.text).join("\n\n");
  const invia = () => {
    const t = campo.valore.trim(); if (!t) return;
    rilasciaCampo();
    inModale(async () => {
      const r = await api(`/characters/${S.pgId}/tavern/message`, { armor_name: TAV.png, text: t, tone: TAV.tono });
      c.messages.push({ speaker: "player", text: t }, { speaker: "npc", text: r.response });
      c.affinity = r.affinity; TAV.tono = "neutro";
      if (r.mission_offer) { c.messages.push({ speaker: "npc", text: r.mission_offer_text }); TAV.offerta = r.mission_offer; }
      mostraConversazione();
    });
  };
  const toni = () => c.tones.map(t => ({ label: t.tone === "neutro" ? "Neutro" : t.label.replace(/^[^\p{L}]+/u, ""), colore: TAV.tono === t.tone ? COL.oroChiaro : COL.dim,
    fai: () => { TAV.tono = t.tone; MOD.attivo.bottoni = bottoni(); } }));
  const bottoni = () => [
    ...(TAV.offerta ? [{ label: "Accetta l'incarico", colore: COL.verde, fai: () => inModale(async () => {
        await api(`/characters/${S.pgId}/mission/start`, { mission_id: TAV.offerta }); TAV.offerta = null; await aggiornaPG(); await apriMissioni(); }) }] : []),
    ...toni(), { label: "Invia", colore: COL.verde, fai: invia }, { label: "< Taverna", fai: () => { rilasciaCampo(); inModale(apriTaverna); } }, chiudiB];
  apriModale({ titolo: `${c.npc_name.toUpperCase()} · affinità ${c.affinity}`, testo: storia || "Ti siedi. Ti guarda, in attesa.",
    campi: [campo], campiInBasso: true, bottoni: bottoni(), disegna: () => disegnaCampi(MOD.attivo.yCampo || 120), invio: invia });
  MOD.attivo.pagina = 999;
  if (errore) MOD.attivo.errore = errore;
  attivaCampo(campo);
}

// ---------- vita al Santuario: servizio, meditazione, diario, cronaca, gerarchia ----------
const chiudiB = { label: "Chiudi", fai: () => chiudiModale() };
const soldato = () => S.pg && !S.pg.is_knight && S.pg.apprentice_status === "soldier";

// Soldato Semplice: le attività di servizio (Centro Allenamento)
async function apriServizio(esito) {
  const s = await api(`/characters/${S.pgId}/soldier`);
  apriModale({ titolo: "SERVIZIO DEL SOLDATO", testo: (esito ? esito + "\n\n" : "") + `Denaro: ${s.denaro}\n\nCosa fai oggi?`,
    bottoni: s.activities.map(a => ({ label: a.label, fai: () => inModale(async () => {
      const r = await api(`/characters/${S.pgId}/soldier/activity`, { activity_key: a.key });
      await aggiornaPG();
      await apriServizio(r.text + `\n(+${r.denaro_earned} denaro)` + (r.aging_message ? "\n" + r.aging_message : ""));
    }) })).concat([chiudiB]) });
}

// Meditazione del Cosmo (statua di Atena): memoria di una sequenza di quattro impulsi
const IMPULSI = [["Blu", "#4a7dff", "#a9c2ff"], ["Oro", "#d8b040", "#fff0a0"], ["Rosso", "#d0443a", "#ffb0a0"], ["Viola", "#8a52d0", "#d9b8ff"]];
const MED = { seq: null, fase: null, t0: 0, input: [], acceso: -1, finoAcceso: 0 };
const MED_PASSO = 0.75;                  // secondi per impulso mostrato
async function apriMeditazione() {
  if (!S.pg.is_knight) { parla("La meditazione del Cosmo la insegnano ai Cavalieri. Prima devo diventarlo."); return; }
  apriModale({ titolo: "MEDITAZIONE DEL COSMO", testo: "", bottoni: [] });
  inModale(async () => {
    const st = await api(`/characters/${S.pgId}/meditation`);
    if (!st.available) {
      const ore = Math.ceil(st.minutes_until_next / 60);
      apriModale({ titolo: "MEDITAZIONE DEL COSMO", testo: `La mente non è ancora pronta. Potrai meditare di nuovo tra circa ${ore} ${ore === 1 ? "ora" : "ore"} di gioco.`, bottoni: [chiudiB] });
      return;
    }
    apriModale({ titolo: "MEDITAZIONE DEL COSMO", testo: `Davanti alla statua di Atena chiudi gli occhi. Il Cosmo pulserà ${st.sequence_length} volte: osserva l'ordine degli impulsi, poi riproducilo.\n\nRiuscire aumenta la Volontà. Il tempo passa comunque.`,
      bottoni: [{ label: "Inizia", colore: COL.oroChiaro, fai: () => inModale(async () => {
        MED.seq = (await api(`/characters/${S.pgId}/meditation/start`, {})).sequence;
        MED.fase = "mostra"; MED.t0 = now() + 0.6; MED.input = [];
        apriModale({ titolo: "OSSERVA…", testo: "", bottoni: [], disegna: disegnaMeditazione });
      }) }, chiudiB] });
  });
}
function disegnaMeditazione() {
  const m = MOD.attivo, t = now();
  let acceso = -1;
  if (MED.fase === "mostra") {
    const i = Math.floor((t - MED.t0) / MED_PASSO);
    if (i >= MED.seq.length) { MED.fase = "input"; m.titolo = "ORA RIPRODUCILA"; }
    else if (i >= 0 && (t - MED.t0) % MED_PASSO < MED_PASSO * 0.7) acceso = MED.seq[i];
  } else if (t < MED.finoAcceso) acceso = MED.acceso;
  testo(MED.fase === "mostra" ? "Osserva la sequenza degli impulsi." : `Impulsi: ${MED.input.length} di ${MED.seq.length}`, 18, 30, COL.dim);
  IMPULSI.forEach(([nome, c, cl], i) => {
    const x = 50 + i * 60, y = 70, r = 20, on = acceso === i;
    ctx.fillStyle = on ? cl : c; ctx.globalAlpha = on ? 1 : 0.55;
    ctx.beginPath(); ctx.arc(x + r, y + r, r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    if (on) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.stroke(); }
    testo(nome, x + r - Math.round(ctx.measureText(nome).width / 2), y + 2 * r + 5, on ? COL.oroChiaro : COL.testo);
    if (MED.fase === "input" && !m.attesa) MOD.bottoni.push({ x, y, w: 2 * r, h: 2 * r + 14, fai: () => premiImpulso(i) });
  });
}
function premiImpulso(i) {
  MED.acceso = i; MED.finoAcceso = now() + 0.25;
  MED.input.push(i);
  const giusto = MED.seq[MED.input.length - 1] === i;
  if (!giusto || MED.input.length === MED.seq.length) concludiMeditazione(giusto);
}
function concludiMeditazione(riuscita) {
  MED.fase = "fine";
  inModale(async () => {
    const r = await api(`/characters/${S.pgId}/meditation/complete`, { success: riuscita, sequence_length: MED.seq.length });
    applicaPG(r.character);
    apriModale({ titolo: riuscita ? "IL COSMO SI ACQUIETA" : "LA CONCENTRAZIONE SI SPEZZA",
      testo: riuscita ? `Hai riprodotto tutta la sequenza. Volontà +${r.reward.volonta}.` : "Un impulso fuori posto, e il filo si spezza. Ci riproverai dopo un po' di riposo.",
      bottoni: [chiudiB] });
  });
}

// Diario del personaggio (scrivania della camera) e Cronaca del mondo
async function apriDiario() {
  apriModale({ titolo: "IL MIO DIARIO", testo: "", bottoni: [] });
  inModale(async () => {
    const b = await api(`/characters/${S.pgId}/biography`);
    const voci = b.entries.map(e => e.entry);
    apriModale({ titolo: "IL MIO DIARIO", testo: [b.sketch, ...voci].filter(Boolean).join("\n\n") || "Pagine ancora bianche.",
      bottoni: [{ label: "Cronaca del mondo", fai: () => inModale(apriCronaca) }, { label: "Scrivi le origini", fai: () => scriviOrigini(b.sketch || "") }, chiudiB] });
    MOD.attivo.pagina = 999;                 // si apre sull'ultima pagina, le voci più recenti
  });
}
// l'abbozzo delle origini (in cima al diario): l'unica parte che si scrive a mano
function scriviOrigini(attuale) {
  const campo = { etichetta: "Le tue origini (Invio per salvare)", valore: attuale, max: 600 };
  const salva = () => { rilasciaCampo(); inModale(async () => {
    await api(`/characters/${S.pgId}/background`, { biography: campo.valore.trim() }); await apriDiario(); }); };
  apriModale({ titolo: "LE MIE ORIGINI", testo: "Chi eri prima del Santuario? Poche righe, in cima al diario. Le altre voci le scrive il gioco.",
    campi: [campo], yCampo: 50, bottoni: [{ label: "Salva", colore: COL.verde, fai: salva }, { label: "Annulla", fai: () => { rilasciaCampo(); inModale(apriDiario); } }],
    disegna: () => disegnaCampi(50), invio: salva });
  attivaCampo(campo);
}
async function apriCronaca() {
  const c = await api("/world-chronicle");
  apriModale({ titolo: "CRONACA DEL MONDO", testo: c.length ? c.map(v => `${v.date_label} - ${v.armor_name}\n${v.entry}`).join("\n\n")
    : "Non è ancora successo nulla di notevole. Il mondo è giovane, o silenzioso, per ora.", bottoni: [chiudiB] });
}

// Gerarchia degli dei e dei cavalieri (trono del Grande Sacerdote)
const GER = { roster: null, dei: null, ist: null };
async function apriGerarchia(divinita) {
  if (!GER.roster) [GER.roster, GER.dei, GER.ist] = await Promise.all([api("/roster"), api("/divinity-npcs"), api("/institutional-npcs")]);
  const divs = [...new Set(GER.roster.map(r => r.divinity))].sort();
  if (!divinita) {
    apriModale({ titolo: "GERARCHIA", testo: "Sui gradini del trono sono incisi i nomi di chi serve gli dei. Quale schiera vuoi leggere?",
      bottoni: divs.map(d => ({ label: d, fai: () => inModale(() => apriGerarchia(d)) })).concat([chiudiB]) });
    return;
  }
  const dio = GER.dei.find(d => d.divinity === divinita), ist = GER.ist.find(n => n.divinity === divinita);
  const righeT = [];
  if (dio) righeT.push(dio.name + " - " + dio.role, dio.description, `"${dio.quote}"`, "");
  if (ist) righeT.push(ist.name + " - " + ist.role, ist.description, `"${ist.quote}"`, "");
  const fazioni = {};
  for (const r of GER.roster.filter(r => r.divinity === divinita)) (fazioni[r.faction] = fazioni[r.faction] || []).push(r);
  const media = l => l.reduce((s, e) => s + e.level, 0) / l.length;
  for (const f of Object.keys(fazioni).sort((a, b) => media(fazioni[b]) - media(fazioni[a]))) {
    righeT.push(f.toUpperCase());
    for (const e of fazioni[f].sort((a, b) => b.level - a.level)) {
      const chi = e.claimed_by_raw_name ? `${[e.claimed_by_raw_name, e.claimed_by_surname].filter(Boolean).join(" ")} (livello ${e.claimed_by_level})`
        : e.npc_status === "training" ? `${e.npc_training_candidate} (in addestramento)` : (e.npc_name || "vacante");
      righeT.push(`- ${e.armor_name} [${e.level}]: ${chi}`);
    }
    righeT.push("");
  }
  apriModale({ titolo: "GERARCHIA - " + divinita.toUpperCase(), testo: righeT.join("\n"),
    bottoni: [{ label: "< Altre schiere", fai: () => apriGerarchia() }, chiudiB] });
}

// ---------- missioni (Sala del Grande Sacerdote) ----------
const MISSIONI = [
  ["dodici_case", "La Scalata delle Dodici Case", "Affronta in ordine i dodici Guardiani del Santuario: convincili a lasciarti passare, o sfidali a duello."],
  ["colonne_sette_mari", "Le Colonne dei Sette Mari", "Infiltrati nel Regno di Poseidone. Le scelte portano a strade e finali diversi."],
  ["gelo_di_valhalla", "Il Gelo di Valhalla", "Infiltrati ad Asgard, tra i Guerrieri Divini. Un frammento del Bracciale del Nibelungen ti metterà alla prova."],
  ["galaxian_wars", "Le Guerre Galattiche", "Torneo a eliminazione diretta riservato ai Bronze Saint: tre round, perdi e sei fuori."],
  ["torneo_stelle_libere", "Il Torneo delle Stelle Libere", "Torneo aperto a chiunque: quattro round a eliminazione diretta, avversari sempre più forti."],
  ["prove_degli_inferi", "Le Prove degli Inferi", "Cinque prove fino alla Sala dei Tre Giudici. Ogni errore alza l'allerta; troppa allerta e uno Spettro ti intercetta."]
];
const continua = (label = "Continua") => ({ label, colore: COL.oroChiaro, fai: () => inModale(() => apriMissioni()) });
function abbandonaB() {
  return { label: "Abbandona", colore: COL.rosso, fai: () => apriModale({ titolo: "ABBANDONARE?",
    testo: "Tornerai libero, ma senza nessuna ricompensa. (Uscire dal gioco invece congela la missione dov'è.)", bottoni: [
      { label: "Sì, abbandona", colore: COL.rosso, fai: () => inModale(async () => { await api(`/characters/${S.pgId}/mission/abandon`, {}); await aggiornaPG(); await apriMissioni(); }) },
      { label: "No, continua", fai: () => inModale(() => apriMissioni()) }] }) };
}
async function duelloMissione() {
  const r = await api(`/characters/${S.pgId}/mission/duel/start`, {});
  await iniziaLotta("missione", r.battle_state, r.intro);
  chiudiModale();
}
async function apriMissioni() {
  if (!S.pg.is_knight) { chiudiModale(); parla("Le missioni le affida il Grande Sacerdote ai Cavalieri. Non ancora a me."); return; }
  const ms = await api(`/characters/${S.pgId}/mission`);
  if (!ms.active) {
    const bronzo = S.pg.armor && S.pg.armor.faction === "Bronze Saint";
    apriModale({ titolo: "MISSIONI", testo: "Una voce dietro la maschera dorata: «Il Santuario ha bisogno di te. Scegli il tuo compito.»\n\n" +
      MISSIONI.map(([id, nome, desc]) => `${nome}: ${desc}` + (id === "galaxian_wars" && !bronzo ? " (non per la tua armatura)" : "")).join("\n\n") +
      "\n\nDifesa a Ondate: 3 contro 3, quattro ondate da respingere con due alleati.",
      bottoni: MISSIONI.filter(([id]) => id !== "galaxian_wars" || bronzo).map(([id, nome]) => ({ label: nome.replace(/^(La|Le|Il) /, ""), fai: () => inModale(async () => {
        await api(`/characters/${S.pgId}/mission/start`, { mission_id: id }); await apriMissioni(); }) }))
        .concat([{ label: "Difesa a Ondate", fai: () => preparaDifesa() }, chiudiB]) });
    return;
  }
  if (ms.mission_id === "dodici_case") return casaMissione(ms.house);
  if (ms.tournament) return torneoMissione(ms.tournament);
  if (ms.inferi) return inferiMissione(ms.inferi);
  return nodoMissione(ms.node);
}
function casaMissione(h, esito) {
  const t = `Casa ${h.house_number} di ${h.total_houses}\n\n${h.arrival}\n\n` + (esito ? esito : h.persuade_prompt);
  apriModale({ titolo: h.house_name.toUpperCase(), testo: t, bottoni: [
    { label: esito ? "Riprova a convincerlo" : "Tenta di convincerlo", fai: () => inModale(async () => {
      const r = await api(`/characters/${S.pgId}/mission/persuade`, {});
      if (r.mission_completed) { await aggiornaPG(); fineMissione(r.text + "\n\nHai attraversato tutte le Dodici Case!"); return; }
      if (r.success) apriModale({ titolo: h.house_name.toUpperCase(), testo: r.text, bottoni: [continua()] });
      else casaMissione(h, r.text);
    }) },
    { label: "Sfidalo a duello", fai: () => inModale(duelloMissione) }, abbandonaB(), chiudiB] });
}
function nodoMissione(n) {
  const titolo = "MISSIONE";
  if (n.type === "choice")
    apriModale({ titolo, testo: n.text, bottoni: n.options.map(o => ({ label: o.label, fai: () => inModale(async () => {
      const r = await api(`/characters/${S.pgId}/mission/choose`, { option_index: o.index });
      if (r.text) apriModale({ titolo, testo: r.text, bottoni: [continua()] }); else await apriMissioni();
    }) })).concat([abbandonaB(), chiudiB]) });
  else if (n.type === "skill_check")
    apriModale({ titolo, testo: n.text, bottoni: [{ label: "Prova", colore: COL.oroChiaro, fai: () => inModale(async () => {
      const r = await api(`/characters/${S.pgId}/mission/attempt`, {});
      apriModale({ titolo: r.success ? "RIUSCITO" : "FALLITO", testo: r.text, bottoni: [continua()] });
    }) }, abbandonaB(), chiudiB] });
  else if (n.type === "duel")
    apriModale({ titolo, testo: (n.intro ? n.intro + "\n\n" : "") + "Uno scontro ti attende. Non sai ancora chi affronterai.",
      bottoni: [{ label: "Inizia lo scontro", colore: COL.oroChiaro, fai: () => inModale(duelloMissione) }, abbandonaB(), chiudiB] });
  else apriModale({ titolo, testo: n.text || "", bottoni: [abbandonaB(), chiudiB] });
}
function torneoMissione(t) {
  const b = t.bracket, righeT = [];
  if (b) b.rounds.forEach((rd, i) => {
    const num = i + 1, nome = num === b.total_rounds ? "Finale" : num === b.total_rounds - 1 ? "Semifinale" : `Round ${num}`;
    if (num > t.round_number) { righeT.push(nome + ": se arrivi fin qui"); return; }
    righeT.push(nome.toUpperCase());
    rd.matches.forEach(([a, c]) => { const sa = b.slots[a], sc = b.slots[c];
      righeT.push(`${a === b.player_slot || c === b.player_slot ? "> " : "  "}${sa.name}${sa.is_player ? " (tu)" : ""} - ${sc.name}${sc.is_player ? " (tu)" : ""}`); });
  });
  apriModale({ titolo: t.name.toUpperCase(), testo: `${t.round_label[0].toUpperCase() + t.round_label.slice(1)}, round ${t.round_number} di ${t.total_rounds}. Perdi e sei fuori.\n\n` + righeT.join("\n"),
    bottoni: [{ label: "Scendi in campo", colore: COL.oroChiaro, fai: () => inModale(duelloMissione) }, abbandonaB(), chiudiB] });
}
function inferiMissione(f) {
  const titolo = f.is_final_boss ? "LA SALA DEI TRE GIUDICI" : `INFERI - ${f.stage_name.toUpperCase()}`;
  const stato = f.is_final_boss ? "" : `Prova ${f.stage_index} di ${f.total_stages} · allerta ${f.alert}/${f.ambush_threshold}\n\n`;
  if (f.is_final_boss || f.is_ambush) {
    apriModale({ titolo, testo: stato + f.stage_text + (f.is_ambush ? "\n\nSei stato scoperto! Uno Spettro ti intercetta." : ""),
      bottoni: [{ label: f.is_final_boss ? "Affronta il Giudice" : "Affronta lo Spettro", colore: COL.oroChiaro, fai: () => inModale(duelloMissione) }, abbandonaB(), chiudiB] });
    return;
  }
  apriModale({ titolo, testo: stato + f.stage_text + (f.puzzle ? "\n\n" + f.puzzle.question + "\n\n" + f.puzzle.options.map((o, i) => `${i + 1}. ${o}`).join("\n") : ""),
    bottoni: (f.puzzle ? f.puzzle.options.map((o, i) => ({ label: `Risposta ${i + 1}`, fai: () => inModale(async () => {
      const r = await api(`/characters/${S.pgId}/mission/attempt`, { answer_index: i });
      apriModale({ titolo: r.success ? "PROVA SUPERATA" : "PROVA FALLITA", testo: r.text + (r.success ? "" : "\n\nL'allerta sale.") + (r.ambush_triggered ? "\n\nSei stato scoperto!" : ""), bottoni: [continua()] });
    }) })) : []).concat([abbandonaB(), chiudiB]) });
}
function fineMissione(testoFine, eliminato) {
  apriModale({ titolo: eliminato ? "ELIMINATO DAL TORNEO" : "MISSIONE COMPIUTA", testo: (testoFine || "") + `\n\nDracme: ${S.pg.denaro} · Cosmo massimo: ${S.pg.cosmo_max}`, bottoni: [chiudiB] });
}

// ---------- Difesa a ondate (3 contro 3, iniziativa; il server muove alleati e nemici) ----------
let D = null;
async function preparaDifesa() {
  const ruoli = { "Attacco Pesante": "attacco pesante", "Difensore": "difensore", "Controllo": "controllo", "Equilibrato": "equilibrato" };
  apriModale({ titolo: "DIFESA A ONDATE", testo: "Un'ambientazione e una fazione nemica sempre diverse (mai la tua), 3 contro 3. Respingi 4 ondate con due alleati: chi cade resta caduto.\n\nChi porti con te?",
    bottoni: [{ label: "Due alleati a caso", colore: COL.oroChiaro, fai: () => inModale(() => iniziaDifesa({ mode: "random" })) },
      { label: "Scegli la squadra", fai: () => inModale(async () => {
        const c = (await api(`/characters/${S.pgId}/defense-team-options`)).candidates, scelti = [];
        const mostra = () => apriModale({ titolo: `SQUADRA (${scelti.length}/2)`,
          testo: c.map((x, i) => `${i + 1}. ${x.npc_name} - ${x.armor_name}, ${ruoli[x.combat_role] || x.combat_role}` + (x.source === "legame" ? ` (legame, affinità ${x.affinity})` : "")).join("\n"),
          bottoni: c.map((x, i) => ({ label: String(i + 1), colore: scelti.includes(x.armor_name) ? COL.oroChiaro : null, fai: () => {
              const k = scelti.indexOf(x.armor_name);
              if (k >= 0) scelti.splice(k, 1); else if (scelti.length < 2) scelti.push(x.armor_name);
              mostra(); } }))
            .concat([{ label: "Inizia", colore: scelti.length === 2 ? COL.verde : "#4a4868", fai: () => { if (scelti.length === 2) inModale(() => iniziaDifesa({ mode: "selected", ally_armor_names: scelti })); } },
                     { label: "< Indietro", fai: () => preparaDifesa() }]) });
        mostra();
      }) }, { label: "< Missioni", fai: () => inModale(apriMissioni) }] });
}
async function iniziaDifesa(corpo) {
  const bs = (await api(`/characters/${S.pgId}/defense/start`, corpo)).battle_state;
  const ritorno = { scena: S.scena.id, px: S.px, py: S.py, costume: S.costume };
  entraScena(scenaArena(), [S.px, S.py], true);
  D = { bs, sets: {}, pos: {}, anim: {}, area: false, bersaglio: null, menu: "base", pagina: 0, occupato: false, fine: null, ritorno, log: [] };
  await setDifesa();
  S.costume = "armatura"; S.camm = null; S.anim = null; S.coda = []; S.testo = null; S.verso = 1;
  [S.px, S.py] = D.pos.player;
  D.log.push(`Difesa: ${bs.setting}, contro ${bs.enemy_faction}.`, ...bs.log.slice(-4));
  S.banner = { s: "DIFESA - ONDATA " + bs.wave_number, t: 2.4 };
  S.modo = "difesa"; chiudiModale();
}
// sprite e posti per le unità (anche quelle delle ondate nuove)
async function setDifesa() {
  const P = S.scena.walk, [y0, y1] = estremiY(P), cont = { allies: 0, enemies: 0 };
  for (const u of Object.values(D.bs.units)) {
    if (u.id === "player") D.sets[u.id] = IMG.sprite.armatura || IMG.sprite[S.costume];
    else if (!D.sets[u.id]) D.sets[u.id] = await preparaRivale(u, "arena");
    // formazione a scaglioni: ognuno un passo più indietro e più in fuori del precedente
    const i = cont[u.side]++, y = y0 + (y1 - y0) * (0.18 + 0.32 * i), [xl, xr] = bordiA(y, P);
    if (!D.pos[u.id]) D.pos[u.id] = [u.side === "allies" ? xl + (xr - xl) * (0.36 - 0.13 * i) : xl + (xr - xl) * (0.64 + 0.13 * i), y];
  }
}
const turnoDi = bs => bs.initiative_order[bs.turn_index % bs.initiative_order.length];
async function azioneDifesa(corpo) {
  if (D.occupato || D.fine) return;
  D.occupato = true;
  const prima = Object.fromEntries(Object.values(D.bs.units).map(u => [u.id, u.vita_cur])), ondata = D.bs.wave_number, nLog = D.bs.log.length;
  try {
    const r = await api(`/characters/${S.pgId}/defense/action`, { battle_state: D.bs, actor_id: "player", ...corpo });
    D.bs = r.battle_state;
    D.log.push(...D.bs.log.slice(D.bs.wave_number === ondata ? nLog : 0));
    if (corpo.action === "attacca") animazione("attacco", 0.5); else if (corpo.action === "carica") animazione("carica", 1);
    for (const u of Object.values(D.bs.units)) if (prima[u.id] !== undefined && u.vita_cur < prima[u.id] && u.is_alive) {
      if (u.id === "player") dopo(0.3, () => animazione("colpito", 0.6)); else D.anim[u.id] = { tipo: "colpito", fino: now() + 0.9, t0: now() + 0.3 };
    }
    if (D.bs.wave_number !== ondata) { await setDifesa(); S.banner = { s: "ONDATA " + D.bs.wave_number, t: 2 }; D.bersaglio = null; }
    if (r.reward) { applicaPG(r.character); D.fine = { esito: D.bs.outcome, premio: r.reward }; D.log.push(D.bs.outcome === "victory" ? "DIFESA RIUSCITA!" : "Difesa fallita."); }
    if (D.bersaglio && !(D.bs.units[D.bersaglio] || {}).is_alive) D.bersaglio = null;
  } catch (e) { D.log.push("(" + e.message + ")"); }
  D.occupato = false; D.menu = "base"; D.pagina = 0;
}
async function abbandonaDifesa() {
  try { await api(`/characters/${S.pgId}/defense/abandon`, { battle_state: D.bs }); } catch (e) {}
  esciDifesa();
  apriModale({ titolo: "RITIRATA", testo: "Ti sei ritirato dal campo. Nessuna ricompensa per una resa volontaria.", bottoni: [chiudiB] });
}
function esciDifesa() {
  const r = D.ritorno; D = null; S.anim = null; S.modo = "gioco";
  S.costume = IMG.sprite[r.costume] ? r.costume : "civile";
  entraScena(r.scena, [r.px, r.py], true);
}
function concludiDifesa() {
  const f = D.fine; esciDifesa();
  apriModale({ titolo: f.esito === "victory" ? "DIFESA RIUSCITA" : "DIFESA FALLITA",
    testo: `Dracme guadagnate: ${f.premio.denaro}` + (f.premio.cosmo_max ? `\nCosmo massimo: +${f.premio.cosmo_max}` : ""), bottoni: [chiudiB] });
}
function bottoniDifesa() {
  if (D.fine) return [{ label: "Continua", fai: concludiDifesa, colore: COL.oroChiaro }];
  if (D.occupato) return [];
  const io = D.bs.units.player;
  if (!io.is_alive || turnoDi(D.bs) !== "player") return [{ label: "Abbandona", colore: COL.rosso, fai: abbandonaDifesa }];
  const pronto = D.area || D.bersaglio;
  const tec = [{ name: "Attacco Base", power: 20 }, ...(io.techniques || [])].map(t => ({ label: `${t.name.slice(0, 15)} ${t.power}`,
    fai: pronto ? () => azioneDifesa({ action: "attacca", technique_name: t.name, technique_power: t.power, technique_type: t.tech_type || null,
      target_mode: D.area ? "area" : "singolo", target_id: D.area ? null : D.bersaglio }) : null }));
  return [{ label: D.area ? "Bersaglio: tutto campo" : "Bersaglio: singolo", colore: COL.ciano, fai: () => { D.area = !D.area; } },
    ...tec, { label: "Difenditi", fai: () => azioneDifesa({ action: "difendi" }) }, { label: "Carica il Cosmo", fai: () => azioneDifesa({ action: "carica" }) },
    { label: "Abbandona", colore: COL.rosso, fai: abbandonaDifesa }];
}
function unitaA(mx, my) {
  for (const u of Object.values(D.bs.units)) {
    if (!u.is_alive || u.side !== "enemies") continue;
    const [x, y] = D.pos[u.id], s = scalaA(y);
    if (Math.abs(mx - x) < 26 * s && my < y + 4 && my > y - ALT_RIF * s) return u.id;
  }
  return null;
}
function difesaClick(ux, uy, mx, my) {
  if (my < SH) { const id = unitaA(mx, my); if (id && !D.fine) { D.bersaglio = id; D.area = false; } return; }
  for (const b of LOTTA_BOT) if (dentro(b, ux, uy)) { b.fai(); return; }
}
function disegnaDifesa() {
  const t = now(), cur = turnoDi(D.bs);
  const unita = Object.values(D.bs.units).filter(u => u.is_alive || u.side === "allies").sort((a, b) => D.pos[a.id][1] - D.pos[b.id][1]);
  for (const u of unita) {
    const set = D.sets[u.id], [x, y] = D.pos[u.id], s = scalaA(y), verso = u.side === "allies" ? 1 : -1;
    let f;
    if (u.id === "player") f = u.is_alive ? frameCorrente() : set.frames[seq(set, "ko", "fermo")[0]];
    else {
      const a = D.anim[u.id];
      if (!u.is_alive) f = set.frames[seq(set, "ko", "fermo")[0]];
      else if (a && t >= a.t0 && t < a.fino) { const q = seq(set, a.tipo, "fermo"); f = set.frames[q[Math.floor((t - a.t0) * 6) % q.length]]; }
      else f = set.frames[set.pose.fermo[0]];
    }
    ombra(x, y, s);
    disegnaFigura(set, f, x, y, s * set.fattore, verso);
    if (!u.is_alive) continue;
    // barre sopra la testa; triangolo oro = turno, rosso = bersaglio
    const top = y - ALT_RIF * s * 1.02 - 10, w = 40;
    ctx.fillStyle = u.id === "player" ? COL.oro : "#05060d"; ctx.fillRect(x - w / 2 - 1, top - 1, w + 2, 7);
    ctx.fillStyle = "#b8342c"; ctx.fillRect(x - w / 2, top, w * Math.max(0, u.vita_cur) / u.vita_max, 2);
    ctx.fillStyle = "#6a5acd"; ctx.fillRect(x - w / 2, top + 3, w * Math.max(0, u.cosmo_cur) / u.cosmo_max, 2);
    const segno = (col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 5, top - 10); ctx.lineTo(x + 5, top - 10); ctx.lineTo(x, top - 4); ctx.fill(); };
    if (u.id === cur && !D.fine) segno(COL.oroChiaro);
    else if (u.id === D.bersaglio || (D.area && u.side === "enemies")) segno(COL.rosso);
  }
}
function disegnaDifesaHUD() {
  const b = D.bs;
  box(150, 4, 166, 27);
  testo(b.setting.slice(0, 30), 155, 8, COL.oroChiaro);
  testo(`Ondata ${b.wave_number}/${b.total_waves} · round ${b.round_number}`, 155, 18, COL.dim);
}

// ---------- comparse: personaggi visibili nelle scene ----------
// taverna: chi siede ai tavoli e il taverniere; arena: gli sfidanti (Cavalieri); piazze e villaggi:
// qualche passante. Sono cliccabili come gli oggetti (clic senza verbo = Parla).
const COMP = { scena: null, lista: [], roster: null, giro: 0 };
const BATTUTE = ["Bella giornata per allenarsi, vero?", "Hai sentito? All'arena c'è chi vince da settimane.",
  "Non ho tempo, devo tornare al mio posto.", "Il signore di queste terre non ama i perditempo.",
  "Dicono che in taverna si sentano le storie migliori.", "Il mio maestro diceva: il Cosmo non si spiega, si brucia.",
  "Stai attento a chi sfidi. Qui nessuno perdona.", "Ci si vede in giro, guerriero."];
async function rosterComparse() {
  if (!COMP.roster) COMP.roster = await api("/roster");
  return COMP.roster;
}
// punti lungo il fondo dell'area camminabile (frazioni della larghezza, a una profondità 0..1)
function puntoScena(fx, fy) {
  const P = S.scena.walk, [y0, y1] = estremiY(P), y = y0 + (y1 - y0) * fy, [xl, xr] = bordiA(y, P);
  return [xl + (xr - xl) * fx, y];
}
async function nuovaComparsa(info, x, y, azioni) {
  const set = await preparaRivale({ name: info.nome, armor_name: info.armor_name, divinity: info.divinity, faction: info.faction }, azioni.tunica ? "spar" : "arena");
  return { nome: info.nome, set, x, y, tx: x, ty: y, verso: x < S.px ? 1 : -1, vaga: !!azioni.vaga, ...azioni };
}
async function popolaScena() {
  const sc = S.scena, giro = ++COMP.giro;
  COMP.scena = sc.id; COMP.lista = [];
  if (!S.pg || !API.online || L || D) return;
  const tipo = sc.tipo || { taverna: "taverna", arena: "arena", colle_villaggio: "approdo", piazza_grande_tempio: "approdo" }[sc.id];
  if (!tipo || !["taverna", "arena", "approdo"].includes(tipo)) return;
  const lista = [];
  try {
    const roster = await rosterComparse(), perArmatura = Object.fromEntries(roster.map(r => [r.armor_name, r]));
    const divinita = sc.regno ? REGNI[sc.regno].divinita : "Athena";
    const info = (armor, nome) => { const r = perArmatura[armor] || {}; return { nome: nome || r.npc_name || armor, armor_name: armor, divinity: r.divinity, faction: r.faction }; };
    if (tipo === "taverna") {
      const m = await api(`/characters/${S.pgId}/tavern-map/${encodeURIComponent(divinita)}`);
      const parla = armor => () => { TAV.regno = divinita; apriModale({ titolo: "TAVERNA", testo: "", bottoni: [] }); inModale(() => apriConversazione(armor)); };
      const seduti = m.tables.flatMap(t => t.occupants).slice(0, 4);
      const fx = [0.3, 0.5, 0.7, 0.88];
      for (let i = 0; i < seduti.length; i++) {
        const [x, y] = puntoScena(fx[i], 0.05 + 0.1 * (i % 2));
        lista.push(await nuovaComparsa(info(seduti[i].armor_name, seduti[i].npc_name), x, y, { parla: parla(seduti[i].armor_name),
          guarda: `${seduti[i].npc_name}, ${seduti[i].armor_name}.` }));
      }
      const [bx, by] = puntoScena(0.08, 0.15);
      lista.push(await nuovaComparsa({ nome: m.bartender.name, armor_name: "", divinity: "", faction: "" }, bx, by,
        { parla: parla(m.bartender.armor_name), guarda: `${m.bartender.name}, il taverniere.`, tunica: true }));
    } else if (tipo === "arena") {
      if (!S.pg.is_knight) return;
      const c = (await api(`/characters/${S.pgId}/arena/candidates?difficulty=medio`, {})).candidates.slice(0, 3);
      for (let i = 0; i < c.length; i++) {
        const o = c[i], [x, y] = puntoScena(0.2 + 0.3 * i, 0.02);
        const sfida = () => apriModale({ titolo: o.name.toUpperCase(), testo: `${o.divinity}, ${o.faction}, livello ${o.armor_level}.\nVita ${o.vita_max}, Cosmo ${o.cosmo_max}.\n\n«Cerchi uno scontro?»`,
          bottoni: [{ label: "Sfidalo", colore: COL.oroChiaro, fai: () => inModale(async () => {
            const bs = (await api(`/characters/${S.pgId}/arena/opponent`, { opponent: o })).battle_state;
            await iniziaLotta("arena", bs); chiudiModale(); }) }, { label: "Non ora", fai: chiudiModale }] });
        lista.push(await nuovaComparsa({ nome: o.name, armor_name: o.armor_name, divinity: o.divinity, faction: o.faction }, x, y,
          { parla: sfida, usa: sfida, guarda: `${o.name}: aspetta uno sfidante.` }));
      }
    } else {
      const gente = roster.filter(r => r.divinity === divinita && r.npc_name && r.npc_status !== "training" && !r.claimed_by_knight_id);
      for (let i = 0; i < Math.min(2, gente.length); i++) {
        const r = gente[Math.floor(Math.random() * gente.length)], [x, y] = puntoScena(0.25 + 0.5 * i, 0.3 + 0.4 * Math.random());
        lista.push(await nuovaComparsa(info(r.armor_name, r.npc_name), x, y, { vaga: true,
          parla: () => parla(`«${BATTUTE[Math.floor(Math.random() * BATTUTE.length)]}»`), guarda: `${r.npc_name}, ${r.armor_name}.` }));
      }
    }
  } catch (e) { console.warn("comparse:", e.message); }
  if (giro === COMP.giro && COMP.scena === S.scena.id && !L && !D) COMP.lista = lista;
}
function aggiornaComparse(dt) {
  for (const c of COMP.lista) {
    if (c.vaga && Math.hypot(c.tx - c.x, c.ty - c.y) < 1 && Math.random() < dt * 0.25) [c.tx, c.ty] = puntoScena(0.1 + 0.8 * Math.random(), 0.1 + 0.8 * Math.random());
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), v = 40 * dt;
    if (d > 1) { c.verso = dx >= 0 ? 1 : -1; if (d <= v) { c.x = c.tx; c.y = c.ty; } else { c.x += dx / d * v; c.y += dy / d * v; } }
    else if (!c.vaga) c.verso = S.px >= c.x ? 1 : -1;
  }
}
function frameComparsa(c) {
  const t = now();
  if (Math.hypot(c.tx - c.x, c.ty - c.y) > 1) { const q = cicloCammina(c.set, "cammina"); return c.set.frames[q[Math.floor(t * 7) % q.length]]; }
  return c.set.frames[c.set.pose.fermo[0]];
}
// le comparse come oggetti cliccabili: un rettangolo intorno alla figura
function comparsaA(x, y) {
  for (const c of [...COMP.lista].sort((a, b) => b.y - a.y)) {
    const s = scalaA(c.y), w = 30 * s, h = ALT_RIF * s;
    if (x >= c.x - w / 2 && x <= c.x + w / 2 && y >= c.y - h && y <= c.y + 4)
      return { id: "comparsa", nome: c.nome, rl: [c.x - w / 2, c.y - h, w, h], appr: [c.x + (S.px < c.x ? -28 : 28) * s, c.y],
               guarda: c.guarda, parla: c.parla, usa: c.usa, def: "parla" };
  }
  return null;
}
function disegnaConComparse() {
  const tutti = COMP.scena === S.scena.id ? COMP.lista.map(c => ({ y: c.y, f: () => {
    const s = scalaA(c.y); ombra(c.x, c.y, s); disegnaFigura(c.set, frameComparsa(c), c.x, c.y, s * c.set.fattore, c.verso); } })) : [];
  tutti.push({ y: S.py, f: disegnaSprite });
  tutti.sort((a, b) => a.y - b.y).forEach(o => o.f());
}

// ---------- "?": cosa posso fare adesso ----------
function apriAiuto() {
  const p = S.pg, r = regnoPG(), casa = r ? REGNI[r].luogo : "il Santuario di Atena";
  const qui = S.scena.regno ? REGNI[S.scena.regno].luogo : "il Santuario di Atena";
  const righeA = [`Sei a: ${S.scena.nome} (${qui}). Casa tua è ${casa}.`, "",
    "Come si gioca: scegli un verbo in basso (Guarda, Parla, Usa…) e poi clicca su una cosa o una persona. Senza verbo, un clic guarda gli oggetti, parla con le persone e attraversa le uscite. Tasto S: la tua scheda.", ""];
  if (!p) righeA.push("Prima crea il tuo personaggio (tasto C).");
  else if (p.is_knight) righeA.push("Da Cavaliere puoi:",
    "- Campo d'addestramento: usa i bersagli per il programma della settimana.",
    "- Arena: gli sfidanti sono lì in piedi; parla con uno per sfidarlo.",
    "- Sala del Signore: parla al trono per le missioni, usalo per la gerarchia.",
    "- Taverna: parla con chi siede ai tavoli o con il taverniere.",
    "- Alloggio: il letto per riposare, il baule per l'armatura, il tavolo per il diario.",
    "- Al Santuario di Atena: la statua nel Tempio, per meditare.",
    "- La strada in fondo al villaggio porta nelle altre terre.");
  else if (p.apprentice_status === "soldier") righeA.push("Da Soldato Semplice: al campo d'addestramento trovi i turni di servizio (guardia, pattuglia, reclute), che danno denaro.");
  else righeA.push("Da Apprendista: vai al campo d'addestramento e usa i bersagli. Lì il maestro ti guida, tappa dopo tappa, fino alla Prova Finale per conquistare l'armatura.",
    "Nel frattempo puoi riposare nell'alloggio, parlare in taverna e tenere il diario.");
  apriModale({ titolo: "COSA POSSO FARE?", testo: righeA.join("\n"), bottoni: [{ label: "Chiudi", fai: chiudiModale }] });
}
const BOTTONE_AIUTO = { x: 300, y: 34, w: 16, h: 12 };
function disegnaBottoneAiuto() {
  if (S.modo !== "gioco") return;
  const b = BOTTONE_AIUTO, ov = S.mouse.dentro && dentro(b, S.mouse.x / U, S.mouse.y / U);
  box(b.x, b.y, b.w, b.h, ov ? "#3a3016" : null); testo("?", b.x + 6, b.y + 3, COL.oroChiaro);
}

// ---------- combattimenti (arena, scontro di prova, Prova Finale) ----------
// Le regole restano sul server (POST .../arena/declare|react|move|retreat): qui lo scontro
// si disegna nella scena dell'arena, proiettando la griglia 10x10 del server sulla sabbia.
const MISCHIA = 2.0;                 // entro questa distanza funziona anche l'Attacco Base (server)
const DIFESA_BASE = 10;
const costoTecnica = t => (t.name === "Attacco Base" || !t.power) ? 0 : Math.max(1, Math.floor(t.power / 10));
const difensiva = t => (t.tech_type || "").toLowerCase().includes("difensiv");
const doppia = t => (t.tech_type || "").toLowerCase().includes("entrambe");
const COLORE_ELEMENTO = { fuoco: "#ff7043", ghiaccio: "#9fe4ff", acqua: "#4fc3f7", fulmine: "#fff176",
  vento: "#c5e1a5", terra: "#a1887f", luce: "#fffde7", oscurit: "#9575cd", veleno: "#81c784" };
function coloreElemento(tipo) {
  const t = (tipo || "").toLowerCase();
  for (const [k, c] of Object.entries(COLORE_ELEMENTO)) if (t.includes(k)) return c;
  return "#ffd54f";
}
let L = null;                        // scontro in corso
// x-estremi del poligono camminabile all'altezza y
function bordiA(y, P) {
  const xs = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
  }
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : [Math.min(...P.map(p => p[0])), Math.max(...P.map(p => p[0]))];
}
function estremiY(P) { const ys = P.map(p => p[1]); return [Math.min(...ys), Math.max(...ys)]; }
function grigliaAMondo(g) {
  const P = S.scena.walk, [y0, y1] = estremiY(P);
  const y = y0 + (y1 - y0) * (0.12 + 0.76 * g.y / 10);
  const [xl, xr] = bordiA(y, P);
  return [xl + (xr - xl) * (0.08 + 0.84 * g.x / 10), y];
}
function mondoAGriglia(x, y) {
  const P = S.scena.walk, [y0, y1] = estremiY(P);
  const gy = Math.max(0, Math.min(10, ((y - y0) / (y1 - y0) - 0.12) / 0.76 * 10));
  const [xl, xr] = bordiA(y, P);
  const gx = Math.max(0, Math.min(10, ((x - xl) / (xr - xl) - 0.08) / 0.84 * 10));
  return { x: Math.round(gx * 10) / 10, y: Math.round(gy * 10) / 10 };
}
// aspetto casuale ma fisso per ogni rivale (ricavato dal nome)
function aspettoRivale(nome) {
  let h = 2166136261;
  for (const c of nome) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const r = n => { h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return h % n; };
  const sesso = r(4) === 0 ? "F" : "M", st = stiliCapelli(sesso), rt = ritrattiSesso(sesso);
  return { sesso, capelli: st[r(st.length)].id, tintaCapelli: COLORI_CAPELLI[r(COLORI_CAPELLI.length)][1],
           tintaPelle: COLORI_PELLE[r(COLORI_PELLE.length)][1], ritratto: rt.length ? rt[r(rt.length)].id : null };
}
async function preparaRivale(avv, tipo) {
  // compagni d'addestramento (scontro di prova, Prova Finale): ancora senza armatura, in tunica
  const tunica = tipo === "spar" || tipo === "trial", a = aspettoRivale(avv.name);
  const t = tunica ? "T1_tunica" : tenutaDaArmatura(avv), c = tunica ? null : tintaDaArmatura(avv, t), g = a.sesso + "_" + t;
  await caricaGruppo(g);
  return costruisciSet(g, c ? { metallo: c } : {}, a);
}
async function tecnichePG() {
  let extra = [];
  try { extra = (await api(`/characters/${S.pgId}/custom-techniques`)).techniques || []; } catch (e) {}
  return (S.pg.techniques || []).concat(extra);
}
// avvia uno scontro: tipo = "arena" | "spar" | "trial"
async function iniziaLotta(tipo, bs, intro) {
  const rivale = await preparaRivale(bs.opponent, tipo);
  const tecniche = await tecnichePG();
  const ritorno = { scena: S.scena.id, px: S.px, py: S.py, costume: S.costume };
  entraScena(scenaArena(), [S.px, S.py], true);
  L = { tipo, bs, rivale, tecniche, log: [], menu: "base", pagina: 0, occupato: false, fine: null,
        ox: 0, oy: 0, otx: 0, oty: 0, overso: -1, oanim: null, raggio: null, ritorno };
  [L.ox, L.oy] = grigliaAMondo(bs.opponent_position);
  [L.otx, L.oty] = [L.ox, L.oy];
  [S.px, S.py] = grigliaAMondo(bs.player_position);
  S.camm = null; S.anim = null; S.vista = "lato"; S.verbo = null; S.coda = []; S.testo = null;
  if (S.pg.is_knight) S.costume = "armatura";
  const o = bs.opponent;
  L.log.push(`Si fa avanti ${o.name} (${o.divinity}, ${o.faction}, livello armatura ${o.armor_level}).`);
  if (intro) L.log.push(intro);
  if (tipo === "trial") L.log.push("È la Prova Finale: non puoi ritirarti.");
  S.banner = { s: { trial: "PROVA FINALE", spar: "SCONTRO DI PROVA", missione: "MISSIONE" }[tipo] || "ARENA", t: 2.4 };
  S.modo = "lotta";
}
const animaRivale = (tipo, dur) => { L.oanim = { tipo, fino: now() + dur, t0: now() }; };
// applica la risposta del server (declare / react / move)
function esitoLotta(r) {
  if (r.character) applicaPG(r.character);
  if (L.tipo === "arena" || S.pg.is_knight) S.costume = IMG.sprite.armatura ? S.costume : "civile";
  L.log.push(...(r.log || []));
  L.menu = "base"; L.pagina = 0;
  if (r.fight_over) {
    L.fine = { won: r.won, ...r };
    animazione(r.won ? "vittoria" : "ko", 9999); animaRivale(r.won ? "ko" : "vittoria", 9999);
    L.log.push(r.won ? "VITTORIA!" : "Sei stato sconfitto.");
    return;
  }
  const bs = r.battle_state; L.bs = bs;
  const [px, py] = grigliaAMondo(bs.player_position);
  if (Math.hypot(px - S.px, py - S.py) > 1) camminaA(px, py);
  [L.otx, L.oty] = grigliaAMondo(bs.opponent_position);
  const e = bs.last_effect;
  if (e && !r.solo_movimento) {
    const mio = e.attacker === "player";
    if (mio) animazione("attacco", 0.5); else animaRivale("attacco", 0.5);
    const tipoDif = e.outcome === "hit" ? "colpito" : e.outcome === "blocked" ? "parata" : null;
    if (tipoDif) dopo(0.25, () => { if (L) mio ? animaRivale(tipoDif, 0.6) : animazione(tipoDif, 0.6); });
    if (e.outcome !== "miss") L.raggio = { da: mio ? "p" : "o", col: coloreElemento(e.tech_type), fino: now() + 0.45 };
  }
  if (bs.pending_opponent_technique) {
    L.log.push(`Come rispondi a ${bs.pending_opponent_technique.name}?`);
  }
}
async function azioneLotta(fn, soloMovimento) {
  if (!L || L.occupato || L.fine) return;
  L.occupato = true;
  try { const r = await fn(); if (soloMovimento) r.solo_movimento = true; esitoLotta(r); }
  catch (e) { L.log.push("(" + e.message + ")"); }
  if (L) L.occupato = false;
}
const corpoTecnica = (pre, t) => ({ [pre + "_name"]: t.name, [pre + "_power"]: t.power, [pre + "_type"]: t.tech_type || null,
  [pre + "_launch_desc"]: t.launch_desc || null, [pre + "_effect_desc"]: t.effect_desc || null });
function attacca(t) {
  azioneLotta(() => api(`/characters/${S.pgId}/arena/declare`, { action: "attacca", battle_state: L.bs,
    technique_name: t.name, technique_power: t.power, technique_type: t.tech_type || null,
    technique_launch_desc: t.launch_desc || null, technique_effect_desc: t.effect_desc || null }));
}
function caricaCosmo() {
  animazione("carica", 1.2);
  azioneLotta(() => api(`/characters/${S.pgId}/arena/declare`, { action: "carica", battle_state: L.bs }));
}
function reagisci(azione, t) {
  const corpo = { action: azione, battle_state: L.bs };
  if (azione === "difenditi" && t) Object.assign(corpo, corpoTecnica("defense_technique", t));
  if (azione === "contrattacca" && t) Object.assign(corpo, corpoTecnica("counter_technique", t));
  azioneLotta(() => api(`/characters/${S.pgId}/arena/react`, corpo));
}
function muoviLotta(x, y) {
  if (L.bs.pending_opponent_technique) { L.log.push("Prima rispondi all'attacco."); return; }
  const g = mondoAGriglia(x, y);
  azioneLotta(() => api(`/characters/${S.pgId}/arena/move`, { x: g.x, y: g.y, battle_state: L.bs }), true);
}
async function ritirati() {
  if (L.occupato) return;
  L.occupato = true;
  try { applicaPG((await api(`/characters/${S.pgId}/arena/retreat`, {})).character); }
  catch (e) { L.log.push("(" + e.message + ")"); L.occupato = false; return; }
  esciLotta("Mi ritiro dallo scontro. Un'altra volta.");
}
function esciLotta(frase) {
  const r = L.ritorno; L = null; S.anim = null;
  S.modo = "gioco"; S.costume = IMG.sprite[r.costume] ? r.costume : "civile";
  if (!S.pg.is_knight && S.costume === "armatura") S.costume = "civile";
  entraScena(r.scena, [r.px, r.py], true);
  if (frase) parla(frase);
}
// fine dello scontro: cosa succede dipende dal tipo
function concludiLotta() {
  const f = L.fine, tipo = L.tipo;
  esciLotta();
  if (tipo === "missione") {
    if (f.mission_completed) { inModale(async () => { await aggiornaPG(); fineMissione(f.mission_ending_text, f.tournament_champion === false); });
      apriModale({ titolo: "MISSIONE", testo: "", bottoni: [] }); return; }
    apriModale({ titolo: f.won ? "SCONTRO VINTO" : "SCONTRO PERSO", testo: f.won ? "Hai vinto lo scontro. La missione prosegue." : "Sei stato sconfitto: puoi ritentare, o abbandonare la missione.",
      bottoni: [continua(), chiudiB] });
    return;
  }
  if (tipo === "arena") { parla(f.won ? "Vittoria! Al Santuario parleranno di questo scontro." : "Sconfitto... la prossima volta andrà meglio."); return; }
  if (tipo === "spar") {
    apriModale({ titolo: f.won ? "SCONTRO VINTO" : "SCONTRO PERSO",
      testo: (f.won ? "Hai avuto la meglio sul tuo compagno." : "Il tuo compagno ha avuto la meglio, ma hai imparato molto.") + "\n\nL'addestramento prosegue comunque.",
      bottoni: [{ label: "Torna dal maestro", fai: () => inModale(async () => { await aggiornaPG(); await apriPercorso(); }) }] });
    return;
  }
  // Prova Finale
  if (f.won) {
    apriModale({ titolo: "SEI UN CAVALIERE", testo: `Hai superato la Prova Finale. L'armatura ${S.pg.armor_name} ora è tua: la trovi nel baule della tua camera.`,
      bottoni: [{ label: "Avanti", fai: () => inModale(async () => { await aggiornaPG(); await costruisciCostumi(); chiudiModale(); }) }] });
    return;
  }
  sceltaDopoProva(f.companion_fates);
}
const testoDestini = d => d && d.length ? "\n\n" + d.join("\n") : "";
function sceltaDopoProva(destini) {
  const fatto = (titolo, testo) => apriModale({ titolo, testo, bottoni: [{ label: "Chiudi", fai: chiudiModale }] });
  apriModale({ titolo: "PROVA FALLITA", testo: "Hai fallito la Prova Finale. Cosa farai adesso?" + testoDestini(destini), bottoni: [
    { label: "Ritenta", fai: () => inModale(async () => {
        await api(`/characters/${S.pgId}/training-path/trial/retry`, {}); await aggiornaPG();
        fatto("SI RIPARTE", "Torni ad allenarti per qualche tappa, poi potrai ritentare la Prova."); }) },
    { label: "Riaddestrati altrove", fai: () => inModale(async () => {
        const r = await api(`/characters/${S.pgId}/training-path/trial/retrain`, {}); await aggiornaPG(); await costruisciCostumi();
        fatto("UNA NUOVA STRADA", `Ora ti addestri per: ${r.new_armor_name}.` + testoDestini(r.companion_fates)); }) },
    { label: "Diventa Soldato Semplice", fai: () => inModale(async () => {
        const r = await api(`/characters/${S.pgId}/training-path/trial/become-soldier`, {}); await aggiornaPG();
        fatto("SOLDATO SEMPLICE", "Rinunci all'armatura e servi il Santuario come soldato." + testoDestini(r.companion_fates)); }) },
    { label: "Rinuncia alla vita", colore: COL.rosso, fai: () => apriModale({ titolo: "SEI SICURO?",
        testo: "La morte è definitiva: il personaggio viene cancellato per sempre.", bottoni: [
        { label: "Sì, è la fine", colore: COL.rosso, fai: () => inModale(async () => {
            await api(`/characters/${S.pgId}/training-path/trial/die`, {});
            S.pgId = null; S.pg = null; S.aspetto = null; S.scena = null; chiudiModale();
            try { localStorage.removeItem(SALVA_CHIAVE); } catch (e) {}
            apriCreazione(); }) },
        { label: "No, torna indietro", fai: () => sceltaDopoProva(destini) }] }) }] });
}

// --- disegno dello scontro ---
function frameRivale() {
  const set = L.rivale, a = L.oanim, t = now();
  if (a && t < a.fino) { const q = seq(set, a.tipo, "fermo"); return set.frames[q[Math.floor((t - a.t0) * 6) % q.length]]; }
  if (Math.hypot(L.otx - L.ox, L.oty - L.oy) > 1) { const c = cicloCammina(set, "cammina"); return set.frames[c[Math.floor(t * 8) % c.length]]; }
  return set.frames[set.pose.fermo[0]];
}
function aggiornaLotta(dt) {
  const dx = L.otx - L.ox, dy = L.oty - L.oy, d = Math.hypot(dx, dy), v = 150 * dt;
  if (d <= v) { L.ox = L.otx; L.oy = L.oty; } else { L.ox += dx / d * v; L.oy += dy / d * v; }
  if (!S.camm) S.verso = L.ox >= S.px ? 1 : -1;
  L.overso = S.px >= L.ox ? 1 : -1;
}
function disegnaCombattenti() {
  const pset = IMG.sprite[S.costume], sp = scalaA(S.py), so = scalaA(L.oy);
  // a distanza di mischia le due figure si sovrapporrebbero: solo nel disegno le teniamo un passo più in là
  let px = S.px, ox = L.ox;
  const min = 46 * (sp + so) / 2, dx = ox - px;
  if (Math.abs(dx) < min && Math.abs(L.oy - S.py) < 30) { const m = (px + ox) / 2, sgn = dx >= 0 ? 1 : -1; px = m - sgn * min / 2; ox = m + sgn * min / 2; }
  const io = () => { ombra(px, S.py, sp); disegnaFigura(pset, frameCorrente(), px, S.py, sp * pset.fattore, S.verso); };
  const lui = () => { ombra(ox, L.oy, so); disegnaFigura(L.rivale, frameRivale(), ox, L.oy, so * L.rivale.fattore, L.overso); };
  if (S.py < L.oy) { io(); lui(); } else { lui(); io(); }
  if (L.raggio && now() < L.raggio.fino) {
    const a = [px, S.py - ALT_RIF * 0.6 * sp], b = [ox, L.oy - ALT_RIF * 0.6 * so];
    const [da, a2] = L.raggio.da === "p" ? [a, b] : [b, a];
    ctx.globalAlpha = 0.85; ctx.strokeStyle = L.raggio.col; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(da[0], da[1]); ctx.lineTo(a2[0], a2[1]); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = "#ffffff"; ctx.stroke(); ctx.globalAlpha = 1;
  }
}
function disegnaRivaleHUD() {
  const o = L.bs.opponent, bout = L.bs.bout;
  box(196, 4, 120, bout ? 49 : 38);
  // scontro di prova / Prova Finale: conta i colpi a segno, non la Vita
  if (bout) testo(`Colpi a segno: tu ${bout.hits_player} - ${bout.hits_opponent} (a ${bout.limit})`, 201, 40, COL.oroChiaro);
  testo(o.name.length > 22 ? o.name.slice(0, 21) + "…" : o.name, 201, 7, COL.oroChiaro);
  testo("VITA", 201, 18, COL.rosso); barra(234, 18, 76, 7, Math.max(0, o.vita_cur) / o.vita_max, "#b8342c", "#f08a6a");
  testo("COSMO", 201, 29, COL.ciano); barra(234, 29, 76, 7, Math.max(0, o.cosmo_cur) / o.cosmo_max, "#6a5acd", "#b9b4f2");
}
// pannello comandi dello scontro: pulsanti a sinistra, cronaca a destra
const LOTTA_BOT = [];
function bottoniLotta() {
  if (L.fine) return [{ label: "Continua", fai: concludiLotta, colore: COL.oroChiaro }];
  if (L.occupato) return [];
  const p = S.pg, pp = L.bs.player_position, op = L.bs.opponent_position, dist = Math.hypot(pp.x - op.x, pp.y - op.y);
  const offensive = [{ name: "Attacco Base", power: 20 }].concat(L.tecniche.filter(t => !difensiva(t) || doppia(t)));
  const voce = (t, fai) => {
    const c = costoTecnica(t), ok = p.cosmo_cur >= c && (t.name !== "Attacco Base" || dist <= MISCHIA);
    const lontano = t.name === "Attacco Base" && dist > MISCHIA;
    return { label: lontano ? "Attacco Base: avvicinati" : `${t.name.slice(0, 15)} ${t.power}${c ? " (" + c + ")" : ""}`, fai: ok ? fai : null };
  };
  const indietro = { label: "< Indietro", fai: () => { L.menu = "base"; L.pagina = 0; } };
  if (L.bs.pending_opponent_technique) {
    if (L.menu === "difesa") return [{ label: `Difesa Base ${DIFESA_BASE}`, fai: () => reagisci("difenditi", { name: "Difesa Base", power: DIFESA_BASE }) }]
      .concat(L.tecniche.filter(difensiva).map(t => ({ label: `${t.name.slice(0, 15)} ${t.power}`, fai: () => reagisci("difenditi", t) })), [indietro]);
    if (L.menu === "contro") return offensive.map(t => voce(t, () => reagisci("contrattacca", t))).concat([indietro]);
    return [{ label: "Difenditi", fai: () => { L.menu = "difesa"; L.pagina = 0; } },
            { label: "Contrattacca", fai: () => { L.menu = "contro"; L.pagina = 0; } },
            { label: "Incassa il colpo", fai: () => reagisci("incassa") }];
  }
  const carico = (L.bs.player_charged_turns || 0) > 0;
  // oltre metà dei Punti Movimento in un round non si attacca più (server): resta solo chiudere il turno
  const stanco = (L.bs.player_moved_this_round || 0) > (p.movement_points || 3) * 0.5;
  const lista = stanco ? [] : offensive.map(t => voce(t, () => attacca(t)));
  if (stanco || dist > MISCHIA) lista.unshift({ label: "Fine del turno", colore: COL.oroChiaro, fai: () => attacca({ name: "Attacco Base", power: 20 }) });
  lista.push({ label: carico ? `Carico (${L.bs.player_charged_turns} turni)` : "Carica il Cosmo",
               fai: p.senses && p.senses.sesto && !carico ? caricaCosmo : null });
  if (L.tipo !== "trial") lista.push({ label: "Ritirati", fai: ritirati });
  return lista;
}
function disegnaPannelloComandi(st, tutti, aiuto) {
  const Y = USH;
  ctx.fillStyle = COL.navy; ctx.fillRect(0, Y, UW, UH - Y);
  ctx.fillStyle = COL.oro; ctx.fillRect(0, Y, UW, 1);
  LOTTA_BOT.length = 0;
  const PER = 8, pagine = Math.max(1, Math.ceil(tutti.length / PER));
  st.pagina = Math.min(st.pagina, pagine - 1);
  const vis = tutti.slice(st.pagina * PER, (st.pagina + 1) * PER);
  const ux = S.mouse.x / U, uy = S.mouse.y / U;
  vis.forEach((b, i) => {
    const r = { x: 4 + Math.floor(i / 4) * 92, y: Y + 4 + (i % 4) * 13, w: 90, h: 12, fai: b.fai };
    const ov = b.fai && S.mouse.dentro && dentro(r, ux, uy);
    ctx.fillStyle = ov ? "#3a3016" : COL.navy2; ctx.fillRect(r.x, r.y, r.w, r.h);
    testo(b.label, r.x + 3, r.y + 3, !b.fai ? "#4a4868" : (ov ? COL.oroChiaro : (b.colore || COL.testo)));
    if (b.fai) LOTTA_BOT.push(r);
  });
  if (pagine > 1) {
    const r = { x: 188, y: Y + 4, w: 12, h: 51, fai: () => { st.pagina = (st.pagina + 1) % pagine; } };
    ctx.fillStyle = COL.navy2; ctx.fillRect(r.x, r.y, r.w, r.h); testo(">", r.x + 3, r.y + 22, COL.oroChiaro); LOTTA_BOT.push(r);
  }
  if (st.occupato) testo("...", 8, Y + 22, COL.dim);
  // cronaca: le ultime righe (clic = cronaca completa)
  box(204, Y + 2, 112, 54);
  const rl = [];
  for (const m of st.log.slice(-6)) rl.push(...righe(m, 104));
  const ult = rl.slice(-6);
  ult.forEach((r, i) => testo(r, 208, Y + 6 + i * 8, i === ult.length - 1 ? COL.testo : COL.dim));
  LOTTA_BOT.push({ x: 204, y: Y + 2, w: 112, h: 54, fai: () => apriModale({ titolo: "CRONACA DELLO SCONTRO", testo: st.log.join("\n"),
    bottoni: [{ label: "Chiudi", fai: chiudiModale }] }) || (MOD.attivo.pagina = 999) });
  if (aiuto) testo(aiuto, 6, Y - 9, COL.dim);
}
function disegnaPannelloLotta() {
  disegnaPannelloComandi(L, bottoniLotta(), !L.fine && !L.occupato && !L.bs.pending_opponent_technique ? "Clic sulla sabbia per muoverti" : "");
}
function disegnaPannelloDifesa() {
  const mio = D.bs.units.player.is_alive && turnoDi(D.bs) === "player" && !D.fine && !D.occupato;
  disegnaPannelloComandi(D, bottoniDifesa(), mio && !D.area ? "Clic su un nemico per sceglierlo come bersaglio" : "");
}
function lottaClick(ux, uy, mx, my) {
  if (my < SH) { if (!L.fine && !L.occupato) muoviLotta(mx, my); return; }
  for (const b of LOTTA_BOT) if (dentro(b, ux, uy)) { b.fai(); return; }
}
// inizio degli scontri: arena (Cavalieri) e percorso dell'Apprendista
function sfidaArena() {
  const chiudi = { label: "Chiudi", fai: chiudiModale };
  const scelta = async diff => {
    const c = (await api(`/characters/${S.pgId}/arena/candidates?difficulty=${diff}`, {})).candidates;
    apriModale({ titolo: `SFIDANTI (${diff.toUpperCase()})`,
      testo: c.map((o, i) => `${i + 1}. ${o.name}\n   ${o.divinity}, ${o.faction} · livello ${o.armor_level} · Vita ${o.vita_max} · Cosmo ${o.cosmo_max}`).join("\n"),
      bottoni: c.map((o, i) => ({ label: `Sfida ${i + 1}`, fai: () => inModale(async () => {
        const bs = (await api(`/characters/${S.pgId}/arena/opponent`, { opponent: o })).battle_state;
        await iniziaLotta("arena", bs); chiudiModale(); }) }))
        .concat([{ label: "Altri sfidanti", fai: () => inModale(() => scelta(diff)) }, chiudi]) });
  };
  apriModale({ titolo: "ARENA DEL SANTUARIO", testo: "Quanto vuoi rischiare? Più forte è lo sfidante, più fama e denaro porta la vittoria.",
    bottoni: ["facile", "medio", "difficile"].map(d => ({ label: d[0].toUpperCase() + d.slice(1), fai: () => inModale(() => scelta(d)) })).concat([chiudi]) });
}
async function iniziaDaPercorso(tipo) {
  const url = tipo === "spar" ? "training-path/spar/start" : "training-path/trial/start";
  const bs = (await api(`/characters/${S.pgId}/${url}`, {})).battle_state;
  await iniziaLotta(tipo, bs); chiudiModale();
}

// ---------- creazione del personaggio ----------
// Schermo intero: sfondo della stanza (640x357), ritratto nello specchio a sinistra,
// anteprima animata sul cerchio, pannello delle scelte a destra (spazio interfaccia).
const CR = {
  sesso: "M", stile: 0, capelli: 0, pelle: 0, ritratto: 0, tenuta: 0, posa: 0,
  set: null, ritrattoImg: null, inAttesa: false, errore: "", t0: 0, bottoni: [], turno: 0,
  // con il server: personaggi esistenti (sel = -1: nuovo) e armature sceglibili al livello 1
  lista: [], sel: -1, armature: [], arma: 0, dettaglio: null, erroreServer: "",
  origini: [], origine: 0,       // provenienza (paese): dà l'affinità elementale
};
// armatura mostrata in anteprima: quella del personaggio scelto, o il destino scelto per il nuovo
function armaturaCreazione() {
  if (!API.online) return null;
  if (CR.sel >= 0) return CR.dettaglio && CR.dettaglio.armor;
  return CR.armature[CR.arma] || null;
}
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
  const turno = ++CR.turno;
  CR.inAttesa = true;
  try {
    if (API.online && CR.sel >= 0 && (!CR.dettaglio || CR.dettaglio.id !== CR.lista[CR.sel].id)) {
      CR.dettaglio = await api(`/characters/${CR.lista[CR.sel].id}`);
      if (turno !== CR.turno) return;
    }
    const a = aspettoDaScelte(), arm = armaturaCreazione();
    let g = CR.sesso + "_" + TENUTE_ANTEPRIMA[CR.tenuta][0], tinte = {};
    if (arm) {                                // anteprima con l'armatura vera e il suo colore
      const t = tenutaDaArmatura(arm), c = tintaDaArmatura(arm, t);
      g = CR.sesso + "_" + t; if (c) tinte = { metallo: c };
    }
    await caricaGruppo(g);
    if (turno !== CR.turno) return;          // nel frattempo è cambiata la scelta: vale l'ultima
    CR.set = costruisciSet(g, tinte, a);
    CR.ritrattoImg = costruisciRitratto(a);
    CR.errore = "";
  } catch (e) { CR.errore = "Errore: " + e.message; console.error(e); }
  finally { if (turno === CR.turno) CR.inAttesa = false; }
}
async function caricaListeCreazione() {
  if (!API.online) return;
  try {
    CR.lista = await api("/characters");                 // una chiamata alla volta: il server usa SQLite
    CR.armature = await api("/armors?player_level=1");
    // solo le armature libere: quelle già portate da un altro personaggio il server le rifiuta
    const prese = new Set((await api("/roster")).filter(r => r.claimed_by_knight_id).map(r => r.armor_name));
    CR.armature = CR.armature.filter(a => !prese.has(a.name));
    if (!CR.origini.length) {
      const geo = await api("/geo-origins");
      for (const regioni of Object.values(geo)) for (const r of Object.values(regioni)) for (const p of r.countries) CR.origini.push({ paese: p, elemento: r.element });
      CR.origine = Math.max(0, CR.origini.findIndex(o => o.paese === "Grecia"));
    }
    CR.erroreServer = "";
  } catch (e) { CR.erroreServer = "Server: " + e.message; CR.lista = []; CR.armature = []; }
  CR.sel = S.pgId ? CR.lista.findIndex(c => c.id === S.pgId) : -1;
}
// passa a un personaggio esistente (o al nuovo): sesso, nome e aspetto salvato
function selezionaPersonaggio(i) {
  CR.sel = i; CR.dettaglio = null;
  if (i < 0) { S.nome = ""; return; }
  const c = CR.lista[i], a = aspettiSalvati()[c.id];
  S.nome = c.raw_name;
  if (c.gender === "M" || c.gender === "F") CR.sesso = c.gender;
  if (a) caricaScelte(a);
}
function caricaScelte(a) {
  CR.sesso = a.sesso;
  CR.stile = Math.max(0, stiliCapelli(a.sesso).findIndex(x => x.id === a.capelli));
  CR.capelli = Math.max(0, COLORI_CAPELLI.findIndex(x => x[1] === a.tintaCapelli));
  CR.pelle = Math.max(0, COLORI_PELLE.findIndex(x => x[1] === a.tintaPelle));
  CR.ritratto = Math.max(0, ritrattiSesso(a.sesso).findIndex(x => x.id === a.ritratto));
}
async function apriCreazione() {
  S.modo = "crea"; CR.inAttesa = true;
  await caricaListeCreazione();
  if (S.aspetto) {                                         // ripropone le scelte già fatte
    caricaScelte(S.aspetto);
  }
  CR.t0 = now();
  aggiornaAnteprima();
}
const giro = (v, n, d) => (v + d + n) % n;
const AZIONI_CR = {
  sesso: d => { if (CR.sel >= 0) return; CR.sesso = CR.sesso === "M" ? "F" : "M"; CR.stile = 0; CR.ritratto = 0; },
  destino: d => { if (CR.sel < 0 && CR.armature.length) CR.arma = giro(CR.arma, CR.armature.length, d); },
  personaggio: d => { selezionaPersonaggio(giro(CR.sel + 1, CR.lista.length + 1, d) - 1); },
  stile: d => { CR.stile = giro(CR.stile, stiliCapelli(CR.sesso).length, d); },
  ritratto: d => { CR.ritratto = giro(CR.ritratto, ritrattiSesso(CR.sesso).length, d); },
  tenuta: d => { CR.tenuta = giro(CR.tenuta, TENUTE_ANTEPRIMA.length, d); },
  posa: d => { CR.posa = giro(CR.posa, POSE_ANTEPRIMA.length, d); CR.t0 = now(); },
  origine: d => { if (CR.origini.length) CR.origine = giro(CR.origine, CR.origini.length, d); }
};
async function confermaCreazione() {
  if (CR.inAttesa) return;
  if (!S.nome.trim()) { CR.errore = "Scegli un nome."; focusNome(); return; }
  S.nome = S.nome.trim();
  S.aspetto = aspettoDaScelte();
  CR.inAttesa = true;
  try {
    if (API.online) {
      const prima = S.pgId;
      if (CR.sel < 0) {                       // nuovo personaggio nel gioco vero
        if (!CR.armature.length) { await caricaListeCreazione(); if (!CR.armature.length) throw new Error("nessuna armatura disponibile dal server"); }
        applicaPG(await api("/characters", { raw_name: S.nome, armor_name: CR.armature[CR.arma].name, gender: CR.sesso,
          skin_tone: COLORI_PELLE[CR.pelle][0], hair_color: COLORI_CAPELLI[CR.capelli][0],
          origin: CR.origini.length ? CR.origini[CR.origine].paese : "" }));
      } else {
        S.pgId = CR.lista[CR.sel].id; await aggiornaPG();
      }
      salvaAspetto(S.pgId, S.aspetto);
      if (S.pgId !== prima) { S.scena = null; S.costume = "civile"; }   // altro personaggio: si riparte dalla piazza
    }
    await costruisciCostumi();
  } catch (e) { CR.errore = "Errore: " + e.message; CR.inAttesa = false; return; }
  CR.inAttesa = false;
  inputNome.blur();
  S.modo = "gioco";
  if (regnoPG() && (!S.scena || !S.scena.regno)) {
    S.visita = false; entraScena(scenaCasa(), arrivoScena(scenaCasa()));
    parla(`${REGNI[regnoPG()].luogo}. Qui comincia il mio addestramento.`);
  } else if (!S.scena) {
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
  if (API.online && CR.lista.length) {         // scelta: nuovo cavaliere o uno già esistente
    const nome = CR.sel < 0 ? "NUOVO CAVALIERE" : CR.lista[CR.sel].raw_name.toUpperCase() + " (salvato)";
    for (const [x, d, sg] of [[73, -1, "<"], [238, 1, ">"]]) {
      const b = { x, y: 6, w: 9, h: 11, fai: () => { AZIONI_CR.personaggio(d); aggiornaAnteprima(); } };
      CR.bottoni.push(b); testo(sg, x + 2, 8, COL.oroChiaro);
    }
    testo(nome, Math.round(160 - ctx.measureText(nome).width / 2), 8, COL.oroChiaro);
  } else {
    const tit = "CREAZIONE DEL CAVALIERE";
    testo(tit, Math.round(160 - ctx.measureText(tit).width / 2), 8, COL.oroChiaro);
  }
  box(204, 24, 112, 172);
  // nome
  testo("Nome", 210, 30, COL.dim);
  const bn = { x: 210, y: 39, w: 100, h: 12, fai: () => { if (CR.sel < 0) focusNome(); } };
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
  const arm = armaturaCreazione();
  if (API.online) {
    testo(CR.sel < 0 ? "Destino" : "Armatura", 210, 142, COL.dim);
    if (arm) testo(arm.divinity, 310 - ctx.measureText(arm.divinity).width, 142, COL.dim);
    if (CR.sel < 0) rigaScelta(152, "", arm ? arm.name.replace(/^(Cloth|Surplice|Scale|God Robe) (di |del |della |dell')?/, "") : "-", "destino");
    else testo(arm ? arm.name.slice(0, 20) : "…", 210, 154, COL.testo);
  } else {
    testo("Anteprima", 210, 142, COL.dim);
    rigaScelta(152, "Armatura", TENUTE_ANTEPRIMA[CR.tenuta][1], "tenuta");
  }
  // nuovo personaggio con il server: la provenienza al posto della posa (che serve solo all'anteprima)
  if (API.online && CR.sel < 0 && CR.origini.length) rigaScelta(165, "Origine", CR.origini[CR.origine].paese, "origine");
  else rigaScelta(165, "Posa", POSE_ANTEPRIMA[CR.posa][1], "posa");
  const bi = { x: 226, y: 180, w: 68, h: 13, fai: confermaCreazione };
  CR.bottoni.push(bi);
  const ov = S.mouse.dentro && dentro(bi, S.mouse.x / U, S.mouse.y / U);
  box(bi.x, bi.y, bi.w, bi.h, ov ? "#3a3016" : COL.navy2);
  const lab = CR.sel >= 0 ? "CARICA" : S.scena ? "CONFERMA" : "INIZIA";
  testo(lab, Math.round(bi.x + (bi.w - ctx.measureText(lab).width) / 2), bi.y + 3, COL.oroChiaro);
  const err = CR.errore || CR.erroreServer;
  if (err) righe(err, 190).slice(0, 2).reverse().forEach((r, i) => testo(r, 8, 186 - i * 8, COL.rosso));
  else if (API.online && arm && CR.sel < 0) {
    testo(arm.faction.slice(0, 44), 8, 178, COL.dim);
    if (CR.origini.length) testo(`Provenienza: ${CR.origini[CR.origine].paese} (affinità: ${CR.origini[CR.origine].elemento})`, 8, 186, COL.dim);
  }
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
  await rilevaApi();
  const s = leggi();
  if (s) Object.assign(S, { costume: s.costume === "pegaso" ? "armatura" : (COSTUMI[s.costume] ? s.costume : "civile"),
                            cosmo: s.cosmo, stamina: s.stamina, settimana: s.settimana, anno: s.anno,
                            nome: s.nome || "", aspetto: s.aspetto || null, pgId: s.pgId || null });
  if (API.online) {
    // con il server: il personaggio salvato deve esistere ancora; l'aspetto viene dal suo id
    if (S.pgId) {
      try { await aggiornaPG(); S.aspetto = aspettiSalvati()[S.pgId] || S.aspetto; }
      catch (e) { S.pgId = null; S.pg = null; S.aspetto = null; }
    } else S.aspetto = null;                 // aspetto di una partita senza server: si sceglie il personaggio
  }
  const valido = S.aspetto && stiliCapelli(S.aspetto.sesso).some(x => x.id === S.aspetto.capelli) && (!API.online || S.pg);
  if (valido) {
    await costruisciCostumi();
    S.modo = "gioco";
    S.visita = !!(s && s.visita);
    if (s && MONDO[s.scena] && (MONDO[s.scena].regno || !regnoPG() || S.visita)) entraScena(s.scena, [s.px, s.py]);
    else if (regnoPG()) entraScena(scenaCasa(), arrivoScena(scenaCasa()));
    else { const t = SCENE[PARTENZA.scena].taglio || 0; entraScena(PARTENZA.scena, [PARTENZA.pos[0] * K, (PARTENZA.pos[1] - t) * K]); }
  } else {
    // nessun personaggio: creazione; la partita salvata (se c'è) riprende dopo la conferma
    if (s && MONDO[s.scena] && (!API.online || S.pgId)) { S.scena = MONDO[s.scena]; S.px = s.px; S.py = s.py; }
    apriCreazione();
  }
  S.caricato = true; requestAnimationFrame(ciclo);
}).catch(e => { disegnaCaricamento("Errore di caricamento: " + e); console.error(e); });

// hook per i test automatici
window.__gioco = { S, MONDO, K, IMG, CR, RAW, API, MOD, vaiScena, entraScena, apriCreazione, confermaCreazione, apriScheda, EFFETTI,
                   get L() { return L; }, MED, CAMPO, apriTecniche, apriMissioni, TAV, apriTaverna, get D() { return D; }, preparaDifesa, regnoPG, scenaArena, COMP, apriAiuto, apriMeditazione, apriDiario, apriGerarchia, apriServizio, sfidaArena, iniziaDaPercorso, grigliaAMondo, concludiLotta };
})();
