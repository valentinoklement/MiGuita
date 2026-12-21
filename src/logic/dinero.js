import { montoEnPalabras } from "./anotar.js";
// Dinero siempre en centavos enteros. Formato argentino: $184.300 o $13.733,34.

export function aCentavos(pesos) {
  return Math.round(pesos * 100);
}

export function formatear(centavos, { signo = false, oculto = false, moneda = "$" } = {}) {
  if (oculto) return moneda + "•••••";
  const neg = centavos < 0;
  const abs = Math.abs(Math.round(centavos));
  const enteros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const resto = abs % 100;
  const texto = moneda + enteros + (resto ? "," + String(resto).padStart(2, "0") : "");
  if (neg) return "−" + texto;
  return signo && centavos > 0 ? "+" + texto : texto;
}

// Monto escrito en un formulario: "70.000", "$ 1.200.000,50", "35000". Devuelve centavos o null.
// usd: si el campo es en dólares o USDT. Ahí un solo punto que no tiene justo tres números después es de decimales: «4.99», o «331.50871234»
// como lo muestra Binance. En pesos el punto sigue siendo de miles: al corregir «350.000» se pasa por «350.00» y «350.0000», y leerlos como
// $350 sería perder la plata. «1,234.56» (como se escribe en inglés) y «1500.50» (cuatro números seguidos o más: ahí no falta ningún punto de
// miles por corregir) no se confunden con nada: el punto es de centavos.
export function leerMonto(texto, usd = false) {
  const s = String(texto ?? "").replace(/[$\s]/g, "");
  if (/^\d{1,3}(,\d{3})+\.\d+$/.test(s) || /^\d{4,}\.\d{1,2}$/.test(s) || (usd && /^\d+\.\d+$/.test(s) && !/^[1-9]\d{0,2}\.\d{3}$/.test(s))) return Math.round(parseFloat(s.replace(/,/g, "")) * 100);
  if (usd && /^\d[\d.]*,\d{4,}$/.test(s)) return Math.round(parseFloat(s.replace(/\./g, "").replace(",", ".")) * 100);
  if (!/^\d[\d.]*(,\d{1,2})?$/.test(s)) return /^[\d.,]+$/.test(s) ? null : montoEnPalabras(texto); // "20 mil", "dos lucas"
  return Math.round(parseFloat(s.replace(/\./g, "").replace(",", ".")) * 100);
}

// Para mostrar un monto dentro de un campo: 7000000 → "70.000", 1250 → "12,50".
// En dólares va sin los puntos de miles («1250,50»): así, al agregarle o sacarle un número, ningún punto queda donde no va (ver leerMonto).
export function montoEnCampo(centavos, usd = false) {
  if (centavos == null || centavos === "") return "";
  const t = formatear(centavos, { moneda: "" });
  return usd ? t.replace(/\./g, "") : t;
}

// Calculadora del teclado: números con + y −, con coma para los centavos («12,50», en dólares). Nunca ejecuta texto.
export function evaluar(expr) {
  const partes = String(expr).replace(/−/g, "-").match(/[+-]?\d+(?:,\d{1,2})?/g);
  if (!partes) return 0;
  return partes.reduce((a, p) => a + aCentavos(parseFloat(p.replace(",", "."))), 0);
}
// Un monto como se escribe en esa calculadora: 1250 → "12,50", 100000 → "1000".
export const enTeclado = (centavos) => (centavos % 100 ? (centavos / 100).toFixed(2).replace(".", ",") : String(centavos / 100));
