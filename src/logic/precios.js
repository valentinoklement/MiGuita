// Precios de afuera para «Mis platas» y para el dólar cripto de cada app. Solo se piden precios: nunca viaja cuánto tiene la persona.
//   CriptoYa junta lo que paga y cobra cada app en Argentina (Belo, Binance, Nexo…). Se usa lo que la app te da al vender (totalBid,
//   con su comisión): es lo que de verdad te queda si pasás a pesos.
//   Binance: las monedas que CriptoYa no tiene, en dólares, pasadas a pesos con el USDT de la app elegida.
//   data912: acciones de EE.UU. (en dólares), CEDEARs y acciones argentinas (en pesos). Puede venir con un rato de atraso.
//   DolarApi: euros, reales y pesos chilenos y uruguayos, en dólares (la cotización oficial de cada una contra la del dólar; ver divisas.js).
// Se guardan en cfg.precios (de cada dispositivo, no viajan): { clave: { v, m: "ARS"|"USD", de, f: "AAAA-MM-DD", t, d?, a?: { v, f, d? } } }
//   v: centavos por unidad · de: la app que dio el precio ("" = el del medio de todas) · a: el último precio de un día anterior.

import { buscarDivisas, esDivisa } from "./divisas.js";

export const APPS = [["belo", "Belo"], ["binancep2p", "Binance"], ["lemoncash", "Lemon"], ["nexo", "Nexo"], ["ripio", "Ripio"], ["bitsoalpha", "Bitso"], ["satoshitango", "SatoshiTango"],
  ["cocoscrypto", "Cocos"], ["bybitp2p", "Bybit"], ["okexp2p", "OKX"], ["fiwind", "Fiwind"], ["astropay", "AstroPay"], ["takenos", "Takenos"], ["wallbit", "Wallbit"], ["tiendacrypto", "TiendaCrypto"], ["saldo", "Saldo"]];
const NOMBRES = new Map(APPS);
export const appValida = (a) => (NOMBRES.has(a) ? a : "");
export const nombreApp = (a) => NOMBRES.get(a) || "";
export const MERCADOS = [["us", "EE.UU."], ["cedear", "CEDEARs"], ["ar", "Argentinas"]];
export const mercadoValido = (m) => (MERCADOS.some((x) => x[0] === m) ? m : "us");

const CRIPTOYA = "https://criptoya.com/api/", BINANCE = "https://api.binance.com/api/v3/ticker/price?symbol=", DATA912 = "https://data912.com/live/";
// Las de EE.UU. están en dos listas: las empresas de allá y las de afuera que cotizan ahí (YPF, Galicia).
const LISTAS_ACC = { us: ["usa_stocks", "usa_adrs"], cedear: ["arg_cedears"], ar: ["arg_stocks"] };
const DIA = 86400;
const MONEDA = /^[a-z0-9]{2,10}$/, TICKER = /^[A-Z0-9.]{1,10}$/;

export const claveCripto = (moneda, app = "") => "c|" + String(moneda).toLowerCase() + "|" + appValida(app);
export const claveAccion = (mercado, t) => "a|" + mercadoValido(mercado) + "|" + t;
export const claveDivisa = (moneda) => "d|" + moneda;

/* ---------- lo que escribe la persona ---------- */
const ALIAS_CRIPTO = { BITCOIN: "BTC", BITCOINS: "BTC", ETHEREUM: "ETH", ETHER: "ETH", SOLANA: "SOL", RIPPLE: "XRP", CARDANO: "ADA", DOGECOIN: "DOGE", DOGE: "DOGE", LITECOIN: "LTC", POLKADOT: "DOT", AVALANCHE: "AVAX", CHAINLINK: "LINK", TRON: "TRX", TETHER: "USDT" };
const ALIAS_ACC = { APPLE: "AAPL", TESLA: "TSLA", NVIDIA: "NVDA", MERCADOLIBRE: "MELI", GOOGLE: "GOOGL", ALPHABET: "GOOGL", AMAZON: "AMZN", MICROSOFT: "MSFT", FACEBOOK: "META", NETFLIX: "NFLX", COCACOLA: "KO", DISNEY: "DIS", INTEL: "INTC", GALICIA: "GGAL", BERKSHIRE: "BRK.B", "BRK-B": "BRK.B", "BRK/B": "BRK.B", MCDONALDS: "MCD", NIKE: "NKE", PAYPAL: "PYPL", COINBASE: "COIN", GLOBANT: "GLOB", SPOTIFY: "SPOT", UBER: "UBER", VISA: "V" };
// El código de una moneda o de una acción: «btc», «Bitcoin», «Mercado Libre». "" si no sirve.
export function leerTicker(texto, tipo) {
  const s = String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[\s$]/g, ""), alias = tipo === "acc" ? ALIAS_ACC : ALIAS_CRIPTO;
  const t = Object.hasOwn(alias, s) ? alias[s] : s;
  return (tipo === "acc" ? TICKER.test(t) : MONEDA.test(t.toLowerCase())) ? t : "";
}
// Una cantidad de monedas o acciones: «0,015», «0.015», «3», «1.250». null si no es un número.
// El punto es de miles solo con tres cifras justas después y sin un cero adelante; si no, son decimales (así lo muestran muchas apps).
export function leerCantidad(texto) {
  const s = String(texto ?? "").replace(/\s/g, "");
  // Con coma y punto, el último es el de los decimales: «1.234,56» o «1,234.56».
  const t = /^\d{1,3}(,\d{3})+\.\d+$/.test(s) ? s.replace(/,/g, "") : s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /^[1-9]\d{0,2}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s;
  const n = /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(n) && n > 0 && n < 1e15 ? n : null;
}
// enCampo: para editarla, sin puntos de miles (el mismo motivo que montoEnCampo en dólares).
export const textoCantidad = (n, enCampo = false) => {
  const [ent, dec] = n.toFixed(8).split(".");
  return (enCampo ? ent : ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".")) + (/[1-9]/.test(dec) ? "," + dec.replace(/0+$/, "") : "");
};

/* ---------- leer lo que contestan ---------- */
const num = (x) => (typeof x === "number" && Number.isFinite(x) && x > 0 && x < 1e15 ? x : 0);
const corto = (x) => Number(x.toPrecision(10));
const medio = (l) => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
// La tabla de CriptoYa, sin lo viejo (hay apps que dejaron de actualizar: se compara con la más nueva, no con el reloj del celu).
export function leerTabla(json) {
  const filas = Object.entries(json && typeof json === "object" && !Array.isArray(json) ? json : {}).filter(([, x]) => x && typeof x === "object")
    .map(([app, x]) => ({ app, compra: num(x.totalBid) || num(x.bid), venta: num(x.totalAsk) || num(x.ask), time: num(x.time) }));
  const ultimo = Math.max(0, ...filas.map((x) => x.time));
  return filas.filter((x) => ultimo - x.time <= DIA);
}
// El precio de una app; si no está o dio algo raro (más de 20% lejos de las demás), el del medio de todas. lado: "compra" (lo que te dan) o "venta".
export function deTabla(tabla, app, lado = "compra") {
  const todos = tabla.map((x) => x[lado]).filter(Boolean), m = medio(todos);
  if (!m) return null;
  const x = app && tabla.find((y) => y.app === app)?.[lado];
  return x && Math.abs(x - m) <= m * 0.2 ? { precio: x, de: app } : { precio: m, de: "" };
}
// El precio de una acción en la lista de data912. En CEDEARs y argentinas, «AAPLD» y «AAPLC» son la misma en dólares: se usa la de pesos.
// Se nota en el precio (la de pesos vale cientos de veces más): así «BBD» no termina con el precio de «BB», que es otra empresa.
const EN_CEDEAR = { BAC: "BA.C", "BRK.B": "BRKB" };
export function deAcciones(lista, ticker, mercado) {
  if (!Array.isArray(lista)) return 0;
  const de = (t) => { const x = lista.find((y) => y && y.symbol === t); return x ? num(x.c) || num(x.px_bid) : 0; };
  if (mercado === "us") return de(ticker);
  const suyo = (mercado === "cedear" && Object.hasOwn(EN_CEDEAR, ticker) && de(EN_CEDEAR[ticker])) || de(ticker), base = /[CD]$/.test(ticker) ? de(ticker.slice(0, -1)) : 0;
  return base && (!suyo || base > suyo * 200) ? base : suyo;
}

/* ---------- pedir ---------- */
async function pedir(url, fetchFn, ms) {
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), ms);
  try {
    const r = await fetchFn(url, { signal: corte.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!r.ok) throw new Error("respuesta " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const VOLUMEN = { usdt: 100, usdc: 100, btc: 0.01, eth: 0.1 };
const tablaDe = (moneda, fetchFn, ms) => pedir(CRIPTOYA + moneda + "/ars/" + (VOLUMEN[moneda] || 1), fetchFn, ms).then(leerTabla).catch(() => []);

// El dólar cripto de una app: { valor (a cuánto te lo vende), compra (cuánto te da), de } en centavos, o null.
export async function dolarDeApp(app, fetchFn = fetch, ms = 8000) {
  const tabla = await tablaDe("usdt", fetchFn, ms), venta = deTabla(tabla, app, "venta"), compra = deTabla(tabla, app, "compra");
  return venta ? { valor: Math.round(venta.precio * 100), ...(compra && { compra: Math.round(compra.precio * 100) }), de: venta.de } : null;
}

// Busca los precios de esas claves. Devuelve { clave: { v, m, de } } solo con los que encontró. Una página que no contesta no frena a las demás.
export async function buscarPrecios(claves, fetchFn = fetch, ms = 12000) {
  const r = {}, monedas = new Map(), mercados = new Map(), otras = new Set();
  for (const k of new Set(claves)) {
    const [que, a, b] = k.split("|");
    if (que === "c" && MONEDA.test(a)) monedas.set(a, [...(monedas.get(a) || []), b]);
    else if (que === "a" && TICKER.test(b)) mercados.set(a, [...(mercados.get(a) || []), b]);
    else if (que === "d" && esDivisa(a)) otras.add(a);
  }
  const tablas = new Map(), tabla = (m) => { if (!tablas.has(m)) tablas.set(m, tablaDe(m, fetchFn, ms)); return tablas.get(m); };
  const cripto = async ([moneda, apps]) => {
    const t = await tabla(moneda);
    let usd; // en dólares, de Binance: se pide una sola vez y solo si hace falta
    for (const app of apps) {
      let p = deTabla(t, app);
      if (!p && moneda !== "usdt") {
        usd ??= num(Number((await pedir(BINANCE + moneda.toUpperCase() + "USDT", fetchFn, ms).catch(() => null))?.price));
        const u = usd && deTabla(await tabla("usdt"), app);
        p = u ? { precio: usd * u.precio, de: u.de } : null;
      }
      if (p) r[claveCripto(moneda, app)] = { v: corto(p.precio * 100), m: "ARS", de: p.de };
    }
  };
  const acciones = async ([mercado, tickers]) => {
    let faltan = tickers;
    for (const lista of LISTAS_ACC[mercado] || []) {
      if (!faltan.length) break;
      const json = await pedir(DATA912 + lista, fetchFn, ms).catch(() => null);
      faltan = faltan.filter((t) => {
        const p = deAcciones(json, t, mercado);
        if (p) r[claveAccion(mercado, t)] = { v: corto(p * 100), m: mercado === "us" ? "USD" : "ARS", de: "" };
        return !p;
      });
    }
  };
  // Euros, reales…: cuántos dólares vale cada una. Se pasan a pesos con el dólar que eligió la persona, como todo lo que está en dólares.
  const divisas = async () => {
    const d = otras.size ? await buscarDivisas(fetchFn) : null;
    for (const m of otras) if (d && Object.hasOwn(d.r, m)) r[claveDivisa(m)] = { v: corto(d.r[m] * 100), m: "USD", de: "" };
  };
  await Promise.all([...[...monedas].map(cripto), ...[...mercados].map(acciones), divisas()]);
  return r;
}

// Suma lo encontrado a lo guardado. De cada precio queda también el último de un día anterior, para decir cuánto cambió.
// En lo que está en dólares se guarda también el dólar de ese momento (d): comparar con ayer es comparar los pesos de ayer.
export function juntarPrecios(viejos, nuevos, hoy, ahora = Date.now(), dolar = 0) {
  const r = { ...(viejos || {}) };
  for (const [k, p] of Object.entries(nuevos)) {
    const v = viejos?.[k], a = v && v.f < hoy ? { v: v.v, f: v.f, ...(v.d && { d: v.d }) } : v?.a;
    // Una moneda (euro, real…) no cambia 30% contra el dólar en unos días: un precio tan lejos del guardado es un dato roto, y con él
    // «Te queda» saltaría. Se sigue con el que había y se vuelve a pedir. (Si el guardado ya tiene más de una semana, vale el nuevo.)
    if (k[0] === "d" && v?.v > 0 && ahora - (v.t || 0) < 7 * 86400e3 && !(p.v < v.v * 1.3 && p.v > v.v / 1.3)) continue;
    r[k] = { ...p, f: hoy, t: ahora, ...(p.m === "USD" && dolar && { d: dolar }), ...(a && { a }) };
  }
  return r;
}
// Se guardan solo los precios que se usan.
export const soloUsados = (precios, claves) => Object.fromEntries(Object.entries(precios || {}).filter(([k]) => claves.includes(k)));
// Las que toca pedir: las que no tienen precio o lo tienen de hace más de una hora (las acciones y las otras monedas, cuatro).
export const vencidos = (precios, claves, ahora = Date.now()) => claves.filter((k) => { const p = precios?.[k]; return !p || ahora - p.t > (k[0] === "a" || k[0] === "d" ? 4 : 1) * 3600e3 || p.t > ahora; });
