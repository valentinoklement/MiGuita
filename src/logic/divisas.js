// Otras monedas: «20 euros cena», «100 reales caipirinha». La app trabaja en pesos (y en dólares): lo que se anota en otra moneda se
// pasa a pesos en el momento y queda como un gasto en pesos, con lo original entre paréntesis en el detalle: «Cena (€ 20)».
// Si la persona tiene cargada una plata en esa moneda (Mis platas › Euros u otra moneda), además sale de ahí y no de sus pesos: el
// movimiento lleva div = { m: "EUR", n: 2000 } y de eso se ocupa logic/respaldo.js.
// La cuenta: cuántos dólares vale esa moneda (DolarApi, cotización oficial de cada una contra la del dólar) por el dólar que la persona
// eligió en Ajustes › Dólar. Así un euro vale «un dólar y pico» del mismo dólar con el que ve todo lo demás. Sin dólar elegido, va el oficial.
//   cfg.divisas (de cada dispositivo, no viaja): { t (cuándo se trajeron), usd (pesos por dólar oficial), r: { EUR: 1.05, BRL: 0.17, ... } }
// Se piden solo cuando alguien escribe una de estas monedas: el pedido no dice nada de la persona.
import { formatear } from "./dinero.js";

// Cada moneda: cómo se muestra y cómo se dice.
export const DIVISAS = { EUR: ["€ ", "euro", "euros"], BRL: ["R$ ", "real", "reales"], CLP: ["CLP ", "peso chileno", "pesos chilenos"], UYU: ["UYU ", "peso uruguayo", "pesos uruguayos"] };
export const esDivisa = (moneda) => typeof moneda === "string" && Object.hasOwn(DIVISAS, moneda);
export const nombreDivisa = (moneda) => (esDivisa(moneda) ? DIVISAS[moneda][1] : "");
// «euros», «reales»: para decir «tus euros» o preguntar «¿cuántos euros tenés?».
export const pluralDivisa = (moneda) => (esDivisa(moneda) ? DIVISAS[moneda][2] : "");
// «€ 20», «R$ 100»: lo que queda escrito en el detalle.
export const enDivisa = (monto, moneda) => formatear(monto, { moneda: DIVISAS[moneda][0] });

const DIRECCION = "https://dolarapi.com/v1/cotizaciones", ESPERA = 8000, DURA = 12 * 3600e3;
const numero = (x) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);

// De lo que contesta DolarApi a lo que se guarda. null si no sirve (sin dólar, o sin ninguna de las monedas).
export function leerCotizaciones(lista, ahora = Date.now()) {
  if (!Array.isArray(lista)) return null;
  const venta = (moneda) => numero(lista.find((x) => x && x.moneda === moneda)?.venta);
  const usd = venta("USD"), r = {};
  if (!usd) return null;
  for (const m of Object.keys(DIVISAS)) { const v = venta(m); if (v && v / usd < 1000 && v / usd > 1e-6) r[m] = v / usd; }
  return Object.keys(r).length ? { t: ahora, usd, r } : null;
}
export async function buscarDivisas(ir = fetch, ahora = Date.now()) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), ESPERA);
  try {
    const r = await ir(DIRECCION, { cache: "no-store", signal: corte.signal });
    return r.ok ? leerCotizaciones(await r.json(), ahora) : null;
  } catch { return null; } finally { clearTimeout(reloj); }
}
// Lo guardado puede venir de una copia o de otra versión: nunca se confía en que esté completo.
export function limpiarDivisas(d) {
  const r = {}, de = d?.r && typeof d.r === "object" ? d.r : {};
  for (const m of Object.keys(DIVISAS)) if (Object.hasOwn(de, m) && numero(de[m])) r[m] = de[m];
  return numero(d?.usd) && Object.keys(r).length ? { t: numero(d.t), usd: d.usd, r } : null;
}
// Hay que volver a pedirlas: no hay, falta esa moneda o son de hace más de medio día.
export const tocaBuscar = (d, moneda, ahora = Date.now()) => { const l = limpiarDivisas(d); return !l || !Object.hasOwn(l.r, moneda) || ahora - l.t > DURA; };

// En pesos (centavos, sin centavos sueltos: es una cuenta aproximada), o null si no hay con qué.
// monto: en centavos de esa moneda. dolar: el que eligió la persona (centavos de peso por dólar), o 0.
export function divisaEnPesos(monto, moneda, d, dolar = 0) {
  const l = limpiarDivisas(d), r = l && Object.hasOwn(l.r, moneda) ? l.r[moneda] : 0;
  if (!r || !(monto > 0)) return null;
  return Math.max(100, Math.round(monto * r * (dolar > 0 ? dolar / 100 : l.usd) / 100) * 100);
}
