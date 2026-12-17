// Grupos: dividir gastos. Portado de grp_logic.js de la app anterior (probado con 86.552 verificaciones);
// las funciones de reparto, saldos, saldar, fusión y limpieza son las mismas, con nombres en castellano.
//
// Grupo: { id, nombre, moneda: "ARS"|"USD", ts, miembros, gastos, pagos, juntadas, hist, yo?, loc?, sync? }
//   miembro: { id, nombre, alias?, ts, x?, pj? (personaje elegido: -1 Miguita, 0 a 63 los amigos de la panadería), cam? (camiseta 1 a 7) }
//   gasto:   { id, t (qué fue), m (monto en pesos, con decimales), p (quién pagó), a: [entre quiénes],
//              sp: "eq"|"sh"|"pc"|"ex" (parejo, partes, porcentaje, montos), w: {id: valor}, f, ts, x?, por,
//              j? (juntada), pp? ({id: pesos} si pagaron varios) }
//   pago:    { id, de, a, m, f, ts, x?, j? }
//   juntada: { id, nombre, f, gente: [ids que fueron], ts, x? } — cada juntada se salda por separado;
//            los gastos y pagos sin j son "gastos sueltos" (los de antes de que existieran las juntadas).
//   hist:    { id, ts, por (quién), q: "a"|"c"|"b" (sumó, cambió, borró), k: "g"|"p"|"j"|"m"|"n" (gasto, pago, juntada, persona, nombre del grupo),
//              o (id de lo que cambió), t (cómo se llamaba), j? (juntada), m? y m0? (monto ahora y antes), e? (cambió quién entra) }
// - Los montos del grupo van en pesos (como en los códigos G1 y G2 de la app anterior) y todas las cuentas
//   se hacen en centavos enteros con centavos().
// - x:true es una lápida: el registro está borrado, pero viaja para que el borrado llegue a todos.
// - yo (quién soy en este celu) y loc (lo que pago y me pagan en el grupo mueve mi plata) son de cada persona y nunca viajan al grupo.

const num = (v) => { const n = +v; return isFinite(n) ? n : 0; };
export const centavos = (n) => Math.round(num(n) * 100);

export const MAX_MIEMBROS = 50;
export const MAX_REGISTROS = 1500;
export const MAX_HISTORIAL = 200;  // el historial guarda solo lo último, para que el grupo no crezca sin fin
const MAX_CODIGO = 400_000;        // caracteres de un código pegado
const MAX_DESCOMPRIMIDO = 2_000_000; // bytes del grupo ya descomprimido

/* ---------- reparto, saldos y saldar ---------- */

// Reparte total (centavos) entre ids. Siempre devuelve centavos enteros que suman EXACTAMENTE total
// (método del mayor resto). Montos exactos que suman el total se respetan tal cual.
export function repartir(total, tipo, ids, w) {
  const out = {}; ids = (ids || []).slice(); if (!ids.length || !(total >= 0)) return out;
  const wv = (i) => (w && w[i] !== undefined && w[i] !== "") ? num(w[i]) : null;
  if (tipo === "ex") { const cs = ids.map((i) => centavos(wv(i) || 0)); if (cs.reduce((a, b) => a + b, 0) === total) { ids.forEach((i, k) => (out[i] = cs[k])); return out; } }
  let pesos = ids.map((i) => (!tipo || tipo === "eq") ? 1 : tipo === "ex" ? centavos(wv(i) || 0) : (wv(i) === null ? (tipo === "sh" ? 1 : 0) : Math.max(0, wv(i))));
  let tp = pesos.reduce((a, b) => a + b, 0); if (!(tp > 0)) { pesos = ids.map(() => 1); tp = ids.length; }
  const raw = pesos.map((x) => total * x / tp), fl = raw.map(Math.floor); let resto = total - fl.reduce((a, b) => a + b, 0);
  const ord = raw.map((r, k) => [r - fl[k], k]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
  for (let k = 0; resto > 0; k++, resto--) fl[ord[k % ord.length][1]]++;
  for (let k = 0; resto < 0; k++, resto++) fl[ord[ord.length - 1 - (k % ord.length)][1]]--;
  ids.forEach((i, k) => (out[i] = fl[k])); return out;
}

export const totalGrupo = (g) => (g.gastos || []).reduce((a, x) => a + (x.x ? 0 : centavos(x.m)), 0);

// Quién puso la plata de un gasto (centavos). Si pagaron varios y los montos suman el total, cada uno lo suyo.
export function pagadores(x) {
  const T = centavos(x.m);
  if (x.pp && typeof x.pp === "object") {
    const ids = Object.keys(x.pp).filter((i) => centavos(x.pp[i]) > 0);
    if (ids.length && ids.reduce((a, i) => a + centavos(x.pp[i]), 0) === T) return Object.fromEntries(ids.map((i) => [i, centavos(x.pp[i])]));
  }
  return x.p ? { [x.p]: T } : {};
}

// Lo que le toca a cada uno en un gasto (centavos).
export const partesDe = (x) => repartir(centavos(x.m), x.sp || "eq", (x.a && x.a.length ? x.a : [x.p]), x.w);

// Saldo de cada integrante en centavos: positivo = le deben, negativo = debe. La suma siempre es 0.
// Con j: solo esa juntada (j = "" son los gastos sueltos). Sin j: todo el grupo.
export function saldos(g, j) {
  const b = {}; (g.miembros || []).forEach((m) => { if (!m.x) b[m.id] = 0; });
  const add = (i, c) => { b[i] = (b[i] || 0) + c; };
  const va = (x) => j === undefined || (x.j || "") === j;
  (g.gastos || []).forEach((x) => { if (x.x || !va(x)) return; const T = centavos(x.m); if (T <= 0 || !x.p) return;
    const sh = partesDe(x), pg = pagadores(x); for (const i in pg) add(i, pg[i]); for (const i in sh) add(i, -sh[i]); });
  (g.pagos || []).forEach((p) => { if (p.x || !va(p)) return; const c = centavos(p.m); if (c <= 0 || !p.de || !p.a) return; add(p.de, c); add(p.a, -c); });
  return b;
}

// Pagos que dejan a todos en cero, con a lo sumo (integrantes − 1) transferencias.
export function saldar(b) {
  const cr = [], de = []; Object.keys(b).sort().forEach((i) => { if (b[i] > 0) cr.push([i, b[i]]); else if (b[i] < 0) de.push([i, -b[i]]); });
  const desc = (p, q) => q[1] - p[1] || (p[0] < q[0] ? -1 : 1); cr.sort(desc); de.sort(desc);
  const out = []; let i = 0, j = 0;
  while (i < cr.length && j < de.length) { const t = Math.min(cr[i][1], de[j][1]); out.push({ de: de[j][0], a: cr[i][0], m: t }); cr[i][1] -= t; de[j][1] -= t; if (!cr[i][1]) i++; if (!de[j][1]) j++; }
  return out;
}

/* ---------- fusión ---------- */
// Sin conflictos: unión por id; si un registro está en los dos, gana el de ts mayor
// (empate: el de texto JSON mayor, así el resultado no depende del orden).
function elegir(o, r) {
  if (!o) return r; const a = num(o.ts), b = num(r.ts); if (b > a) return r; if (b < a) return o;
  const ko = Object.keys(o).length, kr = Object.keys(r).length; if (ko !== kr) return kr > ko ? r : o;
  return JSON.stringify(r) > JSON.stringify(o) ? r : o;
}
export function fusionarLista(x, y) {
  const m = new Map(); for (const r of (x || [])) m.set(r.id, elegir(m.get(r.id), r)); for (const r of (y || [])) m.set(r.id, elegir(m.get(r.id), r));
  return [...m.values()].sort((p, q) => num(p.ts) - num(q.ts) || (String(p.id) < String(q.id) ? -1 : 1));
}
export function fusionar(a, b) {
  const top = elegir({ ts: a.ts, nombre: a.nombre, moneda: a.moneda }, { ts: b.ts, nombre: b.nombre, moneda: b.moneda });
  const g = { id: a.id, yo: a.yo, loc: a.loc, sync: a.sync, nombre: top.nombre, moneda: top.moneda, ts: Math.max(num(a.ts), num(b.ts)),
    miembros: fusionarLista(a.miembros, b.miembros), gastos: fusionarLista(a.gastos, b.gastos), pagos: fusionarLista(a.pagos, b.pagos) };
  const juntadas = fusionarLista(a.juntadas, b.juntadas);
  if (juntadas.length) g.juntadas = juntadas;
  const hist = fusionarLista(a.hist, b.hist).slice(-MAX_HISTORIAL);
  if (hist.length) g.hist = hist;
  if (g.yo === undefined) delete g.yo;
  if (g.loc === undefined) delete g.loc;
  if (g.sync === undefined) delete g.sync;
  return g;
}

// Qué trajo un código respecto de lo que ya había (para la pantalla "Código unido").
export function novedades(antes, despues) {
  const cuenta = (lista) => {
    const viejos = new Map((antes?.[lista] || []).map((r) => [r.id, JSON.stringify(r)]));
    let nuevos = 0, cambiados = 0;
    for (const r of despues[lista] || []) { if (!viejos.has(r.id)) nuevos++; else if (viejos.get(r.id) !== JSON.stringify(r)) cambiados++; }
    return { nuevos, cambiados };
  };
  return { gastos: cuenta("gastos"), pagos: cuenta("pagos"), miembros: cuenta("miembros"), juntadas: cuenta("juntadas") };
}

/* ---------- historial: quién cambió qué ---------- */
const CAMPOS = { g: ["t", "m", "p", "a", "pp", "sp", "w", "f"], p: ["de", "a", "m", "f"], j: ["nombre", "f", "gente"], m: ["nombre", "alias"] };
const dato = (k, r) => JSON.stringify(CAMPOS[k].map((c) => r[c] ?? null));
const JUNTA_CAMBIO = 10 * 60000; // tocar varias veces lo mismo en un ratito queda como un solo cambio

// Devuelve g con lo que cambió respecto de "antes" anotado en el historial, a nombre de quien está en este celu (g.yo).
export function conHistorial(antes, g, ahora = Date.now()) {
  const nuevos = [];
  const nombre = (id) => g.miembros.find((m) => m.id === id)?.nombre || "?";
  const juntadaBorrada = (j) => (g.juntadas || []).some((x) => x.id === j && x.x);
  const revisar = (k, lista, viejos, titulo) => {
    const previos = new Map((viejos || []).map((r) => [r.id, r]));
    for (const r of lista || []) {
      const a = previos.get(r.id);
      let q = "";
      if (r.x) { if (a && !a.x) q = "b"; }
      else if (!a || a.x) q = "a";
      else if (dato(k, a) !== dato(k, r)) q = "c";
      if (!q) continue;
      if (q === "b" && r.j && juntadaBorrada(r.j)) continue; // al borrar la juntada alcanza con decir eso
      const e = { k, o: r.id, q, t: titulo(r).slice(0, 80) };
      const j = k === "j" ? r.id : r.j;
      if (j) e.j = j;
      if (k === "g" || k === "p") {
        e.m = num(r.m);
        if (a && q === "c" && num(a.m) !== num(r.m)) e.m0 = num(a.m);
        if (k === "g" && a && q === "c" && JSON.stringify(a.a) !== JSON.stringify(r.a)) e.e = 1;
      }
      nuevos.push(e);
    }
  };
  revisar("g", g.gastos, antes?.gastos, (r) => r.t);
  revisar("p", g.pagos, antes?.pagos, (r) => nombre(r.de) + " a " + nombre(r.a));
  revisar("j", g.juntadas, antes?.juntadas, (r) => r.nombre);
  revisar("m", g.miembros, antes?.miembros, (r) => r.nombre);
  if (antes && antes.nombre !== g.nombre) nuevos.push({ k: "n", o: g.id, q: "c", t: g.nombre.slice(0, 80) });
  if (!nuevos.length) return g;
  const hist = [...(g.hist || [])], por = g.yo || "";
  for (const e of nuevos) {
    const i = hist.findLastIndex((h) => h.o === e.o && h.k === e.k && h.por === por);
    if (e.q === "c" && i >= 0 && hist[i].q !== "b" && ahora - hist[i].ts < JUNTA_CAMBIO) {
      const h = hist.splice(i, 1)[0];
      hist.push({ ...h, ...e, q: h.q, ts: ahora, ...(h.m0 !== undefined && { m0: h.m0 }), ...(h.e && { e: 1 }) });
    } else hist.push({ id: ahora.toString(36) + Math.random().toString(36).slice(2, 8), ts: ahora, por, ...e });
  }
  return { ...g, hist: hist.slice(-MAX_HISTORIAL) };
}

/* ---------- alias, CBU o CVU para cobrar ---------- */
// Lo que alguien le pasa a otro para que le transfiera: el alias (6 a 20 letras, números, puntos o guiones) o el CBU/CVU (22 números).
// Con el CBU o el CVU solo se puede mandar plata, nunca sacarla: por eso se pueden compartir.
// Los dos traen dígitos verificadores (uno para el banco y la sucursal, otro para la cuenta): si no cierran, hay un número mal copiado.
const verificador = (digitos, pesos) => (10 - ([...digitos].reduce((a, d, i) => a + d * pesos[i], 0) % 10)) % 10;
const cbuValido = (d) => verificador(d.slice(0, 7), [7, 1, 3, 9, 7, 1, 3]) === +d[7] && verificador(d.slice(8, 21), [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3]) === +d[21];
export const esCBU = (alias) => /^\d{22}$/.test(alias || "");
// Cómo se llama lo que cargó: «alias», «CBU» (de un banco) o «CVU» (de una billetera: empieza con 000).
export const nombreDeCuenta = (alias) => (esCBU(alias) ? (alias.startsWith("000") ? "CVU" : "CBU") : "alias");
export function validarAlias(texto) {
  const s = String(texto ?? "").trim();
  if (!s) return { ok: true, alias: "" };
  const d = s.replace(/[\s.\-]/g, "");
  if (/^\d{18,}$/.test(d)) {
    if (d.length !== 22) return { ok: false, error: "El CBU o CVU tiene 22 números y ahí hay " + d.length + ". Copialo de nuevo desde tu banco o billetera." };
    if (!cbuValido(d)) return { ok: false, error: "Ese CBU o CVU tiene algún número mal. Copialo de nuevo desde tu banco o billetera." };
    return { ok: true, alias: d };
  }
  if (!/^[A-Za-z0-9.-]{6,20}$/.test(s)) return { ok: false, error: "El alias tiene de 6 a 20 letras, números, puntos o guiones, sin espacios. El CBU o CVU, 22 números." };
  return { ok: true, alias: s.toLowerCase() };
}

/* ---------- validación de lo que llega de afuera ---------- */
// Nada raro entra al grupo: ids acotados, textos cortados, montos finitos y no negativos, listas con tope.
export function limpiar(o) {
  const okId = (v) => /^[A-Za-z0-9_-]{1,40}$/.test(String(v == null ? "" : v)) ? String(v) : null;
  const s = (v, n) => String(v == null ? "" : v).slice(0, n);
  const fecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? v : "";
  if (!o || typeof o !== "object" || !okId(o.id)) return null;
  const g = { id: okId(o.id), nombre: s(o.nombre, 60).trim() || "Grupo", moneda: o.moneda === "USD" ? "USD" : "ARS", ts: num(o.ts), miembros: [], gastos: [], pagos: [] };
  (Array.isArray(o.miembros) ? o.miembros : []).slice(0, MAX_MIEMBROS).forEach((m) => {
    const i = okId(m && m.id); if (!i) return;
    const al = validarAlias(m.alias);
    const miembro = { id: i, nombre: s(m.nombre, 40).trim() || "?", alias: al.ok ? al.alias : "", ts: num(m.ts), x: !!m.x };
    if (Number.isInteger(m.pj) && m.pj >= -4 && m.pj < 64) miembro.pj = m.pj; // personaje elegido (-1 a -4 = Miguita con o sin detalle)
    if (Number.isInteger(m.cam) && m.cam >= 1 && m.cam <= 7) miembro.cam = m.cam; // camiseta de fútbol
    g.miembros.push(miembro);
  });
  (Array.isArray(o.gastos) ? o.gastos : []).slice(0, MAX_REGISTROS).forEach((x) => {
    const i = okId(x && x.id), p = okId(x && x.p); if (!i || !p) return;
    const w = {}; if (x.w && typeof x.w === "object") for (const k in x.w) { const kk = okId(k); if (kk && Object.prototype.hasOwnProperty.call(x.w, k)) w[kk] = num(x.w[k]); }
    const gasto = { id: i, t: s(x.t, 80).trim() || "Gasto", m: Math.max(0, num(x.m)), p, a: (Array.isArray(x.a) ? x.a : []).map(okId).filter(Boolean).slice(0, MAX_MIEMBROS),
      sp: ["eq", "sh", "ex", "pc"].includes(x.sp) ? x.sp : "eq", w, f: fecha(x.f), ts: num(x.ts), x: !!x.x, por: okId(x.por) || "" };
    if (okId(x.j)) gasto.j = okId(x.j);
    if (x.pp && typeof x.pp === "object") {
      const pp = {}; for (const k of Object.keys(x.pp).slice(0, MAX_MIEMBROS)) { const kk = okId(k); if (kk) pp[kk] = Math.max(0, num(x.pp[k])); }
      if (Object.keys(pp).length > 1) gasto.pp = pp;
    }
    g.gastos.push(gasto);
  });
  (Array.isArray(o.pagos) ? o.pagos : []).slice(0, MAX_REGISTROS).forEach((p) => {
    const i = okId(p && p.id), de = okId(p && p.de), a = okId(p && p.a); if (!i || !de || !a) return;
    const pago = { id: i, de, a, m: Math.max(0, num(p.m)), f: fecha(p.f), ts: num(p.ts), x: !!p.x };
    if (okId(p.j)) pago.j = okId(p.j);
    g.pagos.push(pago);
  });
  (Array.isArray(o.juntadas) ? o.juntadas : []).slice(0, 500).forEach((x) => {
    const i = okId(x && x.id); if (!i) return;
    (g.juntadas ||= []).push({ id: i, nombre: s(x.nombre, 60).trim() || "Juntada", f: fecha(x.f),
      gente: (Array.isArray(x.gente) ? x.gente : []).map(okId).filter(Boolean).slice(0, MAX_MIEMBROS), ts: num(x.ts), x: !!x.x });
  });
  (Array.isArray(o.hist) ? o.hist : []).slice(-MAX_HISTORIAL).forEach((h) => {
    const i = okId(h && h.id), oo = okId(h && h.o); if (!i || !oo || !["a", "c", "b"].includes(h.q) || !["g", "p", "j", "m", "n"].includes(h.k)) return;
    const e = { id: i, ts: num(h.ts), por: okId(h.por) || "", q: h.q, k: h.k, o: oo, t: s(h.t, 80) };
    if (okId(h.j)) e.j = okId(h.j);
    if (h.m !== undefined) e.m = Math.max(0, num(h.m));
    if (h.m0 !== undefined) e.m0 = Math.max(0, num(h.m0));
    if (h.e) e.e = 1;
    (g.hist ||= []).push(e);
  });
  return g;
}

/* ---------- código para compartir ---------- */
// G3 (nuevo): "G3:" + JSON comprimido en base64 + "." + suma de verificación (CRC32 del JSON).
// Se siguen leyendo G2 (comprimido) y G1 (sin comprimir) de la app anterior.
export const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const unb64 = (t) => { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(u8) { let c = 0xFFFFFFFF; for (const b of u8) c = TABLA_CRC[(c ^ b) & 0xFF] ^ (c >>> 8); return ((c ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, "0"); }

export async function transformar(u8, flujo, limite) {
  const s = new Blob([u8]).stream().pipeThrough(flujo);
  const partes = []; let total = 0;
  for await (const p of s) { total += p.length; if (total > limite) throw new Error("demasiado grande"); partes.push(p); }
  const out = new Uint8Array(total); let o = 0; for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}

export async function codificar(g) {
  const c = limpiar(g);
  const u8 = new TextEncoder().encode(JSON.stringify(c));
  if (typeof CompressionStream === "undefined") return "G1:" + b64(u8);
  const z = await transformar(u8, new CompressionStream("deflate-raw"), Infinity);
  return "G3:" + b64(z) + "." + crc32(u8);
}

// Acepta el código con texto alrededor (por ejemplo, un mensaje de WhatsApp entero). Lanza Error si no sirve.
export async function decodificar(texto) {
  const t = String(texto ?? "");
  if (t.length > MAX_CODIGO) throw new Error("demasiado largo");
  const m = /G([123]):([A-Za-z0-9_-]+)(?:\.([0-9a-f]{8}))?/.exec(t);
  if (!m) throw new Error("sin código");
  let u8 = unb64(m[2]);
  if (m[1] !== "1") u8 = await transformar(u8, new DecompressionStream("deflate-raw"), MAX_DESCOMPRIMIDO);
  if (m[1] === "3" && crc32(u8) !== m[3]) throw new Error("código roto");
  const g = limpiar(JSON.parse(new TextDecoder().decode(u8)));
  if (!g) throw new Error("código inválido");
  return g;
}

/* ---------- juntadas ---------- */
export const juntadasVivas = (g) => (g.juntadas || []).filter((x) => !x.x).sort((a, b) => (b.f || "").localeCompare(a.f || "") || num(b.ts) - num(a.ts));
export const gastosDe = (g, j) => (g.gastos || []).filter((x) => !x.x && (x.j || "") === j);
export const pagosDe = (g, j) => (g.pagos || []).filter((p) => !p.x && (p.j || "") === j);
// Hay gastos de antes de las juntadas (o de una juntada borrada): se muestran como "Gastos sueltos".
export function haySueltos(g) {
  const vivas = new Set(juntadasVivas(g).map((x) => x.id));
  return (g.gastos || []).some((x) => !x.x && !vivas.has(x.j || ""));
}

// Las transferencias que faltan para quedar a mano en una juntada, en pesos enteros (sin centavos):
// $3.333,33 pasa a $3.333. Lo que queda por menos de un peso se da por saldado.
export function cuentas(g, j) {
  // Al peso entero; en dólares, con centavos (50 centavos de dólar son cientos de pesos).
  const minimo = g.moneda === "USD" ? 1 : 100;
  return saldar(saldos(g, j)).map((t) => ({ ...t, m: Math.round(t.m / minimo) * minimo })).filter((t) => t.m >= minimo);
}

// Por qué a alguien le toca lo que le toca: cada compra donde entra, cuánto puso y cuánto le toca en total.
export function detalleDe(g, j, id) {
  const lineas = [];
  let toca = 0, puso = 0;
  for (const x of gastosDe(g, j)) {
    const parte = partesDe(x)[id] || 0, pg = pagadores(x)[id] || 0;
    if (parte) lineas.push({ t: x.t, parte, entre: (x.a && x.a.length) || 1 });
    toca += parte; puso += pg;
  }
  return { lineas, toca, puso };
}

// Mi situación en todo el grupo: cuánto tengo que pasar y cuánto me tienen que pasar (suma de las juntadas).
export function miSituacion(g) {
  let debo = 0, meDeben = 0;
  if (!g.yo) return { debo, meDeben };
  const js = juntadasVivas(g).map((x) => x.id).concat(haySueltos(g) ? [""] : []);
  for (const j of js) for (const t of cuentas(g, j)) { if (t.de === g.yo) debo += t.m; if (t.a === g.yo) meDeben += t.m; }
  return { debo, meDeben };
}

/* ---------- el grupo en mi plata ---------- */
export function miParte(g) {
  if (!g.yo) return 0;
  return (g.gastos || []).reduce((a, x) => a + (x.x ? 0 : (partesDe(x)[g.yo] || 0)), 0);
}

// Con "loc" prendido, lo que pasa con mi plata en el grupo va a mis movimientos cuando la plata se mueve de verdad:
//   - una compra que pagué yo: sale lo que puse (id "gx_<grupo>_<gasto>");
//   - un pago que hice («Ya le pagué»): sale lo que pasé (id "gp_<grupo>_<pago>");
//   - un pago que me hicieron («Ya me pagó»): entra (mismo id).
// Lo que pagó otro no mueve mi plata hasta que se lo paso. Así «Te queda» coincide con lo que la persona tiene de verdad.
// Solo en grupos en pesos y con "yo" elegido. Devuelve qué poner y qué quitar; respeta la categoría, el medio y el "previo"
// que la persona cambió en el movimiento. Lo de un grupo de ejemplo también es de ejemplo (id con "ej_" adelante).
// ¿Este grupo mueve mi plata? En los de dólares loc tiene que ser "usd": hasta el 2026-12-16 nacían con loc: true pero no movían nada (y la
// opción ni se veía), así que lo de antes pudo haberse anotado aparte. Con su propia marca, los viejos quedan apagados en todos los dispositivos.
export const mueveMiPlata = (g) => (g.moneda === "USD" ? g.loc === "usd" : !!g.loc);
export const locPrendido = (moneda) => (moneda === "USD" ? "usd" : true);
// En un grupo en dólares, cada movimiento se anota en pesos con el dólar de su día (cotizar(fecha) → { valor, … }), como cualquier gasto en
// dólares; el que ya estaba anotado conserva su cotización mientras no cambie el monto. Sin valor del dólar, ese no se puede anotar.
export function movimientosDeGrupo(g, movs, hoy = "", cotizar = null) {
  const ej = g.id.startsWith("ej_") ? "ej_" : "";
  const prefijos = ["gx_" + g.id + "_", "gp_" + g.id + "_"].flatMap((x) => (ej ? [ej + x, x] : [x]));
  const actuales = new Map(movs.filter((x) => prefijos.some((p) => x.id.startsWith(p))).map((x) => [x.id, x]));
  const poner = [], quedan = new Set();
  const nombre = (id) => (g.miembros || []).find((m) => m.id === id)?.nombre || "alguien";
  const sumar = (id, tipo, monto, detalle, f, ts) => {
    const viejo = actuales.get(id), fecha = f || viejo?.fecha || hoy;
    if (!fecha || monto <= 0) return;
    let usd;
    if (g.moneda === "USD") {
      const igual = viejo?.usd?.monto === monto && viejo.fecha === fecha, c = igual ? viejo.usd : cotizar?.(fecha) || viejo?.usd;
      if (!c) return;
      usd = { monto, valor: c.valor, fecha: c.fecha, tipo: c.tipo, fuente: c.fuente, estimado: c.estimado };
      monto = igual ? viejo.monto : Math.round(monto * c.valor / 100);
    }
    const mov = { id, tipo, monto, detalle: detalle.slice(0, 80), categoria: (viejo?.tipo === tipo && viejo.categoria) || (tipo === "ingreso" ? "otros_in" : "otros"), medio: viejo?.medio || "",
      fecha, ts: viejo?.ts || num(ts) || Date.now(), mod: viejo?.mod || 0, grupo: g.id, ...(viejo?.previo && { previo: true }), ...(usd && { usd }) };
    quedan.add(id);
    if (!viejo || viejo.tipo !== tipo || viejo.monto !== monto || viejo.detalle !== mov.detalle || viejo.fecha !== fecha) poner.push({ ...mov, mod: Date.now() });
  };
  if (mueveMiPlata(g) && g.yo) {
    for (const x of g.gastos || []) if (!x.x) sumar(ej + "gx_" + g.id + "_" + x.id, "gasto", pagadores(x)[g.yo] || 0, g.nombre + ": " + x.t, x.f, x.ts);
    for (const p of g.pagos || []) {
      if (p.x || p.de === p.a || (p.de !== g.yo && p.a !== g.yo)) continue;
      const sale = p.de === g.yo;
      sumar(ej + "gp_" + g.id + "_" + p.id, sale ? "gasto" : "ingreso", centavos(p.m), g.nombre + (sale ? ": le pasé a " + nombre(p.a) : ": me pasó " + nombre(p.de)), p.f, p.ts);
    }
  }
  return { poner, quitar: [...actuales.keys()].filter((id) => !quedan.has(id)) };
}
// Lo que mi plata se movió en el grupo: lo que puse en compras, lo que pasé y lo que me pasaron (centavos).
export function miCaja(g) {
  const r = { puse: 0, pase: 0, mePasaron: 0 };
  if (!g.yo) return r;
  for (const x of g.gastos || []) if (!x.x) r.puse += pagadores(x)[g.yo] || 0;
  for (const p of g.pagos || []) if (!p.x && p.de !== p.a) { if (p.de === g.yo) r.pase += centavos(p.m); else if (p.a === g.yo) r.mePasaron += centavos(p.m); }
  return r;
}

/* ---------- resumen para WhatsApp ---------- */
// Con j: el resumen de esa juntada (las compras y quién le pasa cuánto a quién, con el alias, el CBU o el CVU de quien cobra).
export function textoWhatsApp(g, formato, j) {
  const vivos = (g.miembros || []).filter((m) => !m.x);
  const nombre = (id) => vivos.find((m) => m.id === id)?.nombre || "?";
  if (j !== undefined) {
    const ju = (g.juntadas || []).find((x) => x.id === j);
    const compras = gastosDe(g, j), total = compras.reduce((a, x) => a + centavos(x.m), 0);
    let t = "*" + (ju ? ju.nombre : g.nombre) + "*\n";
    for (const x of compras) t += "\n• " + x.t + ": " + formato(centavos(x.m)) + " (pagó " + Object.keys(pagadores(x)).map(nombre).join(" y ") + ", entre " + ((x.a && x.a.length) || 1) + ")";
    t += "\nTotal " + formato(total) + "\n";
    const ts = cuentas(g, j);
    if (!ts.length) return t + "\nEstán todos a mano.";
    t += "\n*Para quedar a mano:*";
    for (const p of ts) {
      const alias = vivos.find((m) => m.id === p.a)?.alias;
      t += "\n" + nombre(p.de) + " → " + nombre(p.a) + ": " + formato(p.m) + (alias ? " (" + nombreDeCuenta(alias) + " " + alias + ")" : "");
    }
    return t;
  }
  const total = totalGrupo(g);
  const pagos = saldar(saldos(g));
  let t = "*" + g.nombre + "*\nTotal " + formato(total) + (vivos.length ? " · " + formato(Math.round(total / vivos.length)) + " por persona" : "");
  if (!pagos.length) return t + "\n\nTodos están al día.";
  for (const p of pagos) {
    const alias = vivos.find((m) => m.id === p.a)?.alias;
    t += "\n\n" + nombre(p.de) + " le paga a " + nombre(p.a) + " " + formato(p.m) + (alias ? "\n" + nombreDeCuenta(alias) + ": " + alias : "");
  }
  return t;
}
