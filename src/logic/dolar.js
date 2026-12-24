// Dólar (especificación, sección 5). Valores en centavos de peso por dólar; se usa el precio de venta.
// Cadena de respaldo: fuente elegida → la otra fuente → último valor guardado → valor manual.
// El dólar cripto puede ser el de una app: el tipo queda «cripto:belo» y el precio lo da CriptoYa (ver precios.js). Cada app tiene su propia
// historia de cotizaciones; si todavía no hay ninguna de esa app, vale la del cripto general (marcada estimada).
import { dolarDeApp, appValida, nombreApp } from "./precios.js";

export const TIPOS = [["oficial", "Oficial"], ["blue", "Blue"], ["mep", "MEP"], ["cripto", "Cripto"], ["tarjeta", "Tarjeta"], ["fijo", "Fijo"]];
export const FUENTES = [["dolarapi", "DolarApi"], ["bluelytics", "Bluelytics"], ["manual", "Lo cargo yo"]];
export const URLS = { dolarapi: "https://dolarapi.com/v1/dolares", bluelytics: "https://api.bluelytics.com.ar/v2/latest" };
const CASA = { oficial: "oficial", blue: "blue", mep: "bolsa", cripto: "cripto", tarjeta: "tarjeta" };
export const appDe = (t) => (String(t).startsWith("cripto:") ? appValida(t.slice(7)) : "");
export const tipoBase = (t) => (String(t).startsWith("cripto:") ? "cripto" : t);
export const nombreTipo = (t) => (appDe(t) ? "Cripto de " + nombreApp(appDe(t)) : (TIPOS.find((x) => x[0] === tipoBase(t)) || [, t])[1]);
// Para el medio de una frase: «dólar blue», «dólar cripto de Belo».
export const dolarDicho = (t) => "dólar " + (appDe(t) ? "cripto de " + nombreApp(appDe(t)) : t === "mep" ? "MEP" : nombreTipo(t).toLowerCase());
const FUENTES_FIJAS = { criptoya: "CriptoYa" };
export const nombreFuente = (f) => FUENTES_FIJAS[f] || (FUENTES.find((x) => x[0] === f) || [, f])[1];

const valido = (v) => typeof v === "number" && isFinite(v) && v >= 1 && v <= 10_000_000;

// Qué fuentes tienen cada tipo.
export const tiene = (fuente, tipo) => fuente === "dolarapi" ? tipo in CASA : fuente === "bluelytics" ? tipo === "oficial" || tipo === "blue" : false;

export function leerDolarApi(json, tipo) {
  if (!Array.isArray(json)) return null;
  const c = json.find((x) => x && x.casa === CASA[tipo]);
  return c && valido(c.venta) ? { valor: Math.round(c.venta * 100), fechaFuente: String(c.fechaActualizacion || "").slice(0, 30) } : null;
}

export function leerBluelytics(json, tipo) {
  const c = json && (tipo === "oficial" ? json.oficial : tipo === "blue" ? json.blue : null);
  return c && valido(c.value_sell) ? { valor: Math.round(c.value_sell * 100), fechaFuente: String(json.last_update || "").slice(0, 30) } : null;
}

// Consulta una fuente con 8 segundos de espera máxima. No manda ningún dato personal.
export async function consultar(fuente, tipo, fetchFn = fetch, ms = 8000) {
  const corte = new AbortController();
  const t = setTimeout(() => corte.abort(), ms);
  try {
    const r = await fetchFn(URLS[fuente], { signal: corte.signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (!r.ok) throw new Error("respuesta " + r.status);
    const v = (fuente === "dolarapi" ? leerDolarApi : leerBluelytics)(await r.json(), tipo);
    if (!v) throw new Error("sin el dato");
    return { ...v, fuente };
  } finally { clearTimeout(t); }
}

// Prueba la fuente elegida y después la otra. Devuelve { valor, fuente, fechaFuente } o null.
export async function buscarDolar(tipo, fuente, fetchFn = fetch, ms = 8000) {
  if (tipo === "fijo" || fuente === "manual") return null;
  if (tipo !== tipoBase(tipo)) {
    const r = await dolarDeApp(appDe(tipo), fetchFn, ms).catch(() => null);
    if (r) return { valor: r.valor, ...(r.compra && { compra: r.compra }), fuente: "criptoya", fechaFuente: "" };
    try { return await consultar("dolarapi", "cripto", fetchFn, ms); } catch { return null; }
  }
  const orden = [fuente, fuente === "dolarapi" ? "bluelytics" : "dolarapi"].filter((f) => tiene(f, tipo));
  for (const f of orden) {
    try { return await consultar(f, tipo, fetchFn, ms); } catch { /* sigue con la otra */ }
  }
  return null;
}

// Control de cordura: si el valor nuevo difiere más de 30% del anterior, se pide confirmación.
export const necesitaConfirmar = (nuevo, anterior) => !!anterior && Math.abs(nuevo - anterior) * 10 > anterior * 3;

// Valor del dólar para una fecha: el guardado ese día; si no, el más cercano (marcado estimado); si no, el manual.
// cotizaciones: [{ fecha, tipo, valor, fuente }]
export function valorPara(fecha, tipo, cotizaciones, manual = 0) {
  if (tipo !== "fijo") {
    const delTipo = cotizaciones.filter((c) => c.tipo === tipo).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const exacta = delTipo.find((c) => c.fecha === fecha);
    if (exacta) return { valor: exacta.valor, fecha, fuente: exacta.fuente, estimado: false };
    // Recién elegida una app no hay historia suya: para los otros días vale la del cripto general (el del mismo día antes que otro de la app).
    const general = tipo !== tipoBase(tipo) ? cotizaciones.filter((c) => c.tipo === tipoBase(tipo)) : [], mismoDia = general.find((c) => c.fecha === fecha);
    const todas = [...general, ...delTipo].sort((a, b) => a.fecha.localeCompare(b.fecha)); // en el mismo día, el de la app va último
    const antes = todas.filter((c) => c.fecha < fecha).pop(), despues = delTipo.find((c) => c.fecha > fecha) || todas.find((c) => c.fecha > fecha);
    const c = mismoDia || antes || despues;
    if (c) return { valor: c.valor, fecha: c.fecha, fuente: c.fuente, estimado: true };
  }
  return manual > 0 ? { valor: manual, fecha, fuente: "manual", estimado: false } : null;
}

// El dólar que eligió la persona (cfg.dolar), para una fecha. Es lo que usan todas las pantallas.
// Con «Lo cargo yo», su valor manda: antes se seguía usando la última cotización traída de internet, aunque escribiera otro número.
export function dolarElegido(cfg, fecha, cotizaciones) {
  if (cfg.fuente === "manual" && cfg.manual > 0) return { valor: cfg.manual, fecha, fuente: "manual", estimado: false };
  return valorPara(fecha, cfg.tipo, cotizaciones, cfg.manual);
}

// Lo que te dan si vendés, según la misma cotización que se está usando (elegido: lo que devolvió dolarElegido). 0 si no se sabe:
// lo cargado a mano, o un día en que no hay precio de esa app. Es solo para mostrarlo: los gastos en dólares se pasan a pesos con elegido.valor.
export function siVendes(elegido, tipo, cotizaciones) {
  if (!elegido || elegido.fuente === "manual") return 0;
  return cotizaciones.find((c) => c.tipo === tipo && c.fecha === elegido.fecha && c.valor === elegido.valor)?.compra || 0;
}

// Dólares (centavos) a pesos (centavos).
export const aPesos = (usd, valor) => Math.round(usd * valor / 100);

const minutos = (h) => { const [a, b] = String(h || "00:00").split(":").map(Number); return (a || 0) * 60 + (b || 0); };
// Toca buscar el dólar: no es fijo ni manual, todavía no está el de hoy y ya pasó la hora elegida. Hasta entonces vale el último guardado.
// Si no hay ninguno guardado (recién instalada, otro celu, recién cambió de tipo) se busca a cualquier hora: antes se esperaba igual, y
// quien estrenaba la app a la mañana no podía anotar nada en dólares. El que se trajo antes de esa hora se vuelve a buscar al pasarla.
export function tocaActualizar(cfg, cotizaciones, hoy, hora) {
  if (cfg.tipo === "fijo" || cfg.fuente === "manual") return false;
  const deHoy = cotizaciones.find((c) => c.fecha === hoy && c.tipo === cfg.tipo);
  // El de una app se mira seguido (es para saber a cuánto está ahora): cada una hora.
  if (deHoy && cfg.tipo !== tipoBase(cfg.tipo)) return minutos(hora) - minutos(deHoy.hora) >= 60;
  if (deHoy) return !!deHoy.hora && deHoy.hora < (cfg.hora || "00:00") && hora >= cfg.hora;
  if (cfg.tipo !== tipoBase(cfg.tipo) || !valorPara(hoy, cfg.tipo, cotizaciones, 0)) return true;
  return hora >= (cfg.hora || "00:00");
}
