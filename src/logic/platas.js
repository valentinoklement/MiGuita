// Tus platas: además de los pesos del número de Inicio, lo que tengas en dólares, cripto, inversiones u otro lado.
//   cfg.platas: { items: [...], orden: [ids], ocultas: [ids], mod (cuándo se cambió) }. Viaja entre tus dispositivos.
//   item: { id, tipo: "usd"|"usdt"|"usdc"|"cripto"|"acc"|"inv"|"otra", nombre, moneda: "USD"|"ARS", monto (centavos), color (0 a 5), fecha "AAAA-MM-DD" (cuándo cambió el monto),
//           donde?: la app donde está (usdt, usdc, cripto; ver APPS en precios.js), mercado?: "us"|"cedear"|"ar" (acc),
//           cosas?: [{ t: "BTC", n: 0.015 }] (cripto y acc: qué hay y cuánto; ahí monto es solo lo que valía al guardar, para los dispositivos con una versión vieja) }
// Lo que hay lo pone la persona; lo que vale en pesos lo dice el precio del día (cfg.precios, ver precios.js): el de su app para cripto, el del mercado para acciones.
// Los montos se actualizan a mano. "pesos" (lo que te queda, que se mueve con lo que anotás) y "total" no son items: siempre están en la lista.
// cfg.vistaPlata (de cada dispositivo) es la última que quedó a la vista.
import { aPesos } from "./dolar.js";
import { claveCripto, claveAccion, appValida, mercadoValido, leerTicker, MERCADOS } from "./precios.js";

export const TIPOS_PLATA = [["usd", "Dólares", "USD"], ["usdt", "USDT", "USD"], ["usdc", "USDC", "USD"], ["cripto", "Otras cripto", "USD"], ["acc", "Acciones", "USD"], ["inv", "Inversiones", "ARS"], ["otra", "Otra", "ARS"]];
export const CON_APP = ["usdt", "usdc", "cripto"], CON_COSAS = ["cripto", "acc"], MAX_COSAS = 30;
const COLOR_DE = { usd: 0, usdt: 1, usdc: 2, inv: 3, otra: 4, cripto: 5, acc: 3 };
const CANT_COLORES = 6;
const ETIQUETAS = { usd: "US$ ", usdt: "USDT ", usdc: "USDC " };
const LETRAS = { usd: "US$", usdt: "₮", usdc: "US$", inv: "%", cripto: "₿", acc: "%" };

export const etiquetaDe = (x) => (x.moneda === "USD" ? ETIQUETAS[x.tipo] || "US$ " : "$");
export const letraDe = (x) => LETRAS[x.tipo] || (x.moneda === "USD" ? "US$" : "$");

function limpiarCosas(cosas, tipo) {
  const r = [];
  for (const c of Array.isArray(cosas) ? cosas.slice(0, MAX_COSAS) : []) {
    const t = typeof c?.t === "string" ? leerTicker(c.t, tipo) : "";
    if (t && typeof c.n === "number" && Number.isFinite(c.n) && c.n > 0 && c.n < 1e15) r.push({ t, n: c.n });
  }
  return r;
}
// Puede venir de otro dispositivo o de una copia vieja: nunca se confía en que esté completa.
export function limpiar(p) {
  const items = (Array.isArray(p?.items) ? p.items : []).filter((x) => x && typeof x.id === "string" && x.id !== "total" && x.id !== "pesos" && Number.isFinite(x.monto))
    .map((x) => ({ ...x, moneda: x.moneda === "USD" ? "USD" : "ARS", nombre: String(x.nombre ?? "").slice(0, 24), color: Number.isInteger(x.color) ? ((x.color % CANT_COLORES) + CANT_COLORES) % CANT_COLORES : 0 }));
  for (const x of items) {
    if (CON_APP.includes(x.tipo)) x.donde = appValida(x.donde); else delete x.donde;
    if (x.tipo === "acc") x.mercado = mercadoValido(x.mercado); else delete x.mercado;
    // Un dispositivo con la versión vieja guarda la cripto sin sus monedas: ahí queda lo que valía al guardarla, nunca cero.
    if (CON_COSAS.includes(x.tipo)) { x.cosas = limpiarCosas(x.cosas, x.tipo); if (!x.cosas.length && x.monto > 0) delete x.cosas; } else delete x.cosas;
  }
  const ids = ["total", "pesos", ...items.map((x) => x.id)];
  const orden = [...new Set([...(Array.isArray(p?.orden) ? p.orden : []).filter((i) => ids.includes(i)), ...ids])];
  const ocultas = (Array.isArray(p?.ocultas) ? p.ocultas : []).filter((i) => ids.includes(i));
  return { items, orden, ocultas };
}

// Lo que se ve en Inicio, en orden. El total recién tiene sentido con dos platas para sumar y con los pesos cargados.
export function vistas(p, { conPesos = true } = {}) {
  const { orden, ocultas } = limpiar(p);
  const prendidas = orden.filter((id) => !ocultas.includes(id));
  const ver = prendidas.filter((id) => id !== "total" || (conPesos && prendidas.filter((x) => x !== "total").length >= 2));
  return ver.length ? ver : ["pesos"];
}

// La última que dejaste a la vista; si ya no está, todo junto, los pesos o la primera.
export const elegirVista = (vs, guardada) => (vs.includes(guardada) ? guardada : vs.includes("total") ? "total" : vs.includes("pesos") ? "pesos" : vs[0]);
export function siguienteVista(vs, guardada) {
  const i = vs.indexOf(elegirVista(vs, guardada));
  return vs[(i + 1) % vs.length];
}

/* ---------- cuánto vale ---------- */
// La clave del precio de cada cosa que hay en una plata (ver precios.js).
const claveDe = (x, t) => (x.tipo === "acc" ? claveAccion(x.mercado, t) : claveCripto(t, x.donde));
export const clavesDe = (p) => [...new Set(limpiar(p).items.flatMap((x) => (x.cosas ? x.cosas.map((c) => claveDe(x, c.t)) : x.tipo === "usdt" || x.tipo === "usdc" ? [claveCripto(x.tipo, x.donde)] : [])))];
// Lo que vale una cosa en pesos (centavos) o null. cual: "v" el precio de ahora, "a" el del último día anterior.
function valorCosa(x, c, dolar, precios, cual) {
  const p = precios?.[claveDe(x, c.t)], v = cual === "a" ? p?.a?.v : p?.v, d = cual === "a" ? p?.a?.d : dolar; // lo de ayer, con el dólar de ayer
  return !(v > 0) ? null : p.m === "USD" ? (d > 0 ? Math.round(c.n * v * d / 100) : null) : Math.round(c.n * v);
}
// Los códigos de los que no hay precio.
export const sinPrecio = (x, dolar, precios) => (x.cosas || []).filter((c) => valorCosa(x, c, dolar, precios) === null).map((c) => c.t);
// Cada cosa con su valor, para mostrarlas una por una.
export const detalleDe = (x, dolar, precios) => (x.cosas || []).map((c) => ({ ...c, pesos: valorCosa(x, c, dolar, precios) }));
// En pesos, o null si no hay ningún precio. Si falta alguno, es la suma de los que hay, y la pantalla dice cuál falta (sinPrecio).
export function enPesos(x, dolar, precios = {}, cual = "v") {
  if (x.cosas) { const vs = x.cosas.map((c) => valorCosa(x, c, dolar, precios, cual)).filter((v) => v !== null); return vs.length || !x.cosas.length ? vs.reduce((a, v) => a + v, 0) : null; }
  if (x.tipo === "usdt" || x.tipo === "usdc") {
    const v = valorCosa(x, { t: x.tipo, n: x.monto / 100 }, dolar, precios, cual);
    if (v !== null || cual === "a") return v;
  }
  return x.moneda === "USD" ? (dolar ? aPesos(x.monto, dolar) : null) : x.monto;
}
// Cuánto cambió en pesos desde el último precio de un día anterior: { pesos, parte, fecha }, o null si no hay con qué comparar.
export function cambioDe(x, dolar, precios) {
  // Solo si de todo hay precio de ahora y de antes: si no, se compararían cosas distintas.
  if ((x.cosas || []).some((c) => valorCosa(x, c, dolar, precios) === null || valorCosa(x, c, dolar, precios, "a") === null)) return null;
  const ahora = enPesos(x, dolar, precios), antes = enPesos(x, dolar, precios, "a");
  if (!(x.cosas || x.tipo === "usdt" || x.tipo === "usdc") || ahora === null || !(antes > 0)) return null;
  const fecha = (x.cosas || [{ t: x.tipo }]).map((c) => precios[claveDe(x, c.t)].a.f).sort()[0];
  return { pesos: ahora - antes, parte: (ahora - antes) / antes, fecha };
}
// La app que dio el precio («Belo»), o "" si se usó el del medio de todas.
export const appDelPrecio = (x, precios) => { const p = precios?.[x.cosas ? claveDe(x, x.cosas[0]?.t || "") : claveDe(x, x.tipo)]; return p ? p.de || "" : null; };
export const nombreMercado = (m) => MERCADOS.find((x) => x[0] === m)?.[1] || "";

// Todo junto: suma lo que está prendido, igual a lo que se ve en cada puntito. usar: el número de pesos.
// faltan: los códigos de lo que no se pudo sumar porque no hay precio.
export function totalDe(p, usar, dolar, precios = {}) {
  const { items, ocultas } = limpiar(p);
  let pesos = ocultas.includes("pesos") ? 0 : usar, sinDolar = false;
  const faltan = [];
  for (const x of items) {
    if (ocultas.includes(x.id)) continue;
    const v = enPesos(x, dolar, precios);
    if (v !== null) pesos += v;
    if (x.cosas && (dolar || x.mercado !== "us")) faltan.push(...sinPrecio(x, dolar, precios)); else if (v === null) sinDolar = true;
  }
  return { pesos, usd: dolar ? Math.round(pesos * 100 / dolar) : null, sinDolar, ...(faltan.length && { faltan }) };
}

export function moverVista(p, id, delta) {
  const q = limpiar(p), i = q.orden.indexOf(id), j = i + delta;
  if (i < 0 || j < 0 || j >= q.orden.length) return q;
  const orden = [...q.orden];
  [orden[i], orden[j]] = [orden[j], orden[i]];
  return { ...q, orden };
}

export function alternarVista(p, id) {
  const q = limpiar(p);
  return { ...q, ocultas: q.ocultas.includes(id) ? q.ocultas.filter((x) => x !== id) : [...q.ocultas, id] };
}

// El color propio de ese tipo de plata; si ya está usado, el primero libre.
export function colorLibre(items, tipo) {
  const usados = new Set(items.map((x) => x.color)), propio = COLOR_DE[tipo] ?? 4;
  if (!usados.has(propio)) return propio;
  for (let c = 0; c < CANT_COLORES; c++) if (!usados.has(c)) return c;
  return items.length % CANT_COLORES;
}
