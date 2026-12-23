// Otras monedas: lo que se anota en euros, reales, pesos chilenos o uruguayos se pasa a pesos con la cotización del día.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DIVISAS, esDivisa, nombreDivisa, enDivisa, leerCotizaciones, buscarDivisas, limpiarDivisas, tocaBuscar, divisaEnPesos } from "../src/logic/divisas.js";

const DE_DOLARAPI = [{ moneda: "USD", casa: "oficial", compra: 1605, venta: 1655 }, { moneda: "EUR", compra: 1730.5, venta: 1744.24 }, { moneda: "BRL", compra: 287.1, venta: 287.27 },
  { moneda: "CLP", compra: 1.5988, venta: 1.5989 }, { moneda: "UYU", compra: 39.19, venta: 39.19 }];

test("de lo que contesta DolarApi salen cuántos dólares vale cada moneda", () => {
  const d = leerCotizaciones(DE_DOLARAPI, 5000);
  assert.equal(d.t, 5000); assert.equal(d.usd, 1655);
  assert.ok(Math.abs(d.r.EUR - 1.0539) < 0.001 && Math.abs(d.r.BRL - 0.1736) < 0.001 && Math.abs(d.r.CLP - 0.000966) < 0.00001 && Math.abs(d.r.UYU - 0.02368) < 0.0001);
  assert.deepEqual(Object.keys(d.r).sort(), Object.keys(DIVISAS).sort());
});

test("una respuesta rara no rompe nada ni inventa un precio", () => {
  for (const raro of [null, {}, "hola", [], [{ moneda: "EUR", venta: 1700 }], [{ moneda: "USD", venta: 0 }, { moneda: "EUR", venta: 1700 }], [{ moneda: "USD", venta: 1655 }], [{ moneda: "USD", venta: 1655 }, { moneda: "EUR", venta: "mucho" }, null, 7],
    [{ moneda: "USD", venta: 1655 }, { moneda: "EUR", venta: -5 }], [{ moneda: "USD", venta: 1655 }, { moneda: "EUR", venta: Infinity }], [{ moneda: "USD", venta: 1 }, { moneda: "EUR", venta: 5000 }]])
    assert.equal(leerCotizaciones(raro), null, JSON.stringify(raro));
  // Con una que sirve y otra que no, queda la que sirve.
  assert.deepEqual(Object.keys(leerCotizaciones([{ moneda: "USD", venta: 1655 }, { moneda: "EUR", venta: 1744 }, { moneda: "BRL", venta: NaN }]).r), ["EUR"]);
  for (const guardado of [null, {}, { r: { EUR: 1 } }, { usd: 1655 }, { usd: 1655, r: { EUR: "x" } }, { usd: -1, r: { EUR: 1 } }, { usd: 1655, r: { XXX: 1, __proto__: { EUR: 1 } } }]) assert.equal(limpiarDivisas(guardado), null);
  assert.deepEqual(limpiarDivisas({ t: 5, usd: 1655, r: { EUR: 1.05, XXX: 9, BRL: -1 }, otra: "cosa" }), { t: 5, usd: 1655, r: { EUR: 1.05 } });
});

test("la cuenta: con el dólar que eligió la persona, o con el oficial si no eligió ninguno", () => {
  const d = leerCotizaciones(DE_DOLARAPI);
  assert.equal(divisaEnPesos(2000, "EUR", d, 175000), 36887_00, "20 euros a 1,054 dólares cada uno, con el dólar a $1.750");
  assert.equal(divisaEnPesos(2000, "EUR", d, 0), 34885_00, "sin dólar elegido, al oficial");
  assert.equal(divisaEnPesos(10000, "BRL", d, 175000), 30376_00);
  assert.equal(divisaEnPesos(500000, "CLP", d, 175000), 8453_00);
  assert.equal(divisaEnPesos(1, "CLP", d, 175000), 100, "nunca queda en cero: como mínimo, un peso");
  for (const [monto, moneda, guardado] of [[2000, "GBP", d], [2000, "EUR", null], [2000, "EUR", {}], [0, "EUR", d], [-5, "EUR", d], [2000, "__proto__", d], [2000, "USD", d]]) assert.equal(divisaEnPesos(monto, moneda, guardado, 175000), null);
});

test("cuándo hay que volver a pedirlas", () => {
  const d = leerCotizaciones(DE_DOLARAPI, 1_000_000);
  assert.equal(tocaBuscar(null, "EUR", 1_000_000), true);
  assert.equal(tocaBuscar(d, "EUR", 1_000_000 + 3600e3), false);
  assert.equal(tocaBuscar(d, "EUR", 1_000_000 + 13 * 3600e3), true, "son de hace más de medio día");
  assert.equal(tocaBuscar({ ...d, r: { BRL: 0.17 } }, "EUR", 1_000_000), true, "falta esa moneda");
});

test("pedirlas: si no hay internet o contestan cualquier cosa, no hay precio y no se rompe nada", async () => {
  const bien = async () => ({ ok: true, json: async () => DE_DOLARAPI });
  assert.equal((await buscarDivisas(bien, 9)).t, 9);
  assert.equal(await buscarDivisas(async () => { throw new Error("sin red"); }), null);
  assert.equal(await buscarDivisas(async () => ({ ok: false, json: async () => DE_DOLARAPI })), null);
  assert.equal(await buscarDivisas(async () => ({ ok: true, json: async () => { throw new Error("no es JSON"); } })), null);
  let pedido = "";
  await buscarDivisas(async (u) => { pedido = String(u); return { ok: true, json: async () => DE_DOLARAPI }; });
  assert.equal(pedido, "https://dolarapi.com/v1/cotizaciones", "el pedido no lleva nada de la persona");
});

test("cómo se dice y cómo queda escrito", () => {
  assert.equal(enDivisa(2000, "EUR"), "€ 20"); assert.equal(enDivisa(10050, "BRL"), "R$ 100,50"); assert.equal(enDivisa(500000, "CLP"), "CLP 5.000");
  assert.equal(nombreDivisa("EUR"), "euro"); assert.equal(nombreDivisa("XXX"), "");
  assert.equal(esDivisa("EUR"), true); assert.equal(esDivisa("USD"), false); assert.equal(esDivisa("ARS"), false); assert.equal(esDivisa(undefined), false); assert.equal(esDivisa("constructor"), false);
});

test("cómo se dice en plural, para «tus euros» y «¿cuántos reales tenés?»", async () => {
  const { pluralDivisa, nombreDivisa, esDivisa } = await import("../src/logic/divisas.js");
  assert.equal(pluralDivisa("EUR"), "euros"); assert.equal(pluralDivisa("BRL"), "reales"); assert.equal(pluralDivisa("CLP"), "pesos chilenos"); assert.equal(pluralDivisa("UYU"), "pesos uruguayos");
  for (const raro of ["USD", "ARS", "", undefined, null, "__proto__", "constructor", "toString", 7, {}, ["EUR"]]) { assert.equal(pluralDivisa(raro), "", String(raro)); assert.equal(nombreDivisa(raro), ""); assert.equal(esDivisa(raro), false); }
});
