// La plata de respaldo: quien tiene su plata en dólares o USDT gasta primero sus pesos y, cuando no alcanzan, lo que falta sale solo de ahí.
// Acá se comprueba la cuenta (src/logic/respaldo.js) contra una billetera hecha aparte, a mano, con miles de usos al azar, y cada caso
// por separado: que el total nunca cambie por pasar plata de un lado al otro, que lo que se borra vuelva, y que nada se cuente dos veces.
import { test } from "node:test";
import assert from "node:assert/strict";
import { limpiar, enPesos, totalDe, quedaCon, vistas } from "../src/logic/platas.js";
import { podesUsar, tuPlata } from "../src/logic/saldo.js";
import { candidatas, respaldoDe, faltaElegir, precioDe, elegir, responderMetas, metaCorregida, porMeta, cubrir, conSello, devolver, entraAPlata, entrar, ajustarEntrada, acomodar, efectoEnPesos, partida,
  plataDe, plataDelMov, monedaDe, salir, ajustarSalida, porSuMoneda } from "../src/logic/respaldo.js";

const HOY = "2026-12-22";
const T0 = Date.parse(HOY + "T08:00:00");
const usdt = (monto, extra = {}) => ({ id: "u", tipo: "usdt", nombre: "USDT", moneda: "USD", monto, color: 1, fecha: HOY, donde: "", ...extra });
// El euro vale 1,10 dólares y el real 0,18: con el dólar a $1.500, $1.650 y $270.
const precios = (porUsdt) => ({ "c|usdt|": { v: porUsdt * 100, m: "ARS", t: T0 }, "d|EUR": { v: 110, m: "USD", t: T0 }, "d|BRL": { v: 18, m: "USD", t: T0 } });
const euros = (monto, extra = {}) => ({ id: "e", tipo: "div", nombre: "Euros", moneda: "EUR", monto, color: 4, fecha: HOY, ...extra });
const billetes = (monto, extra = {}) => ({ id: "d", tipo: "usd", nombre: "Dólares", moneda: "USD", monto, color: 0, fecha: HOY, ...extra });
const DOLAR = 1500_00;
let reloj = T0 + 1000;
const mov = (id, tipo, pesos, extra = {}) => ({ id, tipo, monto: Math.round(pesos * 100), detalle: id, categoria: "otros", medio: "", fecha: HOY, ts: reloj++, mod: reloj, ...extra });
const enUsd = (id, tipo, dolares, extra = {}) => mov(id, tipo, dolares * 1500, { usd: { monto: Math.round(dolares * 100), valor: DOLAR, fecha: HOY, tipo: "cripto" }, ...extra });
// Dicho «usdt»: lo mismo, con la marca de que se dijo así.
const enUsdt = (id, tipo, n, extra = {}) => { const m = enUsd(id, tipo, n, extra); m.usd.en = "usdt"; return m; };
// «cena 20 euros»: queda en pesos (a $1.650 el euro), con lo original aparte.
const enEuros = (id, tipo, n, extra = {}) => mov(id, tipo, n * 1650, { div: { m: "EUR", n: Math.round(n * 100) }, ...extra });
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${que}: ${a} no es ${b}`);

// Una persona: lo mismo que hace app.js al guardar o borrar un movimiento (guardarMov, quitarMov) y antes de dibujar (respaldoAlDia).
// respaldo: null si todavía no eligió ninguna plata.
// otras: más platas además de los USDT. sinPesos: nunca cargó sus pesos.
function persona({ pesos = 0, tiene = 250_00, precio = 1700, respaldo = "u", metas = [], otras = [], sinPesos = false } = {}) {
  const S = { saldo: sinPesos ? null : { monto: Math.round(pesos * 100), ts: T0, fecha: HOY }, platas: { items: [usdt(tiene), ...otras], ...(respaldo !== null && { respaldo }) }, movs: [], metas, dolar: DOLAR, precios: precios(precio), hoy: HOY };
  const poner = (r) => { S.saldo = r.saldo; S.platas = r.platas; return r; };
  return {
    S,
    de: (id) => limpiar(S.platas).items.find((x) => x.id === id).monto,
    guardar(m, solo = false) { const antes = S.movs.find((x) => x.id === m.id) || null, r = poner(acomodar({ ...S, solo }, antes, m, reloj++)); S.movs = S.movs.filter((x) => x.id !== m.id).concat([m]); return r; },
    quitar(id) { const antes = S.movs.find((x) => x.id === id), r = poner(acomodar(S, antes, null, reloj++)); S.movs = S.movs.filter((x) => x.id !== id); return r; },
    alDia() { const r = cubrir(S); if (r) poner(r); return r; },
    precio(p) { S.precios = precios(p); },
    pesos: () => podesUsar(S.saldo, S.movs, S.metas),
    plata: () => respaldoDe(S.platas)?.monto ?? limpiar(S.platas).items[0].monto,
    total: () => totalDe(S.platas, podesUsar(S.saldo, S.movs, S.metas), S.dolar, S.precios).pesos,
  };
}

/* ---------- 1. qué plata puede ser y cómo se guarda ---------- */
test("de cuál puede salir: solo de una que es un número en dólares", () => {
  const p = { items: [usdt(100), { ...usdt(50), id: "d", tipo: "usd", nombre: "Dólares" }, { id: "c", tipo: "cripto", nombre: "Cripto", moneda: "USD", monto: 10, color: 5, cosas: [{ t: "BTC", n: 0.01 }] },
    { id: "i", tipo: "inv", nombre: "Plazo fijo", moneda: "ARS", monto: 500000, color: 3 }] };
  assert.deepEqual(candidatas(p).map((x) => x.id), ["u", "d"]);
  assert.equal(faltaElegir(p), true);
  assert.equal(respaldoDe(p), null);
  assert.equal(respaldoDe({ ...p, respaldo: "d" }).id, "d");
  assert.equal(faltaElegir({ ...p, respaldo: "d" }), false);
  assert.equal(faltaElegir({ ...p, respaldo: "" }), false, "si dijo que de ninguna, no se pregunta de nuevo");
  assert.equal(faltaElegir({ items: [p.items[2], p.items[3]] }), false, "sin nada en dólares no hay qué preguntar");
});

test("lo que llega de otro lado se limpia: una elegida que ya no existe o no sirve se va, y el «no» queda", () => {
  assert.equal(limpiar({ items: [usdt(1)], respaldo: "u", porPreguntar: 500, metasVistas: true }).respaldo, "u");
  assert.equal(limpiar({ items: [usdt(1)], respaldo: "u", porPreguntar: 500 }).porPreguntar, 500);
  assert.equal(limpiar({ items: [usdt(1)], respaldo: "u", metasVistas: true }).metasVistas, true);
  assert.equal("respaldo" in limpiar({ items: [usdt(1)], respaldo: "otra" }), false, "se borró esa plata: hay que volver a preguntar");
  assert.equal("respaldo" in limpiar({ items: [{ ...usdt(1), tipo: "cripto", cosas: [{ t: "BTC", n: 1 }] }], respaldo: "u" }), false);
  assert.equal(limpiar({ items: [usdt(1)], respaldo: "" }).respaldo, "");
  for (const raro of [{ respaldo: 7 }, { respaldo: {} }, { respaldo: "u", porPreguntar: "mucho" }, { respaldo: "u", porPreguntar: -5 }, { respaldo: "u", porPreguntar: Infinity }, { respaldo: "", porPreguntar: 9 }]) {
    const q = limpiar({ items: [usdt(1)], ...raro });
    assert.equal("porPreguntar" in q, false, JSON.stringify(raro));
    assert.ok(q.respaldo === undefined || q.respaldo === "u" || q.respaldo === "", JSON.stringify(raro));
  }
  // Limpiar dos veces da lo mismo: las pantallas lo hacen en cada lectura.
  const una = limpiar({ items: [usdt(123.456)], respaldo: "u", porPreguntar: 10, metasVistas: true });
  assert.deepEqual(limpiar(una), una);
});

test("el precio es el mismo que se ve en Inicio", () => {
  assert.equal(precioDe(usdt(100), DOLAR, precios(1738.03)), 1738.03);
  assert.equal(precioDe(usdt(100), DOLAR, {}), 1500, "sin precio de la app, vale el dólar elegido");
  assert.equal(precioDe(usdt(100), 0, {}), 0, "sin ningún precio, no se puede");
  assert.equal(precioDe({ ...usdt(100), tipo: "usd" }, DOLAR, precios(1738)), 1500, "los dólares en billete van con el dólar elegido");
});

/* ---------- 2. cubrir: lo que falta sale de la plata ---------- */
test("con pesos de sobra no sale nada", () => {
  const p = persona({ pesos: 100000 });
  const r = p.guardar(mov("super", "gasto", 20000));
  assert.equal(r.salio, null);
  assert.equal(p.pesos(), 80000_00);
  assert.equal(p.plata(), 250_00);
});

test("sin pesos, el gasto sale entero de la plata y el total baja justo lo gastado", () => {
  const p = persona({ pesos: 0, tiene: 250_00, precio: 1738.03 }), antes = p.total();
  const super1 = mov("super", "gasto", 20000), r = p.guardar(super1);
  assert.equal(p.pesos(), 0, "los pesos quedan en cero, no abajo");
  cerca(p.plata(), 250_00 - 2000000 / 1738.03, "lo que salió");
  assert.equal(p.total(), antes - 20000_00, "el total baja lo gastado, ni un peso más");
  assert.deepEqual({ id: r.salio.id, p: r.salio.p }, { id: "u", p: 20000_00 });
  assert.equal(super1.cub.p, 20000_00, "el gasto se lleva anotado cuánto se pasó por él");
  cerca(super1.cub.n, 2000000 / 1738.03, "y cuántos USDT fueron");
});

test("primero los pesos: los 100 mil que te regalaron se gastan antes de tocar la plata", () => {
  const p = persona({ pesos: 0, tiene: 250_00 });
  p.guardar(mov("regalo", "ingreso", 100000));
  assert.equal(p.pesos(), 100000_00);
  assert.equal(p.guardar(mov("a", "gasto", 60000)).salio, null);
  assert.equal(p.plata(), 250_00, "todavía no se tocó");
  const b = mov("b", "gasto", 60000), r = p.guardar(b);
  assert.equal(r.salio.p, 20000_00, "de los 60, 40 salieron de los pesos y 20 de la plata");
  assert.equal(b.cub.p, 20000_00);
  assert.equal(p.pesos(), 0);
  cerca(p.plata(), 250_00 - 2000000 / 1700, "plata");
});

test("si la plata no alcanza, sale toda y los pesos quedan abajo por el resto", () => {
  const p = persona({ pesos: 0, tiene: 10_00, precio: 1700 }), antes = p.total();
  p.guardar(mov("alquiler", "gasto", 50000));
  assert.equal(p.plata(), 0);
  assert.equal(p.pesos(), -(50000_00 - 17000_00));
  assert.equal(p.total(), antes - 50000_00);
  assert.equal(p.guardar(mov("pan", "gasto", 1000)).salio, null, "sin nada en la plata, no hay de dónde sacar");
});

test("sin precio no se pasa nada; cuando el precio llega, se pasa lo que faltaba", () => {
  const p = persona({ pesos: 0, tiene: 250_00 });
  p.S.precios = {}; p.S.dolar = 0;
  assert.equal(p.guardar(mov("super", "gasto", 20000)).salio, null);
  assert.equal(p.pesos(), -20000_00);
  assert.equal(p.plata(), 250_00);
  p.precio(2000);
  assert.equal(p.alDia().p, 20000_00);
  assert.equal(p.pesos(), 0);
  assert.equal(p.plata(), 240_00);
  assert.equal(p.alDia(), null, "y no se pasa dos veces");
});

test("sin plata elegida, o si dijo que no, todo sigue como antes", () => {
  for (const respaldo of [null, ""]) {
    const p = persona({ pesos: 0, respaldo }), m = mov("super", "gasto", 20000), platas = p.S.platas, saldo = p.S.saldo;
    const r = p.guardar(m);
    assert.equal(r.salio, null);
    assert.equal(r.platas, platas, "ni se toca");
    assert.equal(r.saldo, saldo);
    assert.equal(p.pesos(), -20000_00);
    assert.equal("cub" in m, false);
  }
});

test("lo guardado en metas en pesos no se toca: lo que falta para no usarlo sale de la plata", () => {
  const p = persona({ pesos: 50000, metas: [{ id: "m", nombre: "Viaje", moneda: "ARS", objetivo: 0, ahorrado: 30000_00 }] });
  assert.equal(p.pesos(), 20000_00, "de los 50, 30 están guardados");
  const r = p.guardar(mov("super", "gasto", 25000));
  assert.equal(r.salio.p, 5000_00);
  assert.equal(p.pesos(), 0);
  assert.equal(tuPlata(p.S.saldo, p.S.movs), 30000_00, "lo guardado sigue entero");
});

test("lo comprado con crédito no saca nada hasta que se paga la tarjeta", () => {
  const p = persona({ pesos: 0 });
  assert.equal(p.guardar(mov("zapas", "gasto", 80000, { medio: "credito", enTarjeta: true })).salio, null);
  assert.equal(p.plata(), 250_00);
  assert.equal(p.guardar(mov("visa", "gasto", 80000, { categoria: "tarjeta" })).salio.p, 80000_00);
});

test("un ingreso en pesos no devuelve lo que ya se pasó: esa venta ya se hizo", () => {
  const p = persona({ pesos: 0 });
  p.guardar(mov("super", "gasto", 17000));
  cerca(p.plata(), 240_00, "plata");
  p.guardar(mov("changa", "ingreso", 50000));
  assert.equal(p.pesos(), 50000_00);
  cerca(p.plata(), 240_00, "plata");
});

/* ---------- 3. borrar, cambiar, deshacer ---------- */
test("borrar un gasto devuelve a la plata justo lo que había salido por él, aunque el precio haya cambiado", () => {
  const p = persona({ pesos: 0, precio: 1700 });
  p.guardar(mov("super", "gasto", 17000));
  cerca(p.plata(), 240_00, "salieron 10");
  p.precio(2500);
  p.quitar("super");
  cerca(p.plata(), 250_00, "volvieron los 10, no lo que valen hoy");
  assert.equal(p.pesos(), 0, "y no quedan pesos que no existen");
});

test("borrar un gasto que salió mitad de los pesos y mitad de la plata devuelve cada parte a su lugar", () => {
  const p = persona({ pesos: 30000, precio: 2000 });
  p.guardar(mov("tele", "gasto", 50000));
  assert.equal(p.pesos(), 0); cerca(p.plata(), 240_00, "salieron 10");
  p.quitar("tele");
  assert.equal(p.pesos(), 30000_00); cerca(p.plata(), 250_00, "plata");
});

test("achicar un gasto devuelve la parte que sobra, y agrandarlo saca solo la diferencia, al precio de hoy", () => {
  const p = persona({ pesos: 0, precio: 2000 });
  p.guardar(mov("super", "gasto", 40000));
  cerca(p.plata(), 230_00, "salieron 20");
  p.precio(4000);
  const chico = { ...p.S.movs[0], monto: 30000_00 };
  delete chico.cub; // la hoja de anotar arma el movimiento de nuevo: lo anotado se toma del que estaba guardado
  p.guardar(chico);
  cerca(p.plata(), 235_00, "vuelve la cuarta parte de lo que había salido (5), no lo que valen hoy 10 mil pesos");
  assert.equal(p.pesos(), 0);
  assert.equal(chico.cub.p, 30000_00);
  const grande = { ...chico, monto: 38000_00 };
  p.guardar(grande);
  cerca(p.plata(), 233_00, "los 8 mil de más salen al precio de hoy: 2");
  assert.equal(grande.cub.p, 38000_00);
  assert.equal(p.pesos(), 0);
});

test("cambiarle la categoría a un gasto viejo no vuelve a hacer la cuenta con el precio de hoy", () => {
  const p = persona({ pesos: 0, precio: 2000 });
  p.guardar(mov("super", "gasto", 40000));
  const plata = p.plata(), saldo = p.S.saldo, platas = p.S.platas;
  p.precio(9000);
  const r = p.guardar({ ...p.S.movs[0], categoria: "super", cub: undefined });
  assert.equal(r.saldo, saldo); assert.equal(r.platas, platas);
  assert.equal(p.plata(), plata);
  assert.equal(p.S.movs[0].cub.p, 40000_00, "y sigue anotado lo que salió por él");
});

test("un gasto que pasa a ser «de antes» o un gasto que en realidad era un ingreso: lo que salió por él vuelve", () => {
  const p = persona({ pesos: 0, precio: 2000 });
  p.guardar(mov("a", "gasto", 20000));
  p.guardar({ ...p.S.movs[0], previo: true });
  cerca(p.plata(), 250_00, "plata"); assert.equal(p.pesos(), 0); assert.equal("cub" in p.S.movs[0], false);
  p.guardar(mov("b", "gasto", 20000));
  p.guardar({ ...p.S.movs[1], tipo: "ingreso" });
  cerca(p.plata(), 250_00, "plata"); assert.equal(p.pesos(), 20000_00);
});

test("si después escribió a mano cuánto tiene, borrar un gasto viejo no le cambia ese número", () => {
  const p = persona({ pesos: 0, precio: 2000 });
  p.guardar(mov("super", "gasto", 20000));
  p.S.platas = { ...p.S.platas, items: [{ ...respaldoDe(p.S.platas), monto: 300_00, desde: reloj++ }] };
  p.quitar("super");
  assert.equal(p.plata(), 300_00, "lo que escribió es lo que hay");
  assert.equal(p.pesos(), 0, "y tampoco aparecen pesos que no tiene");
});

test("«Deshacer» un borrado repone todo junto: el gasto vuelve con lo suyo anotado, ni más ni menos", () => {
  // Mitad de los pesos y mitad de la plata: es el caso en que volver a hacer la cuenta le anotaría el doble.
  const p = persona({ pesos: 40000, precio: 1700 });
  const m = mov("nafta", "gasto", 74000);
  p.guardar(m);
  const foto = { saldo: p.S.saldo, platas: p.S.platas, cub: { ...m.cub } };
  assert.equal(m.cub.p, 34000_00);
  p.quitar("nafta");
  assert.equal(p.pesos(), 40000_00); cerca(p.plata(), 250_00, "plata");
  // «Deshacer»: el movimiento vuelve tal cual, sin hacer la cuenta, y los pesos y las platas quedan como en la foto (app.js: sinTocarLaPlata y volverALaFoto).
  p.S.movs.push(m); p.S.saldo = foto.saldo; p.S.platas = foto.platas;
  assert.deepEqual(m.cub, foto.cub);
  assert.equal(p.pesos(), 0); cerca(p.plata(), 230_00, "plata");
  assert.equal(p.alDia(), null, "y no queda nada por pasar");
  // Y borrarlo de nuevo devuelve lo mismo que la primera vez.
  p.quitar("nafta");
  assert.equal(p.pesos(), 40000_00); cerca(p.plata(), 250_00, "plata");
});

test("si después corrigió sus pesos a mano, lo que se había pasado antes ya está dentro de ese número y no se devuelve", () => {
  const p = persona({ pesos: 0, precio: 2000 });
  const viejo = mov("super", "gasto", 20000, { fecha: "2026-12-30" }); // con fecha de más adelante: sigue contando después de corregir
  p.guardar(viejo);
  cerca(p.plata(), 240_00, "salieron 10");
  p.S.saldo = { monto: 50000_00, ts: reloj++, fecha: HOY }; // «Mi plata»: tengo 50 mil
  const plata = p.plata();
  p.quitar("super");
  assert.equal(p.plata(), plata, "la plata no cambia");
  assert.equal(p.S.saldo.monto, 50000_00, "y el número que escribió, tampoco");
});

test("el sello nunca dice que se pasó más de lo que el gasto vale", () => {
  const p = persona({ pesos: 0, precio: 2000 });
  p.S.precios = {}; p.S.dolar = 0;
  p.guardar(mov("a", "gasto", 30000)); // sin precio: queda abajo
  p.precio(2000);
  const b = mov("b", "gasto", 10000);
  assert.equal(p.guardar(b).salio.p, 40000_00, "se pasa todo lo que faltaba");
  assert.equal(b.cub.p, 10000_00, "pero a este gasto se le anota solo lo suyo");
  cerca(b.cub.n, 5_00, "n");
  assert.equal(conSello({ monto: 5000, cub: { id: "otra", n: 1, p: 100 } }, { id: "u", n: 1, p: 100 }).id, "otra", "lo que salió de otra plata no se mezcla");
  assert.equal(devolver({ saldo: p.S.saldo, platas: p.S.platas }, null, 100, HOY), null);
  assert.equal(devolver({ saldo: p.S.saldo, platas: p.S.platas }, b.cub, 0, HOY), null);
});

/* ---------- 4. lo que se cobra en dólares entra a la plata ---------- */
test("lo cobrado en dólares entra a la plata y no a los pesos", () => {
  const p = persona({ pesos: 5000, tiene: 250_00 });
  const m = enUsd("sueldo", "ingreso", 500);
  p.guardar(m);
  assert.equal(p.plata(), 750_00);
  assert.equal(p.pesos(), 5000_00, "los pesos no se mueven");
  assert.equal(m.previo, true); assert.equal(m.aPlata.n, 500_00);
  // Lo que no entra: un gasto en dólares, un ingreso en pesos, lo de un grupo, lo de ejemplo, lo devuelto a la tarjeta, lo que ya entró.
  for (const otro of [enUsd("netflix", "gasto", 16), mov("changa", "ingreso", 1000), enUsd("gp_g1_x", "ingreso", 10), enUsd("ej_1", "ingreso", 10), enUsd("dev", "ingreso", 10, { medio: "credito" }), enUsd("ya", "ingreso", 10, { previo: true })])
    assert.equal(entraAPlata(p.S.platas, otro), false, otro.id);
  assert.equal(entraAPlata({ items: [usdt(1)] }, enUsd("x", "ingreso", 10)), false, "sin plata elegida, como siempre");
});

test("un gasto en dólares que se anota solo (un fijo) se paga como siempre: de los pesos y, si no alcanzan, de la plata", () => {
  const p = persona({ pesos: 0, precio: 1500 });
  const m = enUsd("fx_netflix_2026-12", "gasto", 16);
  p.guardar(m, true);
  assert.equal("aPlata" in m, false); assert.equal("dePlata" in m, false); assert.equal("previo" in m, false);
  assert.equal(p.pesos(), 0); cerca(p.plata(), 234_00, "salieron 16");
  cerca(m.cub.n, 16_00, "y el gasto lleva anotado lo que se pasó por él");
  // Con pesos de sobra, sale de los pesos y la plata no se toca.
  const q = persona({ pesos: 100000, precio: 1500 }), n = enUsd("fx_netflix_2026-12", "gasto", 16);
  q.guardar(n, true);
  assert.equal(q.pesos(), 100000_00 - 24000_00); assert.equal(q.plata(), 250_00);
  // Lo que se cobra solo (el sueldo en dólares) entra a la plata de respaldo, como siempre; sin plata elegida, a los pesos.
  const s = enUsd("fx_sueldo_2026-12", "ingreso", 500); q.guardar(s, true);
  assert.equal(q.plata(), 750_00); assert.equal(s.aPlata.id, "u");
  const sin = persona({ respaldo: null, otras: [billetes(100_00)] }), t = enUsd("fx_sueldo_2026-12", "ingreso", 500);
  sin.guardar(t, true);
  assert.equal("aPlata" in t, false); assert.equal(sin.de("d"), 100_00); assert.equal(sin.pesos(), 750000_00);
});

/* ---------- 4 bis. lo que se anota aclarando la moneda sale de la plata de esa moneda (pedido del usuario, 2026-12-22) ---------- */
test("de cuál sale lo que se anota en una moneda", () => {
  const cripto = { id: "c", tipo: "cripto", nombre: "Cripto", moneda: "USD", monto: 10, color: 5, cosas: [{ t: "USDT", n: 100 }] };
  const todo = { items: [usdt(100), billetes(50_00), euros(300_00), cripto, { id: "i", tipo: "otra", nombre: "Otra", moneda: "USD", monto: 9, color: 3 }] };
  // Dicho «usdt»: los USDT. Dicho «dólares», sin haber elegido de dónde gasta: los que cargó como «Dólares», nunca los USDT.
  assert.equal(plataDe(todo, "usdt").id, "u");
  assert.equal(plataDe(todo, "usd").id, "d");
  assert.equal(plataDe({ items: [usdt(100)] }, "usd"), null, "«netflix 10 dólares» puede ser un precio pagado en pesos: sin elegir, no sale de los USDT");
  assert.equal(plataDe({ items: [usdt(100)], respaldo: "" }, "usd"), null, "y menos si dijo que no gasta de ahí");
  // Con una elegida para gastar, lo que está en dólares sale de esa, sea del tipo que sea.
  assert.equal(plataDe({ ...todo, respaldo: "u" }, "usd").id, "u");
  assert.equal(plataDe({ ...todo, respaldo: "d" }, "usd").id, "d");
  assert.equal(plataDe({ ...todo, respaldo: "d" }, "usdt").id, "u", "dicho «usdt», sus USDT aunque gaste de los dólares");
  assert.equal(plataDe({ items: [billetes(50_00)], respaldo: "d" }, "usdt").id, "d", "sin USDT cargados, de donde dijo que gasta");
  assert.equal(plataDe({ items: [billetes(50_00)] }, "usdt"), null);
  assert.equal(plataDe(todo, "usdc"), null);
  // Otras monedas: la de esa moneda y ninguna otra.
  assert.equal(plataDe(todo, "EUR").id, "e");
  assert.equal(plataDe(todo, "BRL"), null);
  // Nunca una con varias monedas adentro, ni una «Otra» en dólares.
  assert.equal(plataDe({ items: [cripto, todo.items[4]] }, "usdt"), null);
  assert.equal(plataDe({ items: [cripto, todo.items[4]] }, "usd"), null);
  // Con dos de la misma moneda: la de respaldo, después las que se ven en su orden, y las apagadas al final.
  const dos = { items: [usdt(1, { id: "a" }), usdt(2, { id: "b" })] };
  assert.equal(plataDe(dos, "usdt").id, "a");
  assert.equal(plataDe({ ...dos, orden: ["b", "a"] }, "usdt").id, "b");
  assert.equal(plataDe({ ...dos, ocultas: ["a"] }, "usdt").id, "b");
  assert.equal(plataDe({ ...dos, ocultas: ["a", "b"] }, "usdt").id, "a", "si están todas apagadas, igual sale de una");
  assert.equal(plataDe({ ...dos, respaldo: "b" }, "usdt").id, "b");
  // Lo que no es una moneda, o llega roto.
  for (const raro of ["", "ARS", "pesos", "__proto__", "constructor", undefined, null, 7, {}]) assert.equal(plataDe(todo, raro), null, String(raro));
  for (const raro of [undefined, null, {}, { items: "x" }, { items: [null, 5, { id: "z" }] }]) assert.equal(plataDe(raro, "usdt"), null);
  // En qué moneda está cada movimiento.
  assert.equal(monedaDe(enUsd("a", "gasto", 1)), "usd"); assert.equal(monedaDe(enUsdt("a", "gasto", 1)), "usdt"); assert.equal(monedaDe(enEuros("a", "gasto", 1)), "EUR");
  assert.equal(monedaDe(mov("a", "gasto", 1)), ""); assert.equal(monedaDe(mov("a", "gasto", 1, { div: { m: "__proto__", n: 5 } })), ""); assert.equal(monedaDe(null), "");
  assert.equal(monedaDe(mov("a", "gasto", 1, { usd: { monto: 5, en: "bitcoin" } })), "usd");
});

test("«15 usdt cena»: sale de los USDT aunque haya pesos, y los pesos no se tocan", () => {
  const p = persona({ pesos: 100000, tiene: 250_00, precio: 1700 }), antes = p.total();
  const m = enUsdt("cena", "gasto", 15);
  const r = p.guardar(m);
  assert.equal(p.plata(), 235_00, "bajaron justo 15");
  assert.equal(p.pesos(), 100000_00, "los pesos, igual");
  assert.equal(m.previo, true); assert.deepEqual({ id: m.dePlata.id, n: m.dePlata.n }, { id: "u", n: 15_00 });
  assert.equal("cub" in m, false); assert.equal(r.salio, null, "no es lo de «no alcanzan los pesos»");
  assert.equal(p.total(), antes - 15 * 1700_00, "el total baja lo que valen esos 15 USDT");
  // Sin aclarar la moneda, primero los pesos: la plata no se toca mientras alcancen.
  p.guardar(mov("super", "gasto", 30000));
  assert.equal(p.pesos(), 70000_00); assert.equal(p.plata(), 235_00);
  // Y cuando no alcanzan, lo que falta sale de los USDT (regla de siempre).
  const g = mov("alquiler", "gasto", 240000);
  p.guardar(g);
  assert.equal(p.pesos(), 0); cerca(p.plata(), 235_00 - 100_00, "170.000 que faltaban, a 1.700");
  // Lo dicho en dólares, sin más, también sale de donde dijo que gasta.
  const d = enUsd("libro", "gasto", 10);
  p.guardar(d);
  cerca(p.plata(), 125_00, "bajaron 10 más"); assert.equal(d.dePlata.id, "u");
});

test("lo anotado en una moneda vale también sin haber elegido de dónde se gasta, y sin haber cargado los pesos", () => {
  for (const respaldo of [null, ""]) {
    const p = persona({ pesos: 50000, respaldo });
    const m = enUsdt("cena", "gasto", 15);
    p.guardar(m);
    assert.equal(p.de("u"), 235_00, "respaldo " + JSON.stringify(respaldo)); assert.equal(p.pesos(), 50000_00); assert.equal(m.previo, true);
    // «15 dólares», en cambio, no sale de los USDT de quien no los eligió: es un gasto en pesos.
    const d = enUsd("netflix", "gasto", 10);
    p.guardar(d);
    assert.equal(p.de("u"), 235_00); assert.equal(p.pesos(), 35000_00); assert.equal("dePlata" in d, false); assert.equal("previo" in d, false);
  }
  const sin = persona({ sinPesos: true, respaldo: null });
  sin.guardar(enUsdt("cena", "gasto", 15));
  assert.equal(sin.de("u"), 235_00); assert.equal(sin.S.saldo, null, "no hace falta un número de pesos para esto");
});

test("borrar o corregir lo que salió de una plata la deja como corresponde", () => {
  const p = persona({ pesos: 100000 });
  const m = enUsdt("cena", "gasto", 15);
  p.guardar(m);
  // Era más: salen los que faltan. Era menos: vuelven.
  const mas = { ...enUsdt("cena", "gasto", 40), ts: m.ts }; p.guardar(mas);
  assert.equal(p.plata(), 210_00); assert.equal(mas.dePlata.n, 40_00); assert.equal(mas.previo, true); assert.equal(mas.dePlata.t, m.dePlata.t, "el sello es el mismo");
  const menos = { ...enUsdt("cena", "gasto", 5), ts: m.ts }; p.guardar(menos);
  assert.equal(p.plata(), 245_00); assert.equal(menos.dePlata.n, 5_00);
  // Cambiar otra cosa (la categoría) no mueve nada.
  const igual = { ...menos, categoria: "comida" }; p.guardar(igual);
  assert.equal(p.plata(), 245_00);
  // Pasó a ser en pesos: vuelve todo, y ahora resta de los pesos como cualquier gasto.
  const enPesos = mov("cena", "gasto", 9000, { ts: m.ts, previo: true }); p.guardar(enPesos);
  assert.equal(p.plata(), 250_00); assert.equal(p.pesos(), 91000_00);
  assert.equal("dePlata" in enPesos, false); assert.equal("previo" in enPesos, false, "deja de estar «ya contado»: ahora sale de los pesos");
  // Borrarlo devuelve lo que había salido.
  const otro = enUsdt("taxi", "gasto", 20); p.guardar(otro);
  assert.equal(p.plata(), 230_00);
  p.quitar("taxi");
  assert.equal(p.plata(), 250_00); assert.equal(p.pesos(), 91000_00);
  // Si pasa a pagarse con crédito, vuelve: ya no salió de ahí (sale cuando se pague la tarjeta).
  const q = persona({ pesos: 1000, respaldo: null }), a = enUsdt("x", "gasto", 30);
  q.guardar(a); assert.equal(q.de("u"), 220_00);
  const b = { ...enUsdt("x", "gasto", 30, { medio: "credito" }), ts: a.ts, previo: true }; q.guardar(b);
  assert.equal(q.de("u"), 250_00); assert.equal("dePlata" in b, false); assert.equal("previo" in b, false);
  // Y si después se corrige que no era con crédito, vuelve a salir de los USDT.
  const c = { ...enUsdt("x", "gasto", 30), ts: a.ts }; q.guardar(c);
  assert.equal(q.de("u"), 220_00); assert.equal(c.dePlata.n, 30_00); assert.equal(c.previo, true); assert.equal(q.pesos(), 1000_00);
});

test("corregir de qué lado es: un gasto en USDT que era un ingreso vuelve y entra, sin pasar por los pesos", () => {
  // «50 usdt» anotado como gasto y corregido a ingreso: los 50 que habían salido vuelven y además entran 50. Los pesos no se enteran.
  const p = persona({ pesos: 100000 });
  const g = enUsdt("x", "gasto", 50); p.guardar(g);
  assert.equal(p.plata(), 200_00);
  const i = { ...enUsdt("x", "ingreso", 50), ts: g.ts, previo: true }; p.guardar(i);
  assert.equal(p.plata(), 300_00); assert.equal(p.pesos(), 100000_00);
  assert.equal(i.aPlata.n, 50_00); assert.equal("dePlata" in i, false); assert.equal(i.previo, true);
  // Y al revés.
  const otra = { ...enUsdt("x", "gasto", 50), ts: g.ts, previo: true }; p.guardar(otra);
  assert.equal(p.plata(), 200_00); assert.equal(p.pesos(), 100000_00); assert.equal(otra.dePlata.n, 50_00); assert.equal("aPlata" in otra, false);
  // Guardarlo de nuevo igual no mueve nada.
  p.guardar({ ...otra }); p.guardar({ ...otra });
  assert.equal(p.plata(), 200_00);
});

test("lo que se había pasado a pesos por un gasto vuelve antes de que salga lo suyo: «alquiler 150000» corregido a US$ 200", () => {
  const p = persona({ pesos: 0, precio: 1500 });
  const g = mov("alquiler", "gasto", 150000); p.guardar(g);
  cerca(p.plata(), 150_00, "se pasaron 100 USDT para cubrirlo");
  const h = { ...enUsd("alquiler", "gasto", 200), ts: g.ts }; p.guardar(h);
  cerca(p.plata(), 50_00, "vuelven los 100 y salen los 200, como si se hubiera anotado así desde el principio");
  assert.equal(h.dePlata.n, 200_00, "sin quedarse corto"); assert.equal("cub" in h, false); assert.equal(p.pesos(), 0);
  // Lo mismo anotado así desde el principio.
  const q = persona({ pesos: 0, precio: 1500 }); q.guardar(enUsd("alquiler", "gasto", 200));
  cerca(q.plata(), p.plata(), "da igual el camino");
});

test("si la plata no alcanzó, corregirle otra cosa al gasto no vuelve a intentar sacar el resto", () => {
  const p = persona({ pesos: 0, tiene: 10_00, respaldo: null });
  const m = enUsdt("alquiler", "gasto", 100); p.guardar(m);
  assert.equal(p.de("u"), 0); assert.equal(m.dePlata.n, 10_00);
  p.guardar(enUsdt("cobro", "ingreso", 500));
  assert.equal(p.de("u"), 500_00);
  // Solo la categoría: no se mueve nada.
  const cat = { ...m, categoria: "casa" }; p.guardar(cat);
  assert.equal(p.de("u"), 500_00, "siguen los 500"); assert.equal(cat.dePlata.n, 10_00);
  // Si le corrige cuánto fue, ahí sí se hace la cuenta de nuevo con lo que hay.
  const menos = { ...enUsdt("alquiler", "gasto", 60), ts: m.ts, previo: true }; p.guardar(menos);
  assert.equal(p.de("u"), 450_00, "vuelven los 10 y salen 60"); assert.equal(menos.dePlata.n, 60_00);
});

test("lo anotado antes de que la persona escribiera a mano cuánto tiene no vuelve a salir al corregirle la moneda", () => {
  // «cena 15» en pesos; después mira su app y corrige los USDT a 235 (ya sin esos 15); después corrige la cena a US$ 15.
  const p = persona({ pesos: 100000 });
  const mal = mov("cena", "gasto", 15); p.guardar(mal);
  p.S.platas = { ...p.S.platas, items: limpiar(p.S.platas).items.map((x) => ({ ...x, monto: 235_00, desde: reloj++ })) };
  const bien = { ...enUsd("cena", "gasto", 15), ts: mal.ts }; p.guardar(bien);
  assert.equal(p.plata(), 235_00, "ese número ya lo tenía en cuenta"); assert.equal(bien.previo, true); assert.equal("dePlata" in bien, false);
  assert.equal(p.pesos(), 100000_00, "y deja de restar de los pesos");
  assert.deepEqual(Object.keys(porSuMoneda(p.S.platas, mal, { ...enUsd("cena", "gasto", 15), ts: mal.ts })), ["adentro"], "es lo que la hoja mira para no prometer que sale de ahí");
  assert.deepEqual(Object.keys(porSuMoneda(p.S.platas, null, enUsd("otra", "gasto", 15))), ["plata"], "uno nuevo siempre sale");
  // Volver a pasarlo a pesos y otra vez a dólares tampoco lo saca.
  const aPesos = mov("cena", "gasto", 15, { ts: mal.ts, previo: true }); p.guardar(aPesos);
  const otraVez = { ...enUsd("cena", "gasto", 15), ts: mal.ts, previo: true }; p.guardar(otraVez);
  assert.equal(p.plata(), 235_00);
  // Lo que se anota después de esa corrección sí sale, tenga la fecha que tenga.
  const nuevo = enUsdt("taxi", "gasto", 5, { fecha: "2026-12-01" }); p.guardar(nuevo);
  assert.equal(p.plata(), 230_00);
});

test("un sello roto (de una copia armada o de otro dispositivo) no rompe la plata ni inventa plata", () => {
  for (const sello of [{ id: "u" }, { id: "u", n: NaN }, { id: "u", n: "15" }, { id: "u", n: -40 }, { id: "u", n: Infinity }]) {
    const p = persona({ pesos: 0, respaldo: null });
    p.S.movs = [{ ...enUsdt("x", "gasto", 15), previo: true, dePlata: { ...sello, t: reloj++ } }];
    p.quitar("x");
    assert.equal(p.de("u"), 250_00, JSON.stringify(sello));
    p.S.movs = [{ ...enUsdt("y", "ingreso", 15), previo: true, aPlata: { ...sello, t: reloj++ } }];
    p.quitar("y");
    assert.ok(Number.isFinite(p.de("u")) && p.de("u") >= 0 && p.de("u") <= 250_00, JSON.stringify(sello) + ": " + p.de("u"));
  }
  // Un sello que dice que salió muchísimo más de lo que fue el gasto devuelve, como mucho, lo que fue el gasto.
  const p = persona({ pesos: 0, respaldo: null });
  p.S.movs = [{ ...enUsdt("x", "gasto", 15), previo: true, dePlata: { id: "u", n: 1e12, t: reloj++ } }];
  p.quitar("x");
  assert.equal(p.de("u"), 265_00);
  // Y un monto que no es un número no deja la plata sin número.
  p.S.movs = [{ ...enUsdt("z", "gasto", 15), previo: true, dePlata: { id: "u", n: 15_00, t: reloj++ } }];
  const roto = { ...enUsdt("z", "gasto", 15), ts: 1, previo: true }; roto.usd.monto = NaN; p.guardar(roto);
  assert.ok(Number.isFinite(p.de("u")));
});

test("comprar o guardar la moneda no es gastarla: lo marcado así no sale de su plata", () => {
  const p = persona({ pesos: 500000, otras: [euros(300_00)] });
  const compra = enUsd("c", "gasto", 100, { sinPlata: true }); p.guardar(compra);
  assert.equal(p.plata(), 250_00, "los USDT no bajan"); assert.equal(p.pesos(), 350000_00, "es un gasto en pesos, como siempre"); assert.equal("dePlata" in compra, false);
  const enEu = mov("e", "gasto", 165000, { sinPlata: true }); p.guardar(enEu);
  assert.equal(p.de("e"), 300_00);
  assert.equal(plataDelMov(p.S.platas, enUsdt("z", "gasto", 5, { sinPlata: true })), null);
});

test("lo que sale de una plata vale en pesos lo que vale esa plata: lo anotado es justo lo que baja el «Te queda»", () => {
  const p = persona({ pesos: 100000, precio: 1738.03 }), antes = p.total();
  const m = enUsdt("cena", "gasto", 15); // llega cotizado con el dólar de Ajustes ($1.500): 22.500
  p.guardar(m);
  assert.equal(m.usd.valor, 173803, "queda con lo que valen los USDT en su app"); assert.equal(m.monto, Math.round(1500 * 1738.03));
  assert.ok(Math.abs(antes - p.total() - m.monto) <= 1, "y eso es lo que baja el total: " + (antes - p.total()) + " y " + m.monto);
  // El precio cambia. Corregirle la categoría no lo vuelve a cotizar: los pesos quedan como se anotaron.
  p.precio(2000);
  const cat = { ...m, categoria: "comida", mod: m.mod + 1 }; p.guardar(cat);
  assert.equal(cat.monto, m.monto); assert.equal(cat.usd.valor, 173803);
  // Corregirle cuánto fue sí: la hoja lo trae con el dólar de Ajustes y queda con el precio de la plata de ahora.
  const mas = { ...enUsdt("cena", "gasto", 20), ts: m.ts, previo: true }; p.guardar(mas);
  assert.equal(mas.usd.valor, 200000); assert.equal(mas.monto, 20 * 2000_00); assert.equal(mas.dePlata.n, 20_00);
  // Lo que entra, igual; aunque en la plata no alcance, el gasto vale todo lo que fue.
  const cobro = enUsd("sueldo", "ingreso", 500); p.guardar(cobro);
  assert.equal(cobro.monto, 500 * 2000_00);
  const q = persona({ pesos: 0, tiene: 10_00, precio: 1700 }), grande = enUsdt("alquiler", "gasto", 100); q.guardar(grande);
  assert.equal(grande.monto, 100 * 1700_00); assert.equal(grande.dePlata.n, 10_00);
  // Dólares en billete: valen el dólar de Ajustes, así que no cambia nada. Euros: lo que vale el euro, en pesos enteros.
  const r = persona({ pesos: 0, respaldo: null, otras: [billetes(100_00), euros(300_00)] });
  const libro = enUsd("libro", "gasto", 10); r.guardar(libro);
  assert.equal(libro.monto, 15000_00); assert.equal(libro.usd.valor, DOLAR); assert.equal(libro.dePlata.id, "d");
  const taxi = mov("taxi", "gasto", 33333.33, { div: { m: "EUR", n: 20_00 } }); r.guardar(taxi);
  assert.equal(taxi.monto, 33000_00, "20 euros a $1.650");
  // Sin precio de esa plata no se inventa nada: queda con los pesos que traía. Y lo que no sale de una plata, tampoco se toca.
  const s = persona({ pesos: 0, respaldo: null }); s.S.precios = {}; s.S.dolar = 0;
  const sinPrecio = enUsdt("x", "gasto", 5); s.guardar(sinPrecio);
  assert.equal(sinPrecio.monto, 7500_00); assert.equal(sinPrecio.usd.valor, DOLAR); assert.equal(sinPrecio.dePlata.n, 5_00);
  const t = persona({ pesos: 100000 }), fijo = enUsd("fx_a_2026-12", "gasto", 5); t.guardar(fijo, true);
  assert.equal(fijo.monto, 7500_00); assert.equal(fijo.usd.valor, DOLAR);
});

test("corregir un gasto y aclararle la moneda después: «cena 15» que en realidad eran 15 USDT", () => {
  // Lo anotó en pesos por error (restó $15 de los pesos). Al corregirlo a US$ 15, sale de los USDT y los pesos vuelven.
  const p = persona({ pesos: 100000 });
  const mal = mov("cena", "gasto", 15); p.guardar(mal);
  assert.equal(p.pesos(), 99985_00);
  const bien = { ...enUsd("cena", "gasto", 15), ts: mal.ts }; p.guardar(bien);
  assert.equal(p.pesos(), 100000_00, "los pesos vuelven"); assert.equal(p.plata(), 235_00, "y salen los 15 USDT");
  assert.equal(bien.previo, true); assert.equal(bien.dePlata.n, 15_00);
  // Si por ese gasto se había pasado plata a pesos (no alcanzaban), eso también vuelve antes de sacar lo nuevo.
  const q = persona({ pesos: 0, precio: 1500 });
  const g = mov("alquiler", "gasto", 150000); q.guardar(g);
  cerca(q.plata(), 150_00, "salieron 100 para cubrirlo"); assert.ok(g.cub);
  const h = { ...enUsd("alquiler", "gasto", 90), ts: g.ts }; q.guardar(h);
  cerca(q.plata(), 160_00, "vuelven los 100 y salen 90"); assert.equal(q.pesos(), 0); assert.equal("cub" in h, false); assert.equal(h.dePlata.n, 90_00);
  // Uno que ya estaba contado (la persona dijo «ya estaba pago») no empieza a salir de la plata por corregirlo.
  const r = persona({ pesos: 5000 });
  const viejo = mov("x", "gasto", 15, { previo: true }); r.guardar(viejo);
  const editado = { ...enUsd("x", "gasto", 15), ts: viejo.ts, previo: true }; r.guardar(editado);
  assert.equal(r.plata(), 250_00); assert.equal("dePlata" in editado, false); assert.equal(editado.previo, true);
  // Uno que ya estaba en dólares y no había salido de la plata (se anotó solo, o antes de cargarla) no cambia por corregirle otra cosa.
  const t = persona({ pesos: 100000 });
  const fijo = enUsd("fx_spotify_2026-12", "gasto", 5); t.guardar(fijo, true);
  assert.equal(t.plata(), 250_00); assert.equal(t.pesos(), 100000_00 - 7500_00);
  const otraCat = { ...enUsd("fx_spotify_2026-12", "gasto", 5), ts: fijo.ts, categoria: "subs" }; t.guardar(otraCat);
  assert.equal(t.plata(), 250_00, "sigue saliendo de los pesos"); assert.equal(t.pesos(), 100000_00 - 7500_00); assert.equal("dePlata" in otraCat, false);
  // Y lo mismo al revés: un ingreso en pesos corregido a dólares entra a la plata.
  const u = persona({ pesos: 1000 });
  const cobro = mov("sueldo", "ingreso", 500); u.guardar(cobro);
  const cobroUsd = { ...enUsd("sueldo", "ingreso", 500), ts: cobro.ts }; u.guardar(cobroUsd);
  assert.equal(u.plata(), 750_00); assert.equal(u.pesos(), 1000_00); assert.equal(cobroUsd.aPlata.n, 500_00);
});

test("si en la plata hay menos de lo que se gastó, sale lo que hay y queda en cero; los pesos no se tocan", () => {
  const p = persona({ pesos: 100000, tiene: 10_00 });
  const m = enUsdt("alquiler", "gasto", 100);
  p.guardar(m);
  assert.equal(p.plata(), 0); assert.equal(p.pesos(), 100000_00);
  assert.equal(m.dePlata.n, 10_00, "queda anotado lo que de verdad salió"); assert.equal(m.previo, true);
  // Achicarlo por debajo de lo que había devuelve la diferencia; borrarlo devuelve lo que salió y nada más.
  const menos = { ...enUsdt("alquiler", "gasto", 4), ts: m.ts }; p.guardar(menos);
  assert.equal(p.plata(), 6_00); assert.equal(menos.dePlata.n, 4_00);
  const mas = { ...enUsdt("alquiler", "gasto", 100), ts: m.ts }; p.guardar(mas);
  assert.equal(p.plata(), 0); assert.equal(mas.dePlata.n, 10_00);
  p.quitar("alquiler");
  assert.equal(p.plata(), 10_00);
  // Con la plata en cero no sale nada, y el gasto igual no toca los pesos: la persona dijo que lo pagó con eso.
  const q = persona({ pesos: 5000, tiene: 0, respaldo: null }), z = enUsdt("x", "gasto", 3);
  q.guardar(z);
  assert.equal(q.de("u"), 0); assert.equal(q.pesos(), 5000_00); assert.equal(z.dePlata.n, 0); assert.equal(z.previo, true);
  q.quitar("x"); assert.equal(q.de("u"), 0);
  assert.equal(salir({ items: [usdt(-5)] }, "u", 300, HOY, 1).dePlata.n, 0, "una plata que llegó en negativo no da nada");
});

test("lo que no sale de una plata aunque esté en su moneda: crédito, grupos, ejemplo y lo ya contado", () => {
  const p = persona({ pesos: 0 });
  for (const m of [enUsdt("c", "gasto", 9, { medio: "credito" }), enUsdt("gx_g1_a", "gasto", 9), enUsdt("gp_g1_a", "gasto", 9), enUsdt("ej_1", "gasto", 9), enUsdt("p", "gasto", 9, { previo: true }),
    mov("z", "gasto", 9, { usd: { monto: 0 } }), mov("n", "gasto", 9, { usd: { monto: NaN } }), mov("i", "gasto", 9, { div: { m: "EUR", n: -5 } }), mov("s", "gasto", 9, { div: { m: "EUR", n: "20" } })])
    assert.equal(plataDelMov(p.S.platas, m), null, m.id);
  assert.equal(plataDelMov(p.S.platas, null), null);
  // Algo comprado con crédito en dólares espera al pago de la tarjeta: no baja los USDT ni los pesos.
  const c = enUsdt("zapas", "gasto", 80, { medio: "credito", enTarjeta: true });
  p.guardar(c);
  assert.equal(p.plata(), 250_00); assert.equal("dePlata" in c, false);
  // Lo que ya había salido no sale otra vez si se vuelve a guardar igual.
  const m = enUsdt("cena", "gasto", 15); p.guardar(m); p.guardar({ ...m }); p.guardar({ ...m });
  assert.equal(p.plata(), 235_00);
});

test("«cena 20 euros»: con euros cargados sale de los euros; sin euros cargados es un gasto en pesos", () => {
  const p = persona({ pesos: 100000, otras: [euros(300_00)] }), antes = p.total();
  const m = enEuros("cena", "gasto", 20);
  p.guardar(m);
  assert.equal(p.de("e"), 280_00); assert.equal(p.pesos(), 100000_00); assert.equal(p.plata(), 250_00, "ni los pesos ni los USDT");
  assert.equal(m.previo, true); assert.equal(m.dePlata.id, "e"); assert.equal(m.dePlata.n, 20_00);
  assert.equal(p.total(), antes - 20 * 1650_00, "el total baja lo que valen 20 euros");
  // La hoja no sabe de euros: al corregir la categoría o los pesos, lo que salió queda como se dijo, y el dato de los euros sigue ahí.
  const editado = mov("cena", "gasto", 40000, { ts: m.ts, categoria: "comida", previo: true }); p.guardar(editado);
  assert.equal(p.de("e"), 280_00); assert.equal(editado.dePlata.n, 20_00); assert.deepEqual(editado.div, { m: "EUR", n: 20_00 }); assert.equal(editado.previo, true);
  // Si lo pasan a dólares, deja de ser de los euros (vuelven) y sale de la plata en dólares: ahora está aclarado que fue en dólares.
  const enDolares = { ...enUsd("cena", "gasto", 22), ts: m.ts, previo: true }; p.guardar(enDolares);
  assert.equal(p.de("e"), 300_00); assert.equal(enDolares.dePlata.id, "u"); assert.equal(p.plata(), 228_00); assert.equal(p.pesos(), 100000_00);
  p.quitar("cena");
  assert.equal(p.plata(), 250_00);
  // Lo que entra en euros, entra a los euros.
  const regalo = enEuros("regalo", "ingreso", 100); p.guardar(regalo);
  assert.equal(p.de("e"), 400_00); assert.equal(regalo.aPlata.id, "e"); assert.equal(regalo.previo, true); assert.equal(p.pesos(), 100000_00);
  p.quitar("regalo"); assert.equal(p.de("e"), 300_00);
  // Reales, sin reales cargados: un gasto en pesos como cualquiera, que conserva el dato.
  const r = mov("caipi", "gasto", 27000, { div: { m: "BRL", n: 100_00 } }); p.guardar(r);
  assert.equal(p.pesos(), 73000_00); assert.equal("dePlata" in r, false); assert.equal("previo" in r, false); assert.equal(p.de("e"), 300_00);
  // Sin euros cargados, los euros tampoco salen de los USDT.
  const q = persona({ pesos: 100000 }), s = enEuros("cena", "gasto", 20); q.guardar(s);
  assert.equal(q.pesos(), 100000_00 - 33000_00); assert.equal(q.plata(), 250_00);
});

test("si después la persona corrigió a mano cuánto tiene, borrar el gasto ya no le devuelve nada", () => {
  const p = persona({ pesos: 1000, respaldo: null });
  const m = enUsdt("cena", "gasto", 15); p.guardar(m);
  // Miró su app y escribió lo que tiene de verdad: ese número ya tiene adentro lo que salió.
  p.S.platas = { ...p.S.platas, items: limpiar(p.S.platas).items.map((x) => ({ ...x, monto: 200_00, desde: reloj++ })) };
  p.quitar("cena");
  assert.equal(p.de("u"), 200_00);
  assert.deepEqual(ajustarSalida({ items: [usdt(200_00, { desde: 50 })] }, { id: "u", n: 15_00, t: 10 }, 0, HOY).n, 0);
  assert.equal(ajustarSalida({ items: [] }, { id: "u", n: 15_00, t: 10 }, 5_00, HOY).n, 5_00, "y si esa plata ya no está, tampoco se rompe");
  assert.equal(ajustarSalida({ items: [usdt(1)] }, null, 0, HOY).n, 0);
});

test("corregir o borrar lo cobrado en dólares corrige la plata", () => {
  const p = persona({ tiene: 250_00 });
  p.guardar(enUsd("sueldo", "ingreso", 500));
  const corregido = { ...enUsd("sueldo", "ingreso", 450), previo: true }; // así llega de la hoja: sin lo anotado, y previo como el anterior
  p.guardar(corregido);
  assert.equal(p.plata(), 700_00); assert.equal(corregido.aPlata.n, 450_00); assert.equal(corregido.previo, true);
  // Era en pesos: sale de la plata y pasa a contar en los pesos.
  const enPesosM = { ...mov("sueldo", "ingreso", 600000), previo: true };
  p.guardar(enPesosM);
  assert.equal(p.plata(), 250_00); assert.equal("previo" in enPesosM, false); assert.equal(p.pesos(), 600000_00);
  p.guardar(enUsd("otro", "ingreso", 100)); p.quitar("otro");
  assert.equal(p.plata(), 250_00);
});

test("si ya gastó lo que había entrado, borrar ese ingreso no deja la plata abajo de cero", () => {
  const p = persona({ pesos: 0, tiene: 0, precio: 2000 });
  p.guardar(enUsd("sueldo", "ingreso", 100));
  p.guardar(mov("alquiler", "gasto", 150000));
  cerca(p.plata(), 25_00, "quedan 25");
  p.quitar("sueldo");
  assert.equal(p.plata(), 0);
  assert.deepEqual(ajustarEntrada(p.S.platas, { id: "no-existe", n: 5, t: reloj }, -5, HOY), null);
  assert.equal(entrar(p.S.platas, 500, HOY, 77).aPlata.t, 77);
});

test("lo que entra en dólares cubre primero lo que había quedado abajo en pesos", () => {
  const p = persona({ pesos: 0, tiene: 0, precio: 2000 });
  p.guardar(mov("alquiler", "gasto", 100000));
  assert.equal(p.pesos(), -100000_00);
  p.guardar(enUsd("sueldo", "ingreso", 200));
  assert.equal(p.pesos(), 0); cerca(p.plata(), 150_00, "200 que entraron menos 50 que hacían falta");
});

/* ---------- 5. las metas en dólares ---------- */
test("elegir la plata deja por preguntar lo que ya estaba guardado en metas en dólares, una sola vez", () => {
  const metas = [{ id: "a", moneda: "USD", ahorrado: 200_00 }, { id: "b", moneda: "ARS", ahorrado: 50000_00 }, { id: "ej_c", moneda: "USD", ahorrado: 999_00 }];
  const p = elegir({ items: [usdt(450_00)] }, "u", metas);
  assert.equal(p.respaldo, "u"); assert.equal(p.porPreguntar, 200_00); assert.equal(p.metasVistas, true);
  const adentro = responderMetas(p, true, HOY);
  assert.equal(respaldoDe(adentro).monto, 250_00, "estaban adentro: quedan 250 para usar");
  assert.equal("porPreguntar" in adentro, false);
  assert.equal(respaldoDe(responderMetas(p, false, HOY)).monto, 450_00, "estaban aparte: no cambia nada");
  // Apagar y volver a prender no pregunta de nuevo (si no, se restaría dos veces).
  const otraVez = elegir(elegir(adentro, "", metas), "u", metas);
  assert.equal("porPreguntar" in otraVez, false); assert.equal(respaldoDe(otraVez).monto, 250_00);
  assert.equal(respaldoDe(responderMetas({ items: [usdt(100_00)], respaldo: "u", porPreguntar: 300_00 }, true, HOY)).monto, 0, "nunca abajo de cero");
  assert.equal("porPreguntar" in elegir({ items: [usdt(1)] }, "", metas), false, "si dijo que no, no hay nada que preguntar");
});

test("guardar en una meta en dólares saca de la plata, y sacar de la meta lo devuelve", () => {
  const platas = { items: [usdt(250_00)], respaldo: "u" }, meta = { id: "m", moneda: "USD", ahorrado: 0 };
  assert.equal(respaldoDe(porMeta(platas, meta, -100_00, HOY)).monto, 150_00);
  assert.equal(respaldoDe(porMeta(platas, meta, 40_00, HOY)).monto, 290_00);
  assert.equal(respaldoDe(porMeta(platas, meta, -900_00, HOY)).monto, 0);
  assert.equal(porMeta(platas, { ...meta, moneda: "ARS" }, -100_00, HOY), null, "las metas en pesos van con los pesos");
  assert.equal(porMeta(platas, { ...meta, id: "ej_m" }, -100_00, HOY), null);
  assert.equal(porMeta({ items: [usdt(250_00)] }, meta, -100_00, HOY), null, "sin plata elegida, como siempre");
  assert.equal(porMeta(platas, meta, 0, HOY), null);
});

test("corregir a mano lo guardado en una meta en dólares pregunta solo por la diferencia", () => {
  const platas = { items: [usdt(250_00)], respaldo: "u", metasVistas: true };
  assert.equal(metaCorregida(platas, 80_00).porPreguntar, 80_00);
  assert.equal(metaCorregida({ ...platas, porPreguntar: 80_00 }, -30_00).porPreguntar, 50_00);
  assert.equal("porPreguntar" in metaCorregida({ ...platas, porPreguntar: 80_00 }, -500_00), false);
  assert.equal(metaCorregida(platas, -30_00), null, "bajó y no había nada por preguntar: no cambia nada");
  assert.equal(metaCorregida(platas, 0), null);
  assert.equal(metaCorregida({ items: [usdt(1)] }, 80_00), null);
});

/* ---------- 6. el número de Inicio ---------- */
test("«Te queda» es todo junto cuando hay otra plata a la vista, y los pesos solos cuando no", () => {
  const platas = { items: [usdt(250_00)], respaldo: "u" };
  assert.equal(quedaCon(platas, 100000_00, DOLAR, precios(1738.03)), 100000_00 + 434508_00, "en pesos enteros, como se ve");
  assert.equal(quedaCon(platas, null, DOLAR, precios(1738)), null, "sin número de pesos todavía no hay «Te queda»");
  assert.equal(quedaCon(undefined, 5000_50, DOLAR, {}), 5000_50, "sin otras platas, los pesos tal cual");
  assert.equal(quedaCon({ ...platas, ocultas: ["u"] }, 5000_50, DOLAR, {}), 5000_50, "con la otra apagada, también");
  assert.equal(quedaCon({ ...platas, ocultas: ["total"] }, 5000_50, DOLAR, {}), 5000_50, "si apagó «todo junto», manda lo de los pesos");
  assert.deepEqual(vistas(platas, { conPesos: true }), ["total", "pesos", "u"]);
});

test("el punto de partida: quien nunca cargó sus pesos arranca del número que ya veía, o de cero", () => {
  assert.equal(partida([], [], HOY, T0).saldo.monto, 0);
  const movs = [mov("sueldo", "ingreso", 300000, { ts: T0 - 5000 }), mov("super", "gasto", 50000, { ts: T0 - 4000 })];
  const r = partida(movs, [], HOY, T0);
  assert.equal(r.saldo.monto, 250000_00);
  assert.equal(podesUsar(r.saldo, movs.map((m) => (r.previos.includes(m) ? { ...m, previo: true } : m)), []), 250000_00, "y nada se cuenta dos veces");
  assert.equal(efectoEnPesos(r.saldo, null), 0);
});

/* ---------- 7. miles de usos al azar contra una billetera hecha aparte ---------- */
// La billetera de verdad: pesos y USDT. Se gasta primero de los pesos; lo que falta se vende de los USDT al precio de ese momento.
function billetera(pesos, tiene, precio) {
  const b = { pesos, usdt: tiene, precio };
  const vender = () => { if (b.pesos < 0 && b.usdt > 0) { const n = Math.min(b.usdt, -b.pesos / b.precio); b.pesos = n === b.usdt ? b.pesos + Math.min(-b.pesos, Math.round(b.usdt * b.precio)) : 0; b.usdt -= n; } };
  return { b, gasto(c) { b.pesos -= c; vender(); }, ingreso(c) { b.pesos += c; vender(); }, cobro(c) { b.usdt += c; vender(); }, precio(p) { b.precio = p; vender(); } };
}
function azar(semilla) { let s = semilla >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }

test("mil personas al azar: la app dice lo mismo que la billetera, y el total nunca cambia por pasar plata de un lado al otro", () => {
  let pasos = 0, pasadas = 0;
  for (let semilla = 1; semilla <= 1000; semilla++) {
    const r = azar(semilla), entre = (a, b) => a + Math.floor(r() * (b - a + 1));
    const pesos0 = r() < 0.4 ? 0 : entre(0, 300000), tiene0 = entre(0, 400) * 100, precio0 = entre(900, 2500) + entre(0, 99) / 100;
    const p = persona({ pesos: pesos0, tiene: tiene0, precio: precio0 }), w = billetera(pesos0 * 100, tiene0, precio0);
    let n = 0, ultimo = null;
    for (let i = 0; i < 40; i++) {
      const que = r(), antes = p.total(), precio = w.b.precio;
      let cambia = 0;
      if (que < 0.5) { const c = entre(100, 60000) * 100, m = mov("g" + n++, "gasto", c / 100); ultimo = { m, saldo: p.S.saldo, platas: p.S.platas, w: { ...w.b } }; if (p.guardar(m).salio) pasadas++; w.gasto(c); cambia = -c; }
      else if (que < 0.62) { const c = entre(1000, 200000) * 100; p.guardar(mov("i" + n++, "ingreso", c / 100)); w.ingreso(c); cambia = c; ultimo = null; }
      else if (que < 0.72) { const c = entre(10, 800) * 100; p.guardar(enUsd("c" + n++, "ingreso", c / 100)); w.cobro(c); cambia = null; ultimo = null; }
      else if (que < 0.82) { const nuevo = entre(900, 2500) + entre(0, 99) / 100; p.precio(nuevo); p.alDia(); w.precio(nuevo); cambia = null; ultimo = null; }
      else if (que < 0.92 && ultimo) {
        // «Deshacer» lo último: todo vuelve a estar como antes de anotarlo.
        p.quitar(ultimo.m.id); p.S.saldo = ultimo.saldo; p.S.platas = ultimo.platas; Object.assign(w.b, ultimo.w); cambia = null; ultimo = null;
      } else if (p.S.movs.some((m) => m.tipo === "gasto")) {
        // Borrar un gasto cualquiera, quizá de cuando el precio era otro: a la plata vuelve justo lo que había salido por él (lo anotado
        // en el gasto, no lo que valen hoy esos pesos), y de los pesos sale lo que se había pasado. Si los pesos venían abajo, lo que
        // vuelve cubre eso primero: es la misma cuenta de la billetera.
        const gastos = p.S.movs.filter((m) => m.tipo === "gasto"), m = gastos[entre(0, gastos.length - 1)];
        Object.assign(w.b, { pesos: p.pesos() + m.monto - (m.cub?.p || 0), usdt: p.plata() + (m.cub?.n || 0) }); w.precio(w.b.precio);
        p.quitar(m.id); cambia = null; ultimo = null;
      } else continue;
      pasos++;
      // 1. La app y la billetera dicen lo mismo.
      assert.equal(p.pesos(), Math.round(w.b.pesos), "semilla " + semilla + ", paso " + i + ": pesos");
      cerca(p.plata(), w.b.usdt, "semilla " + semilla + ", paso " + i + ": plata");
      // 2. Con una plata elegida, los pesos nunca quedan abajo mientras en ella haya algo.
      assert.ok(p.pesos() >= 0 || p.plata() === 0, "semilla " + semilla + ", paso " + i + ": quedó abajo con plata para cubrir");
      assert.ok(p.plata() >= 0, "semilla " + semilla + ": la plata no puede quedar abajo de cero");
      // 3. Un gasto o un ingreso en pesos mueven el total justo en su monto (un centavo de más o de menos, por el redondeo del precio).
      if (cambia !== null && precio === w.b.precio) assert.ok(Math.abs(p.total() - antes - cambia) <= 1, "semilla " + semilla + ", paso " + i + ": el total cambió " + (p.total() - antes) + " y debía cambiar " + cambia);
      // 4. A ningún gasto se le anota más de lo que vale, y lo anotado es de esta plata.
      for (const m of p.S.movs) if (m.cub) assert.ok(m.cub.p > 0 && m.cub.p <= m.monto && m.cub.n > 0 && m.cub.id === "u", "semilla " + semilla + ": sello raro en " + m.id);
    }
  }
  assert.ok(pasos > 30000 && pasadas > 5000, "se probó poco: " + pasos + " pasos, " + pasadas + " veces salió de la plata");
});

test("los pesos enteros que se ven no cambian de más: gastar $20.000 baja el «Te queda» justo $20.000", () => {
  let distintos = 0;
  for (let semilla = 1; semilla <= 3000; semilla++) {
    const r = azar(semilla * 7919), precio = 900 + Math.floor(r() * 160000) / 100, tiene = Math.floor(r() * 90000) + 5000;
    const p = persona({ pesos: 0, tiene, precio }), ver = () => quedaCon(p.S.platas, p.pesos(), DOLAR, p.S.precios), antes = ver();
    const gasto = (1 + Math.floor(r() * 30)) * 1000;
    if (gasto * 100 > antes) continue;
    p.guardar(mov("g", "gasto", gasto));
    if (antes - ver() !== gasto * 100) distintos++;
  }
  assert.ok(distintos <= 2, "en " + distintos + " de 3000 el número de Inicio bajó un peso de más o de menos");
});

/* ---------- 8. mil personas que a veces aclaran la moneda, contra un monedero hecho aparte ---------- */
// El monedero de verdad: pesos, USDT y euros. Lo que se paga diciendo la moneda sale de esa moneda (hasta donde haya) y no toca lo demás;
// lo que se paga sin aclarar sale de los pesos y, si la persona gasta de sus USDT, lo que falta se vende de ahí al precio del momento.
function monedero(pesos, usdt, eur, precio, vende) {
  const b = { pesos, usdt, eur, precio };
  const vender = () => { if (vende && b.pesos < 0 && b.usdt > 0) { const n = Math.min(b.usdt, -b.pesos / b.precio); b.pesos = n === b.usdt ? b.pesos + Math.min(-b.pesos, Math.round(b.usdt * b.precio)) : 0; b.usdt -= n; } };
  return { b, vender };
}

test("mil personas que a veces aclaran la moneda: cada cosa sale de donde se dijo, y borrar o corregir lo deja como estaba", () => {
  let pasos = 0, directos = 0, cortos = 0;
  for (let semilla = 1; semilla <= 1000; semilla++) {
    const r = azar(semilla * 31 + 7), entre = (a, b) => a + Math.floor(r() * (b - a + 1));
    const vende = r() < 0.6, pesos0 = r() < 0.3 ? 0 : entre(0, 300000), usdt0 = entre(0, 300) * 100, eur0 = entre(0, 200) * 100, precio0 = entre(900, 2500) + entre(0, 99) / 100;
    const p = persona({ pesos: pesos0, tiene: usdt0, precio: precio0, respaldo: vende ? "u" : r() < 0.5 ? "" : null, otras: [euros(eur0)] }), w = monedero(pesos0 * 100, usdt0, eur0, precio0, vende);
    const hechos = new Map(); // id → { en: "usdt"|"eur", lado: "gasto"|"ingreso", n (lo que se movió de verdad en esa moneda) }
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const que = r(), id = "m" + n++, donde = "semilla " + semilla + ", paso " + i;
      if (que < 0.2) { const c = entre(100, 60000) * 100; p.guardar(mov(id, "gasto", c / 100)); w.b.pesos -= c; }
      else if (que < 0.27) { const c = entre(1000, 200000) * 100; p.guardar(mov(id, "ingreso", c / 100)); w.b.pesos += c; }
      else if (que < 0.47) {
        // Un gasto en USDT, o en dólares sin más: sale de los USDT si de ahí gasta (o si dijo «usdt»); si no, «en dólares» es un gasto en pesos.
        const c = entre(1, 120) * 100, dijoUsdt = r() < 0.6, m = (dijoUsdt ? enUsdt : enUsd)(id, "gasto", c / 100);
        p.guardar(m);
        if (dijoUsdt || vende) { const sale = Math.min(w.b.usdt, c); w.b.usdt -= sale; hechos.set(id, { en: "usdt", lado: "gasto", n: sale }); directos++; if (sale < c) cortos++; assert.equal(m.previo, true, donde); }
        else { w.b.pesos -= m.monto; assert.equal("dePlata" in m, false, donde); }
      } else if (que < 0.6) {
        const c = entre(1, 90) * 100, m = enEuros(id, "gasto", c / 100), sale = Math.min(w.b.eur, c);
        p.guardar(m); w.b.eur -= sale; hechos.set(id, { en: "eur", lado: "gasto", n: sale }); directos++; if (sale < c) cortos++;
        assert.equal(m.dePlata.n, sale, donde + ": lo anotado en el gasto");
      } else if (que < 0.68) {
        // Lo que entra en una moneda entra a esa moneda.
        const eur = r() < 0.4, c = entre(5, 600) * 100, m = eur ? enEuros(id, "ingreso", c / 100) : enUsdt(id, "ingreso", c / 100);
        p.guardar(m); w.b[eur ? "eur" : "usdt"] += c; hechos.set(id, { en: eur ? "eur" : "usdt", lado: "ingreso", n: c });
      } else if (que < 0.74) { const nuevo = entre(900, 2500) + entre(0, 99) / 100; p.precio(nuevo); w.b.precio = nuevo; p.alDia(); }
      else if (que < 0.87 && hechos.size) {
        // Borrar uno cualquiera de los que entraron o salieron de una moneda: vuelve (o se va) justo lo que se había movido.
        const ids = [...hechos.keys()], cual = ids[entre(0, ids.length - 1)], h = hechos.get(cual);
        p.quitar(cual); hechos.delete(cual);
        w.b[h.en] = h.lado === "gasto" ? w.b[h.en] + h.n : Math.max(0, w.b[h.en] - h.n);
      } else if (hechos.size) {
        // Corregir cuánto fue uno en USDT (los de euros no se pueden corregir desde la hoja).
        const ids = [...hechos.keys()].filter((k) => hechos.get(k).en === "usdt"), cual = ids[entre(0, Math.max(0, ids.length - 1))], h = hechos.get(cual);
        if (!h) continue;
        const viejo = p.S.movs.find((m) => m.id === cual), c = entre(1, 150) * 100, m = { ...(viejo.usd.en ? enUsdt : enUsd)(cual, h.lado, c / 100), ts: viejo.ts, previo: true };
        p.guardar(m);
        // Si el monto quedó igual no se toca nada (aunque antes no hubiera alcanzado); si cambió, se hace la cuenta con lo que hay.
        if (c === viejo.usd.monto) cerca((m.dePlata || m.aPlata).n, h.n, donde + ": al corregir sin cambiar el monto");
        else if (h.lado === "gasto") { const hay = w.b.usdt + h.n, sale = Math.min(hay, c); w.b.usdt = hay - sale; h.n = sale; cerca(m.dePlata.n, sale, donde + ": lo anotado al corregir"); }
        else { w.b.usdt = Math.max(0, w.b.usdt + c - h.n); h.n = c; }
      } else continue;
      w.vender();
      pasos++;
      assert.equal(p.pesos(), Math.round(w.b.pesos), donde + ": pesos");
      cerca(p.de("u"), w.b.usdt, donde + ": USDT");
      cerca(p.de("e"), w.b.eur, donde + ": euros");
      assert.ok(p.de("u") >= 0 && p.de("e") >= 0, donde + ": una plata quedó abajo de cero");
      // Lo que salió de una plata no toca los pesos, y nunca se anota más de lo que se gastó.
      for (const m of p.S.movs) if (m.dePlata) assert.ok(m.previo === true && !m.cub && m.dePlata.n >= 0 && m.dePlata.n <= (m.usd ? m.usd.monto : m.div.n), donde + ": sello raro en " + m.id);
    }
  }
  assert.ok(pasos > 30000 && directos > 8000 && cortos > 500, "se probó poco: " + pasos + " pasos, " + directos + " gastos en su moneda, " + cortos + " sin alcanzar");
});
