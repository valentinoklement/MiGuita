// La plata de respaldo: quien tiene su plata en dólares o USDT gasta primero sus pesos y, cuando no alcanzan, lo que falta sale solo de ahí.
// Acá se comprueba la cuenta (src/logic/respaldo.js) contra una billetera hecha aparte, a mano, con miles de usos al azar, y cada caso
// por separado: que el total nunca cambie por pasar plata de un lado al otro, que lo que se borra vuelva, y que nada se cuente dos veces.
import { test } from "node:test";
import assert from "node:assert/strict";
import { limpiar, enPesos, totalDe, quedaCon, vistas } from "../src/logic/platas.js";
import { podesUsar, tuPlata } from "../src/logic/saldo.js";
import { candidatas, respaldoDe, faltaElegir, precioDe, elegir, responderMetas, metaCorregida, porMeta, cubrir, conSello, devolver, entraAPlata, entrar, ajustarEntrada, acomodar, efectoEnPesos, partida } from "../src/logic/respaldo.js";

const HOY = "2026-12-22";
const T0 = Date.parse(HOY + "T08:00:00");
const usdt = (monto, extra = {}) => ({ id: "u", tipo: "usdt", nombre: "USDT", moneda: "USD", monto, color: 1, fecha: HOY, donde: "", ...extra });
const precios = (porUsdt) => ({ "c|usdt|": { v: porUsdt * 100, m: "ARS", t: T0 } });
const DOLAR = 1500_00;
let reloj = T0 + 1000;
const mov = (id, tipo, pesos, extra = {}) => ({ id, tipo, monto: Math.round(pesos * 100), detalle: id, categoria: "otros", medio: "", fecha: HOY, ts: reloj++, mod: reloj, ...extra });
const enUsd = (id, tipo, dolares, extra = {}) => mov(id, tipo, dolares * 1500, { usd: { monto: Math.round(dolares * 100), valor: DOLAR, fecha: HOY, tipo: "cripto" }, ...extra });
const cerca = (a, b, que) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${que}: ${a} no es ${b}`);

// Una persona: lo mismo que hace app.js al guardar o borrar un movimiento (guardarMov, quitarMov) y antes de dibujar (respaldoAlDia).
// respaldo: null si todavía no eligió ninguna plata.
function persona({ pesos = 0, tiene = 250_00, precio = 1700, respaldo = "u", metas = [] } = {}) {
  const S = { saldo: { monto: Math.round(pesos * 100), ts: T0, fecha: HOY }, platas: { items: [usdt(tiene)], ...(respaldo !== null && { respaldo }) }, movs: [], metas, dolar: DOLAR, precios: precios(precio), hoy: HOY };
  const poner = (r) => { S.saldo = r.saldo; S.platas = r.platas; return r; };
  return {
    S,
    guardar(m) { const antes = S.movs.find((x) => x.id === m.id) || null, r = poner(acomodar(S, antes, m, reloj++)); S.movs = S.movs.filter((x) => x.id !== m.id).concat([m]); return r; },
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

test("un gasto en dólares se paga en pesos: sale de los pesos y, si no alcanzan, de la plata", () => {
  const p = persona({ pesos: 0, precio: 1500 });
  const m = enUsd("netflix", "gasto", 16);
  p.guardar(m);
  assert.equal("aPlata" in m, false);
  assert.equal(p.pesos(), 0); cerca(p.plata(), 234_00, "salieron 16");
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
