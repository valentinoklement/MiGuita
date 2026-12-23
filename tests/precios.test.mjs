// Precios de cripto y acciones, el dólar de cada app y lo que valen las platas. Con respuestas de mentira: no usa internet.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../src/logic/precios.js";
import * as P from "../src/logic/platas.js";
import * as D from "../src/logic/dolar.js";

const HOY = "2026-12-16", AYER = "2026-12-15", T = 1797463200;
const fila = (compra, venta, time = T) => ({ ask: venta, totalAsk: venta, bid: compra, totalBid: compra, time });
const USDT = { belo: fila(1734, 1755), binancep2p: fila(1742, 1747), ripio: fila(1715, 1766), lemoncash: fila(1680, 1772), nexo: fila(1732, 1756), huobip2p: fila(1138, 0), vieja: fila(900, 910, T - 90 * 86400) };
const BTC = { belo: fila(75_000_000, 78_000_000), nexo: fila(76_000_000, 77_000_000) };
// Una internet de mentira: dirección → respuesta (un número es un error de esa página). Anota lo que se le pidió.
function red(paginas) {
  const pedidos = [];
  const f = async (url) => {
    pedidos.push(url);
    const x = paginas[url];
    if (x === undefined || typeof x === "number") return { ok: false, status: x || 404, json: async () => ({}) };
    if (x instanceof Error) throw x;
    return { ok: true, json: async () => x };
  };
  return Object.assign(f, { pedidos });
}
const U = { usdt: "https://criptoya.com/api/usdt/ars/100", btc: "https://criptoya.com/api/btc/ars/0.01", nexo: "https://criptoya.com/api/nexo/ars/1", bnexo: "https://api.binance.com/api/v3/ticker/price?symbol=NEXOUSDT",
  us: "https://data912.com/live/usa_stocks", adr: "https://data912.com/live/usa_adrs", ced: "https://data912.com/live/arg_cedears", ar: "https://data912.com/live/arg_stocks" };

test("el precio de una app: lo que te da de verdad, sin lo viejo ni lo raro", () => {
  const t = R.leerTabla(USDT);
  assert.ok(!t.some((x) => x.app === "vieja"), "una app que dejó de actualizar no cuenta");
  assert.deepEqual(R.deTabla(t, "belo"), { precio: 1734, de: "belo" });
  assert.deepEqual(R.deTabla(t, "belo", "venta"), { precio: 1755, de: "belo" });
  assert.equal(R.deTabla(t, "huobip2p").de, "", "un precio muy lejos de los demás no se usa");
  const medio = R.deTabla(t, "").precio;
  assert.ok(medio > 1680 && medio < 1742, "sin app, el del medio: " + medio);
  for (const malo of [null, [], "x", {}, { belo: null }, { belo: { totalBid: "1734", time: T } }, { belo: { totalBid: -5, totalAsk: Infinity, time: T } }]) assert.equal(R.deTabla(R.leerTabla(malo), "belo"), null, JSON.stringify(malo));
});

test("traer precios: cada cosa con su app, y una página caída no frena a las demás", async () => {
  const f = red({ [U.usdt]: USDT, [U.btc]: BTC, [U.bnexo]: { symbol: "NEXOUSDT", price: "0.5" }, [U.us]: [{ symbol: "AAPL", c: 327.5 }], [U.adr]: [{ symbol: "YPF", c: 30 }], [U.ced]: new Error("sin red"), [U.ar]: [{ symbol: "GGAL", c: 5000 }, { symbol: "GGALD", c: 3 }] });
  const r = await R.buscarPrecios(["c|usdt|belo", "c|btc|belo", "c|btc|nexo", "c|nexo|belo", "a|us|AAPL", "a|us|YPF", "a|us|NADA", "a|cedear|AAPL", "a|ar|GGALD", "x|y|z", "c|../../otra|belo"], f);
  assert.deepEqual(r["c|usdt|belo"], { v: 173400, m: "ARS", de: "belo" });
  assert.equal(r["c|btc|belo"].v, 75_000_000_00);
  assert.equal(r["c|btc|nexo"].v, 76_000_000_00);
  assert.deepEqual(r["c|nexo|belo"], { v: 0.5 * 1734 * 100, m: "ARS", de: "belo" }, "la que no está en CriptoYa: Binance en dólares, por el USDT de su app");
  assert.deepEqual(r["a|us|AAPL"], { v: 32750, m: "USD", de: "" });
  assert.equal(r["a|us|YPF"].v, 3000, "la segunda lista de EE.UU.");
  assert.equal(r["a|ar|GGALD"].v, 500000, "la misma en pesos, no la de dólares");
  assert.deepEqual(Object.keys(r).sort(), ["a|ar|GGALD", "a|us|AAPL", "a|us|YPF", "c|btc|belo", "c|btc|nexo", "c|nexo|belo", "c|usdt|belo"], "lo que no se encontró no aparece");
  assert.equal(new Set(f.pedidos).size, f.pedidos.length, "cada página se pide una sola vez");
  assert.ok(!f.pedidos.some((u) => u.includes("..")), "una clave rara no arma una dirección");
  assert.deepEqual(await R.buscarPrecios(["c|usdt|belo", "a|us|AAPL"], async () => { throw new Error("nada"); }), {});
});

test("CEDEARs: una letra de más no trae el precio de otra empresa", () => {
  const l = [["BB", 6645], ["BBD", 4140], ["BA", 10900], ["BA.C", 19630], ["BAC", 5], ["AAPL", 28520], ["AAPLD", 17.35], ["AAPLC", 16.5], ["BRKB", 44080], ["GGAL", 5000], ["GGALD", 3]].map(([symbol, c]) => ({ symbol, c }));
  const de = (t) => R.deAcciones(l, t, "cedear");
  assert.deepEqual(["BBD", "BB", "BAC", "AAPL", "AAPLD", "AAPLC", "BRK.B"].map(de), [4140, 6645, 19630, 28520, 28520, 28520, 44080]);
  assert.equal(R.deAcciones(l, "GGALD", "ar"), 5000);
  assert.equal(R.deAcciones([{ symbol: "AMD", c: 100 }, { symbol: "AM", c: 90000 }], "AMD", "us"), 100);
});

test("guardar precios: recuerda el último de un día anterior y pide de nuevo cuando pasó el rato", () => {
  const ayer = R.juntarPrecios({}, { k: { v: 100, m: "ARS", de: "" } }, AYER, 1000);
  assert.equal(ayer.k.a, undefined);
  const hoy1 = R.juntarPrecios(ayer, { k: { v: 110, m: "ARS", de: "" } }, HOY, 2000), hoy2 = R.juntarPrecios(hoy1, { k: { v: 120, m: "ARS", de: "" } }, HOY, 3000);
  assert.deepEqual([hoy1.k.a, hoy2.k.a, hoy2.k.v], [{ v: 100, f: AYER }, { v: 100, f: AYER }, 120], "se compara siempre con ayer, no con hace un rato");
  const h = 3600e3, precios = { "c|usdt|": { v: 1, t: 10 * h }, "a|us|A": { v: 1, t: 10 * h } }, claves = ["c|usdt|", "a|us|A", "c|btc|"];
  assert.deepEqual(R.vencidos(precios, claves, 10.5 * h), ["c|btc|"]);
  assert.deepEqual(R.vencidos(precios, claves, 11.5 * h), ["c|usdt|", "c|btc|"]);
  assert.deepEqual(R.vencidos(precios, claves, 15 * h), claves);
  assert.deepEqual(Object.keys(R.soloUsados(precios, ["c|usdt|"])), ["c|usdt|"]);
});

test("lo que escribe la persona: códigos y cantidades", () => {
  assert.deepEqual(["btc", "Bitcoin", " eth ", "usdt", "¡!", ""].map((x) => R.leerTicker(x, "cripto")), ["BTC", "BTC", "ETH", "USDT", "", ""]);
  assert.deepEqual(["aapl", "Apple", "Mercado Libre", "BRK.B", "<b>", "constructor"].map((x) => R.leerTicker(x, "acc")), ["AAPL", "AAPL", "MELI", "BRK.B", "", ""]);
  const casos = { "0,015": 0.015, "0.015": 0.015, "3": 3, "1.250": 1250, "1.250,5": 1250.5, "2.5": 2.5, "12.345.678": 12345678, "0,00000001": 1e-8, ".5": 0.5 };
  for (const [t, n] of Object.entries(casos)) assert.equal(R.leerCantidad(t), n, t);
  assert.equal(R.leerCantidad("1,234.56"), 1234.56, "como lo escriben en inglés");
  for (const t of ["", "0", "-3", "abc", "1,2,3", "1e5", null]) assert.equal(R.leerCantidad(t), null, String(t));
  for (const n of [0.015, 3, 1250, 1250.5, 12345678, 1e-8, 120, 0.1]) assert.equal(R.leerCantidad(R.textoCantidad(n, true)), n, "lo que se muestra al editar vuelve a ser lo mismo: " + R.textoCantidad(n, true));
  assert.deepEqual([R.textoCantidad(1250.5), R.textoCantidad(1250.5, true)], ["1.250,5", "1250,5"]);
  assert.equal(R.leerCantidad(R.textoCantidad(1250, true) + "0"), 12500);
});

const usdt = { id: "u", tipo: "usdt", nombre: "USDT", moneda: "USD", monto: 1200_00, color: 1, donde: "belo" };
const acc = { id: "a", tipo: "acc", nombre: "Acciones", moneda: "USD", monto: 1, color: 3, mercado: "us", cosas: [{ t: "AAPL", n: 2.5 }] };
const btc = { id: "b", tipo: "cripto", nombre: "Cripto", moneda: "USD", monto: 1, color: 5, donde: "belo", cosas: [{ t: "BTC", n: 0.015 }] };
const precios = { "c|usdt|belo": { v: 173400, m: "ARS", de: "belo", f: HOY, t: 1, a: { v: 170000, f: AYER } }, "a|us|AAPL": { v: 32750, m: "USD", de: "", f: HOY, t: 1 }, "c|btc|belo": { v: 75_000_000_00, m: "ARS", de: "belo", f: HOY, t: 1 } };

test("lo que vale cada plata en pesos, con el precio del día", () => {
  assert.equal(P.enPesos(usdt, 150000, precios), 1200 * 1734_00, "USDT: lo que da Belo, no el dólar de Ajustes");
  assert.equal(P.enPesos(usdt, 150000, {}), 1200 * 1500_00, "sin precio todavía, con el dólar de Ajustes");
  assert.equal(P.enPesos(acc, 150000, precios), 2.5 * 327.5 * 1500 * 100, "acciones de EE.UU.: en dólares, pasadas a pesos");
  assert.equal(P.enPesos(acc, 0, precios), null);
  assert.equal(P.enPesos(btc, 0, precios), 1_125_000_00);
  const conEth = { ...btc, cosas: [...btc.cosas, { t: "ETH", n: 1 }] };
  assert.equal(P.enPesos(conEth, 0, precios), 1_125_000_00, "si falta un precio, se suma lo demás");
  assert.deepEqual(P.sinPrecio(conEth, 0, precios), ["ETH"], "y se dice cuál falta");
  assert.deepEqual(P.totalDe({ items: [conEth] }, 0, 150000, precios).faltan, ["ETH"]);
  assert.equal(P.enPesos({ ...btc, cosas: [{ t: "ETH", n: 1 }] }, 0, precios), null);
  assert.deepEqual(P.clavesDe({ items: [usdt, acc, btc, { id: "d", tipo: "usd", moneda: "USD", monto: 1 }] }), ["c|usdt|belo", "a|us|AAPL", "c|btc|belo"]);
  const c = P.cambioDe(usdt, 150000, precios);
  assert.deepEqual([c.pesos, c.fecha], [1200 * 34_00, AYER]);
  assert.equal(P.cambioDe(btc, 0, precios), null, "sin precio de ayer no se dice nada");
  // Todo junto suma lo mismo que cada una, y avisa cuál falta.
  const t = P.totalDe({ items: [usdt, acc, btc] }, 100000_00, 150000, precios);
  assert.equal(t.pesos, 100000_00 + P.enPesos(usdt, 150000, precios) + P.enPesos(acc, 150000, precios) + P.enPesos(btc, 150000, precios));
  assert.equal(t.faltan, undefined);
  assert.deepEqual(P.totalDe({ items: [btc] }, 0, 150000, {}).faltan, ["BTC"]);
  // Lo de ayer se pasa a pesos con el dólar de ayer: la acción bajó un poco, pero en pesos subió.
  const ayer = R.juntarPrecios({}, { "a|us|AAPL": { v: 33000, m: "USD", de: "" } }, AYER, 1, 150000), hoy = R.juntarPrecios(ayer, { "a|us|AAPL": { v: 32750, m: "USD", de: "" } }, HOY, 2, 160000);
  assert.equal(P.cambioDe({ ...acc, cosas: [{ t: "AAPL", n: 10 }] }, 160000, hoy).pesos, 10 * (327.5 * 1600 - 330 * 1500) * 100);
  assert.equal(P.cambioDe(acc, 150000, { "a|us|AAPL": { v: 32750, m: "USD", f: HOY, t: 1, a: { v: 33000, f: AYER } } }), null, "sin el dólar de ese día no se compara");
});

test("platas: las monedas y acciones que llegan de otro lado se limpian", () => {
  const p = P.limpiar({ items: [{ ...acc, mercado: "marte", donde: "belo", cosas: [{ t: "<img>", n: 1 }, { t: "aapl", n: 2 }, { t: "KO", n: "3" }, { t: "KO", n: -1 }, null, 5] }, { ...usdt, donde: "<img>", cosas: [{ t: "BTC", n: 1 }] }, { ...btc, cosas: "x" }] });
  assert.deepEqual([p.items[0].mercado, p.items[0].donde, p.items[0].cosas], ["us", undefined, [{ t: "AAPL", n: 2 }]]);
  assert.deepEqual([p.items[1].donde, p.items[1].cosas], ["", undefined]);
  assert.equal(p.items[2].cosas, undefined, "sin monedas (la guardó una versión vieja), vale lo que valía: nunca cero");
  assert.ok(P.enPesos(p.items[2], 150000, {}) > 0);
});

test("el dólar de una app: trae compra y venta, y si CriptoYa no anda usa el cripto general", async () => {
  assert.deepEqual(await D.buscarDolar("cripto:belo", "dolarapi", red({ [U.usdt]: USDT })), { valor: 175500, compra: 173400, fuente: "criptoya", fechaFuente: "" });
  const general = { [D.URLS.dolarapi]: [{ casa: "cripto", venta: 1750, fechaActualizacion: HOY }] };
  assert.equal((await D.buscarDolar("cripto:belo", "dolarapi", red(general))).valor, 175000);
  assert.equal(await D.buscarDolar("cripto:belo", "dolarapi", red({})), null);
  assert.equal(await D.buscarDolar("cripto:belo", "manual", red({ [U.usdt]: USDT })), null);
  assert.equal(D.nombreTipo("cripto:belo"), "Cripto de Belo");
  assert.equal(D.dolarDicho("cripto:belo"), "dólar cripto de Belo");
  assert.equal(D.dolarDicho("blue"), "dólar blue");
  assert.equal(D.appDe("cripto:<img>"), "", "una app que no existe no llega a la pantalla");
  assert.equal(D.nombreTipo("cripto:<img>"), "Cripto");
  // «Lo cargo yo» manda sobre lo que se trajo antes de internet.
  const deHoy = [{ fecha: HOY, tipo: "blue", valor: 150000, fuente: "dolarapi" }];
  assert.equal(D.dolarElegido({ tipo: "blue", fuente: "manual", manual: 160000 }, HOY, deHoy).valor, 160000);
  assert.equal(D.dolarElegido({ tipo: "blue", fuente: "manual", manual: 0 }, HOY, deHoy).valor, 150000, "sin escribir ningún valor, el último que había");
  assert.equal(D.dolarElegido({ tipo: "blue", fuente: "dolarapi", manual: 160000 }, HOY, deHoy).valor, 150000);
  // Para un día de antes de elegir la app vale el cripto general de ese día, no el de la app de hoy.
  const hist = [{ fecha: "2026-09-10", tipo: "cripto", valor: 130000, fuente: "x" }, { fecha: HOY, tipo: "cripto:belo", valor: 175500, fuente: "criptoya" }];
  assert.equal(D.valorPara("2026-09-10", "cripto:belo", hist).valor, 130000);
  assert.equal(D.valorPara("2026-09-20", "cripto:belo", hist).valor, 130000);
  assert.equal(D.valorPara("2026-12-17", "cripto:belo", [...hist, { fecha: HOY, tipo: "cripto", valor: 148000, fuente: "x" }]).valor, 175500, "al día siguiente, el de Belo y no el general");
  // Recién elegida la app, lo de otros días se pasa con el cripto general que ya había.
  const cots = [{ fecha: AYER, tipo: "cripto", valor: 174000, fuente: "dolarapi" }];
  assert.deepEqual(D.valorPara(HOY, "cripto:belo", cots, 100), { valor: 174000, fecha: AYER, fuente: "dolarapi", estimado: true });
  assert.equal(D.valorPara(HOY, "cripto:belo", [...cots, { fecha: HOY, tipo: "cripto:belo", valor: 175500, fuente: "criptoya" }]).valor, 175500);
});

test("otras monedas: euros y reales con su precio en dólares, que se pasa a pesos con el dólar elegido", async () => {
  const COT = "https://dolarapi.com/v1/cotizaciones";
  const lista = [{ moneda: "USD", compra: 1400, venta: 1440 }, { moneda: "EUR", compra: 1500, venta: 1584 }, { moneda: "BRL", compra: 250, venta: 259.2 }, { moneda: "CLP", compra: 1.4, venta: 1.512 }];
  const f = red({ [COT]: lista });
  const r = await R.buscarPrecios(["d|EUR", "d|BRL", "d|UYU", "d|GBP", "d|__proto__", "d|"], f);
  assert.deepEqual(Object.keys(r).sort(), ["d|BRL", "d|EUR"], "solo las que se conocen y vinieron");
  assert.deepEqual(r["d|EUR"], { v: 110, m: "USD", de: "" }, "un euro vale 1,10 dólares (el oficial de cada uno)");
  assert.equal(r["d|BRL"].v, 18);
  assert.equal(f.pedidos.filter((u) => u === COT).length, 1, "todas salen de un solo pedido");
  assert.deepEqual(await R.buscarPrecios(["d|EUR"], red({ [COT]: 500 })), {}, "si la página no anda, no hay precio y no se rompe nada");
  assert.deepEqual(await R.buscarPrecios(["d|EUR"], red({ [COT]: new Error("sin red") })), {});
  assert.deepEqual(await R.buscarPrecios(["d|EUR"], red({ [COT]: [{ moneda: "EUR", venta: 1584 }] })), {}, "sin el dólar no se puede hacer la cuenta");
  assert.equal((await R.buscarPrecios(["c|usdt|belo"], red({ [U.usdt]: USDT }))).length, undefined);
  assert.equal(red({}).pedidos.length, 0);
  const sinDivisas = red({ [U.usdt]: USDT }); await R.buscarPrecios(["c|usdt|belo"], sinDivisas);
  assert.ok(!sinDivisas.pedidos.includes(COT), "si nadie tiene otra moneda, no se pide");
  // Lo que vale una plata en euros: cuántos tiene × lo que vale el euro en dólares × el dólar que eligió la persona.
  const precios = R.juntarPrecios({}, r, HOY, 1000, 150000), eur = { id: "e", tipo: "div", nombre: "Euros", moneda: "EUR", monto: 300_00, color: 4 };
  assert.equal(precios["d|EUR"].d, 150000, "se guarda con qué dólar era, para comparar con ayer");
  assert.equal(P.enPesos(eur, 150000, precios), 300 * 1.1 * 1500 * 100);
  assert.equal(P.enPesos(eur, 0, precios), null, "sin dólar no hay con qué");
  assert.equal(P.enPesos(eur, 150000, {}), null, "sin el precio del euro, tampoco: nunca se toma como pesos");
  assert.equal(P.enPesos({ ...eur, moneda: "UYU" }, 150000, precios), null);
  assert.deepEqual(P.clavesDe({ items: [eur, { ...eur, id: "r", moneda: "BRL" }, { ...eur, id: "x", moneda: "XXX" }] }), ["d|EUR", "d|BRL"]);
  // Se piden de nuevo cada cuatro horas, como las acciones.
  assert.deepEqual(R.vencidos(precios, ["d|EUR"], 1000 + 3 * 3600e3), []);
  assert.deepEqual(R.vencidos(precios, ["d|EUR"], 1000 + 5 * 3600e3), ["d|EUR"]);
  // Cuánto cambió desde ayer: con el euro igual y el dólar más caro, vale más pesos.
  const maniana = R.juntarPrecios(precios, { "d|EUR": { v: 110, m: "USD", de: "" } }, "2026-12-17", 2000, 165000), c = P.cambioDe(eur, 165000, maniana);
  assert.equal(c.pesos, 300 * 1.1 * 150 * 100); assert.equal(c.fecha, HOY);
  assert.equal(P.appDelPrecio(eur, precios), null, "no es el precio de ninguna app");
  // El total: si hay dólar y falta el precio del euro, se dice cuál falta en vez de «falta el dólar».
  assert.deepEqual(P.totalDe({ items: [eur] }, 100_00, 150000, {}).faltan, ["euros"]);
  assert.equal(P.totalDe({ items: [eur] }, 100_00, 0, {}).sinDolar, true);
  assert.equal(P.totalDe({ items: [eur] }, 100_00, 150000, precios).pesos, 100_00 + 495000_00);
  assert.equal(P.quedaCon({ items: [eur] }, 100_40, 150000, precios), 495100_00, "con algo en otra moneda, el «Te queda» va en pesos enteros");
});

test("otras monedas: un precio roto (muy lejos del guardado) no se toma, y un tipo de plata raro no trae otra cosa que una letra", () => {
  const eur = (v) => ({ "d|EUR": { v, m: "USD", de: "" } }), DIA = 86400e3;
  const guardado = R.juntarPrecios({}, eur(110), HOY, 1000, 150000);
  assert.equal(R.juntarPrecios(guardado, eur(1100), HOY, 2000, 150000)["d|EUR"].v, 110, "diez veces más: es un dato roto");
  assert.equal(R.juntarPrecios(guardado, eur(11), HOY, 2000, 150000)["d|EUR"].v, 110);
  assert.equal(R.juntarPrecios(guardado, eur(11), HOY, 2000, 150000)["d|EUR"].t, 1000, "sigue con la hora del viejo, así se vuelve a pedir");
  assert.equal(R.juntarPrecios(guardado, eur(118), HOY, 2000, 150000)["d|EUR"].v, 118, "un cambio normal sí");
  assert.equal(R.juntarPrecios(guardado, eur(1100), HOY, 1000 + 8 * DIA, 150000)["d|EUR"].v, 1100, "si el guardado ya es viejo, vale el nuevo");
  // Lo demás (cripto, acciones) no tiene ese tope: una cripto sí puede moverse mucho.
  const btc = R.juntarPrecios({}, { "c|btc|belo": { v: 100, m: "ARS", de: "belo" } }, HOY, 1000);
  assert.equal(R.juntarPrecios(btc, { "c|btc|belo": { v: 1000, m: "ARS", de: "belo" } }, HOY, 2000)["c|btc|belo"].v, 1000);
  for (const tipo of ["__proto__", "constructor", "toString", undefined, 7]) {
    assert.equal(typeof P.letraDe({ tipo, moneda: "USD" }), "string", String(tipo)); assert.equal(typeof P.etiquetaDe({ tipo, moneda: "USD" }), "string");
    assert.equal(typeof P.letraDe({ tipo, moneda: "ARS" }), "string");
  }
  assert.equal(P.letraDe({ tipo: "usdt", moneda: "USD" }), "₮"); assert.equal(P.etiquetaDe({ tipo: "usdt", moneda: "USD" }), "USDT ");
});
