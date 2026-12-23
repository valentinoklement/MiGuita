// Mis dispositivos conectados: cómo se juntan los cambios del celu y la compu.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as Vn from "../src/logic/vinculo.js";
import { VERSION } from "../src/logic/migraciones.js";

function servidorFalso() {
  const cajas = new Map();
  const ir = async (url, op) => {
    const id = url.split("/g/")[1], token = op.headers.Authorization.slice(7), c = cajas.get(id);
    const resp = (estado, cuerpo) => ({ status: estado, json: async () => cuerpo });
    if (c && c.token !== token) return resp(403, {});
    if (op.method === "GET") return c ? resp(200, { v: c.v, datos: c.datos }) : resp(404, {});
    const b = JSON.parse(op.body), actual = c ? c.v : 0;
    if (b.v !== actual) return resp(409, { v: actual, datos: c?.datos ?? null });
    cajas.set(id, { token, v: actual + 1, datos: b.datos });
    return resp(200, { v: actual + 1 });
  };
  return { ir, cajas };
}

const mov = (id, monto, mod = 1) => ({ id, tipo: "gasto", monto, detalle: "x", categoria: "otros", medio: "", fecha: "2026-11-01", ts: 1, mod });
const estado = (movs, extra = {}) => ({ schemaVersion: VERSION, movs, dias: [], presupuestos: [], metas: [], deudas: [], fijos: [], grupos: [], cotizaciones: [], tarjetas: [], compras: [],
  config: { nombre: "Ana", categorias: { gasto: [], ingreso: [] }, medios: [], tema: "dark", ...extra } });
// Un "dispositivo": sus datos y lo que recuerda de la última vez.
const aparato = (movs) => ({ d: estado(movs), base: {} });
async function sincro(a, cl, ir) {
  const r = await Vn.sincronizarDatos(cl, a.d, a.base, ir);
  a.d = { ...Vn.armar(r.M), config: { ...a.d.config, ...Vn.armar(r.M).config } };
  a.base = r.base;
  return r;
}

test("el código de dispositivos: 16 letras y otra llave que la de los grupos", async () => {
  const c = Vn.nuevoCodigoVinculo();
  assert.match(c, /^([0-9A-Z]{4}-){3}[0-9A-Z]{4}$/);
  assert.equal(Vn.leerCodigoVinculo(c.toLowerCase().replace(/-/g, " ")), c);
  assert.equal(Vn.leerCodigoVinculo("https://x/MiGuita/#v=" + c), c);
  assert.equal(Vn.leerCodigoVinculo("ABCD-EFGH-JKMN"), null, "uno de grupo (12) no sirve");
  const { derivar } = await import("../src/logic/sincro.js");
  assert.notEqual((await Vn.derivarVinculo(c)).id, (await derivar(c)).id);
});

test("juntar de a tres: cada cambio de un solo lado gana, también borrar", () => {
  const B = Vn.huellas(new Map([["movs|a", mov("a", 1)], ["movs|b", mov("b", 2)], ["movs|c", mov("c", 3)]]));
  const L = new Map([["movs|a", mov("a", 10, 5)], ["movs|b", mov("b", 2)], ["movs|c", mov("c", 3)], ["movs|nuevoL", mov("nuevoL", 7)]]);
  const R = new Map([["movs|a", mov("a", 1)], ["movs|c", mov("c", 30, 6)], ["movs|nuevoR", mov("nuevoR", 8)]]); // R borró b
  const M = Vn.juntar(L, R, B);
  assert.deepEqual([...M.keys()].sort(), ["movs|a", "movs|c", "movs|nuevoL", "movs|nuevoR"]);
  assert.equal(M.get("movs|a").monto, 10);
  assert.equal(M.get("movs|c").monto, 30);
  // Los dos cambiaron lo mismo: gana el más nuevo.
  const M2 = Vn.juntar(new Map([["movs|a", mov("a", 5, 9)]]), new Map([["movs|a", mov("a", 6, 8)]]), B);
  assert.equal(M2.get("movs|a").monto, 5);
  // Uno lo borró y el otro lo cambió: queda el cambio.
  assert.equal(Vn.juntar(new Map(), new Map([["movs|a", mov("a", 99, 9)]]), B).get("movs|a").monto, 99);
});

test("celu y compu: se conectan, cada uno anota y los dos terminan iguales", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
  const celu = aparato([mov("c1", 100), mov("ej_1", 5)]), compu = aparato([mov("p1", 200)]);
  compu.d.config.tema = "light";
  await sincro(celu, cl, srv.ir);
  await sincro(compu, cl, srv.ir); // la compu se suma con lo que ya tenía
  assert.deepEqual(compu.d.movs.map((x) => x.id).sort(), ["c1", "p1"], "lo de ejemplo no viaja");
  await sincro(celu, cl, srv.ir);
  assert.deepEqual(celu.d.movs.map((x) => x.id).sort(), ["c1", "p1"]);
  assert.equal(compu.d.config.tema, "light", "el tema es de cada aparato");
  // El celu borra uno y la compu cambia el nombre.
  celu.d.movs = celu.d.movs.filter((x) => x.id !== "p1");
  compu.d.config.nombre = "Ana María";
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir); await sincro(celu, cl, srv.ir);
  for (const a of [celu, compu]) {
    assert.deepEqual(a.d.movs.map((x) => x.id), ["c1"]);
    assert.equal(a.d.config.nombre, "Ana María");
  }
  const v = [...srv.cajas.values()][0].v;
  await sincro(celu, cl, srv.ir);
  assert.equal([...srv.cajas.values()][0].v, v, "si no hay nada nuevo no vuelve a guardar");
});

test("si otro guarda justo en el medio, no se pierde nada", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
  const a = aparato([mov("a1", 1)]), b = aparato([]);
  await sincro(a, cl, srv.ir); await sincro(b, cl, srv.ir);
  let metido = false;
  const entrometido = async (url, op) => {
    if (op.method === "PUT" && !metido) { metido = true; b.d.movs.push(mov("b1", 2)); await sincro(b, cl, srv.ir); }
    return srv.ir(url, op);
  };
  a.d.movs.push(mov("a2", 3));
  await sincro(a, cl, entrometido);
  assert.deepEqual(a.d.movs.map((x) => x.id).sort(), ["a1", "a2", "b1"]);
});

test("los grupos viajan sin lo que cambia solo y se juntan registro por registro", () => {
  const g = (gastos, v) => ({ id: "g", nombre: "G", moneda: "ARS", ts: 1, yo: "m1", miembros: [{ id: "m1", nombre: "A", ts: 1 }], gastos, pagos: [], sync: { codigo: "K7QM-3XPA-9TRB", v } });
  const gasto = (id) => ({ id, t: id, m: 10, p: "m1", a: ["m1"], sp: "eq", w: {}, f: "", ts: 2 });
  const L = Vn.aplanar(estado([], {})), R = new Map();
  assert.equal(L.size, 3);
  const l = Vn.aplanar({ ...estado([]), grupos: [g([gasto("x")], 4)] }), r = Vn.aplanar({ ...estado([]), grupos: [g([gasto("y")], 9)] });
  assert.deepEqual(l.get("grupos|g").sync, { codigo: "K7QM-3XPA-9TRB" });
  const M = Vn.juntar(l, r, {});
  assert.deepEqual(M.get("grupos|g").gastos.map((x) => x.id), ["x", "y"]);
  assert.ok(R);
});

/* ---------- lo que se vio en la revisión (2026-11-11) ---------- */
const meta = (id, ahorrado, mod) => ({ id, nombre: "Viaje", moneda: "ARS", objetivo: 900, ahorrado, ts: 1, mod });
const juntos = (L, R, base) => Vn.juntar(new Map(Object.entries(L)), new Map(Object.entries(R)), Vn.huellas(new Map(Object.entries(base))));

test("cambiar la prioridad de una meta sin internet no pisa la plata que el otro dispositivo le sumó", () => {
  // Los dos arrancan igual. La compu le suma plata a la meta; el celu, sin internet, toca la flechita de prioridad.
  const base = { "metas|m1": meta("m1", 100, 1), "metas|m2": meta("m2", 0, 1), "config|metasOrden": { ids: ["m1", "m2"], mod: 1 } };
  const compu = { ...base, "metas|m1": meta("m1", 500, 50) };
  const celu = { ...base, "config|metasOrden": { ids: ["m2", "m1"], mod: 90 } };
  const M = juntos(celu, compu, base);
  assert.equal(M.get("metas|m1").ahorrado, 500, "la plata que se sumó sigue ahí");
  assert.deepEqual(M.get("config|metasOrden").ids, ["m2", "m1"], "y la prioridad nueva también");
  // La prioridad es una lista aparte: mover una meta no la reescribe.
  assert.ok(Vn.CONFIG_COMPARTIDA.includes("metasOrden"));
});

test("si los dos cambiaron la misma meta, gana el cambio más nuevo y no el último que se conecta", () => {
  const base = { "metas|m1": meta("m1", 100, 1) };
  const viejo = { "metas|m1": meta("m1", 150, 20) }, nuevo = { "metas|m1": meta("m1", 300, 80) };
  assert.equal(juntos(viejo, nuevo, base).get("metas|m1").ahorrado, 300);
  assert.equal(juntos(nuevo, viejo, base).get("metas|m1").ahorrado, 300, "da lo mismo quién sincroniza primero");
  // Lo mismo para todo lo que lleva la hora del cambio: deudas, fijos, topes, tarjetas, compras y la plata cargada.
  const s = (monto, mod) => ({ monto, ts: 5, fecha: "2026-11-01", mod });
  assert.equal(juntos({ "config|saldo": s(10, 99) }, { "config|saldo": s(20, 7) }, { "config|saldo": s(1, 1) }).get("config|saldo").monto, 10);
});

test("«Borrar todo» y volver a conectar ese dispositivo no les vacía nada a los demás", () => {
  const platas = { items: [{ id: "p_1", tipo: "usd", nombre: "Dólares", moneda: "USD", monto: 50000, color: 0 }], orden: ["total", "pesos", "p_1"], ocultas: [], mod: 10 };
  const servidor = { "movs|a": mov("a", 1), "config|platas": platas, "config|saldo": { monto: 9, ts: 5, fecha: "2026-11-01", mod: 5 }, "config|aprendidas": { nafta: "auto" } };
  // El dispositivo borró todo (sus platas, su plata cargada y lo aprendido se quitan, no se guardan vacíos) y se vuelve a conectar de cero.
  const M = juntos({}, servidor, {});
  assert.deepEqual(M.get("config|platas"), platas, "las platas de los otros dispositivos siguen ahí");
  assert.equal(M.get("config|saldo").monto, 9);
  assert.deepEqual(M.get("config|aprendidas"), { nafta: "auto" });
  assert.equal(M.get("movs|a").monto, 1);
  // Y aunque quedara una lista vacía con la hora de ahora, tampoco les gana: las platas se juntan una por una.
  const vacia = { items: [], orden: ["total", "pesos"], ocultas: [], mod: 999 };
  assert.deepEqual(juntos({ "config|platas": vacia }, servidor, {}).get("config|platas").items, platas.items);
});

test("lo que la persona enseñó en cada dispositivo se suma, y lo olvidado no vuelve", () => {
  const base = { "config|aprendidas": { nafta: "auto" } };
  const celu = { "config|aprendidas": { nafta: "auto", juan: "extra", pago: "" } };       // en el celu enseñó «juan» y olvidó «pago»
  const compu = { "config|aprendidas": { nafta: "auto", pago: "deudas", ana: "regalos" } }; // en la compu había enseñado «pago» y «ana»
  assert.deepEqual(juntos(celu, compu, base).get("config|aprendidas"), { nafta: "auto", pago: "", ana: "regalos", juan: "extra" });
});

test("conectar un dispositivo nuevo no pisa las categorías, los íconos, los medios ni el dólar del que ya se usaba", async () => {
  const { migrar } = await import("../src/logic/migraciones.js");
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
  const usado = migrar({}), g = usado.config.categorias.gasto;
  // Lo de antes de esta versión no tiene hora (mod); lo nuevo, sí.
  g.find((c) => c.id === "salud").nombre = "Médico";
  g.find((c) => c.id === "super").icono = "cafe";
  g.splice(g.length - 1, 0, { id: "c_bebe", nombre: "Bebé", claves: ["pañales"], oculta: false, dibujo: { c: 2, t: [[1, 1, 30, 30]] }, mod: 5 });
  usado.config.medios.find((m) => m.id === "mp").nombre = "Ualá";
  usado.config.dolar = { ...usado.config.dolar, tipo: "oficial" };
  const A = { d: usado, base: {} }, B = { d: migrar({}), base: {} };
  await sincro(A, cl, srv.ir);
  await sincro(B, cl, srv.ir); // el nuevo se conecta con todo de fábrica
  await sincro(A, cl, srv.ir);
  for (const [quien, x] of [["el nuevo", B], ["el de siempre", A]]) {
    const gx = x.d.config.categorias.gasto;
    assert.equal(gx.find((c) => c.id === "salud").nombre, "Médico", quien);
    assert.equal(gx.find((c) => c.id === "super").icono, "cafe", quien);
    assert.deepEqual(gx.find((c) => c.id === "c_bebe")?.dibujo, { c: 2, t: [[1, 1, 30, 30]] }, quien);
    assert.equal(gx.at(-1).id, "otros", quien + ": Otros sigue última");
    assert.equal(gx.length, g.length, quien + ": sin repetidas");
    assert.equal(x.d.config.medios.find((m) => m.id === "mp").nombre, "Ualá", quien);
    assert.equal(x.d.config.dolar.tipo, "oficial", quien);
  }
});

test("si los dos dispositivos cambiaron categorías, se juntan una por una: no se pierde ninguna y en la misma gana la más nueva", async () => {
  const { categoriasIniciales } = await import("../src/logic/categorias.js");
  const base = categoriasIniciales(), B = Vn.huellas(new Map([["config|categorias", base], ["config|medios", [{ id: "efectivo", nombre: "Efectivo" }]]]));
  const l = structuredClone(base), r = structuredClone(base), de = (x, id) => x.gasto.find((c) => c.id === id);
  Object.assign(de(l, "super"), { icono: "mate", mod: 10 });                 // en el celu: ícono del súper
  Object.assign(de(r, "salud"), { nombre: "Médico", mod: 20 });              // en la compu: otro nombre a Salud
  Object.assign(de(l, "ropa"), { nombre: "Ropa del celu", mod: 30 });
  Object.assign(de(r, "ropa"), { nombre: "Ropa de la compu", mod: 40 });     // la misma en los dos: gana la más nueva
  l.gasto.splice(-1, 0, { id: "c_l", nombre: "Del celu", claves: [], mod: 1 });
  r.gasto.splice(-1, 0, { id: "c_r", nombre: "De la compu", claves: [], mod: 1 });
  const M = Vn.juntar(new Map([["config|categorias", l], ["config|medios", [{ id: "efectivo", nombre: "Plata", mod: 3 }]]]),
    new Map([["config|categorias", r], ["config|medios", [{ id: "efectivo", nombre: "Efectivo" }, { id: "c_m", nombre: "Cripto 2", mod: 2 }]]]), B);
  const c = M.get("config|categorias");
  assert.equal(de(c, "super").icono, "mate");
  assert.equal(de(c, "salud").nombre, "Médico");
  assert.equal(de(c, "ropa").nombre, "Ropa de la compu");
  assert.ok(de(c, "c_l") && de(c, "c_r"), "las nuevas de los dos lados");
  assert.equal(c.gasto.at(-1).id, "otros");
  assert.deepEqual(M.get("config|medios").map((m) => m.nombre), ["Plata", "Cripto 2"]);
  // Basura en la lista no rompe nada.
  const raro = Vn.juntar(new Map([["config|categorias", { gasto: [null, 5, { id: 3 }], ingreso: "x" }]]), new Map([["config|categorias", r]]), B).get("config|categorias");
  assert.ok(Array.isArray(raro.gasto) && Array.isArray(raro.ingreso) && raro.gasto.every((x) => typeof x.id === "string"));
});

test("al juntar no aparecen repetidas las de fábrica que la persona ya tenía con su nombre, ni se pisa lo que cambió el que se conecta", async () => {
  const { migrar } = await import("../src/logic/migraciones.js");
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
  // A: se armó su «Mascotas» antes de que existiera la de fábrica, así que la migración no le sumó la otra.
  const a = migrar({}), ga = a.config.categorias.gasto;
  ga.splice(ga.findIndex((c) => c.id === "mascotas"), 1);
  ga.splice(ga.length - 1, 0, { id: "c_perro", nombre: "Mascotas", claves: ["veterinaria"], oculta: false });
  // B: se usó por separado y se le cambiaron cosas antes de esta versión (sin hora).
  const b = migrar({}), gb = b.config.categorias.gasto;
  gb.find((c) => c.id === "salud").nombre = "Médico";
  gb.find((c) => c.id === "super").claves.push("don pepe");
  gb.find((c) => c.id === "gym").oculta = true;
  b.config.medios.find((m) => m.id === "mp").nombre = "Ualá";
  b.config.dolar = { ...b.config.dolar, tipo: "oficial" };
  const A = { d: a, base: {} }, B = { d: b, base: {} };
  await sincro(A, cl, srv.ir);
  await sincro(B, cl, srv.ir);
  await sincro(A, cl, srv.ir);
  for (const [quien, x] of [["B", B], ["A", A]]) {
    const g = x.d.config.categorias.gasto, de = (id) => g.find((c) => c.id === id);
    assert.equal(g.filter((c) => /mascotas/i.test(c.nombre) && !c.oculta).length, 1, quien + ": una sola Mascotas a la vista");
    assert.equal(de("mascotas")?.oculta, true, quien + ": la de fábrica queda, oculta (lo anotado en ella conserva su nombre)");
    assert.equal(de("salud").nombre, "Médico", quien);
    assert.ok(de("super").claves.includes("don pepe"), quien);
    assert.equal(de("gym").oculta, true, quien);
    assert.equal(x.d.config.medios.find((m) => m.id === "mp").nombre, "Ualá", quien);
    assert.equal(x.d.config.dolar.tipo, "oficial", quien);
    assert.equal(g.at(-1).id, "otros", quien);
  }
  // Y queda igual en las dos, sin idas y vueltas.
  const r1 = await sincro(B, cl, srv.ir), r2 = await sincro(A, cl, srv.ir);
  assert.deepEqual(A.d.config.categorias, B.d.config.categorias);
  assert.equal(r1.v, r2.v, "nadie volvió a subir nada");
});

test("desconectar, cambiar cosas y volver a conectar: lo cambiado acá se queda", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
  const A = aparato([mov("a1", 100)]), B = aparato([]);
  await sincro(A, cl, srv.ir); await sincro(B, cl, srv.ir);
  // B se desconecta (pierde sus huellas), cambia el nombre y marca un día con salvavidas; después se vuelve a conectar.
  B.base = {};
  B.d.config.nombre = "Ana María";
  B.d.dias = [{ fecha: "2026-11-12", sinGasto: true, salvavidas: true }];
  A.d.dias = [{ fecha: "2026-11-12", sinGasto: true }];
  await sincro(A, cl, srv.ir); await sincro(B, cl, srv.ir); await sincro(A, cl, srv.ir);
  for (const x of [A, B]) {
    assert.equal(x.d.config.nombre, "Ana María");
    assert.equal(x.d.dias.find((d) => d.fecha === "2026-11-12").salvavidas, true);
  }
});

test("si la caja del servidor ya no está (venció), el dispositivo no borra lo suyo: lo vuelve a subir", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
  const A = aparato([mov("a1", 100), mov("a2", 200)]);
  await sincro(A, cl, srv.ir);
  srv.cajas.clear(); // 400 días sin cambios: el servidor la borró
  A.d.movs.push(mov("a3", 300));
  const r = await sincro(A, cl, srv.ir);
  assert.deepEqual([...r.M.keys()].filter((k) => k.startsWith("movs|")).sort(), ["movs|a1", "movs|a2", "movs|a3"]);
  assert.equal(A.d.config.nombre, "Ana");
  assert.ok(A.d.config.categorias, "la configuración sigue");
  // Otro dispositivo que se conecta después encuentra todo.
  const B = aparato([]);
  await sincro(B, cl, srv.ir);
  assert.equal(B.d.movs.length, 3);
});

test("una categoría de una versión vieja con menos palabras sigue siendo «sin tocar»: no le gana a la que se renombró en el otro", async () => {
  const { migrar } = await import("../src/logic/migraciones.js");
  for (const primero of ["renombrada", "vieja"]) {
    const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
    const vieja = migrar({}), ren = migrar({});
    const s = vieja.config.categorias.gasto.find((c) => c.id === "salidas");
    s.claves = s.claves.filter((k) => k !== "trago"); // así venía antes
    Object.assign(ren.config.categorias.gasto.find((c) => c.id === "salidas"), { nombre: "Salidas y birras" });
    const A = { d: vieja, base: {} }, B = { d: ren, base: {} };
    const orden = primero === "vieja" ? [A, B, A] : [B, A, B];
    for (const x of orden) await sincro(x, cl, srv.ir);
    for (const x of [A, B]) assert.equal(x.d.config.categorias.gasto.find((c) => c.id === "salidas").nombre, "Salidas y birras", "conectando primero la " + primero);
  }
});

test("si la caja venció y la volvió a crear un dispositivo atrasado, el otro no pierde lo suyo", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo());
  const celu = aparato([mov("viejo", 1)]), tablet = aparato([]);
  const sinc = async (x) => { const r = await Vn.sincronizarDatos(cl, x.d, x.base, srv.ir, x.v || 0); x.d = { ...Vn.armar(r.M), config: { ...x.d.config, ...Vn.armar(r.M).config } }; x.base = r.base; x.v = r.v; };
  await sinc(celu); await sinc(tablet);
  // El celu sigue anotando y subiendo; la tablet queda atrás.
  celu.d.movs.push(mov("a1", 10), mov("a2", 20)); await sinc(celu);
  celu.d.movs.push(mov("a3", 30)); await sinc(celu);
  srv.cajas.clear();          // 400 días sin cambios
  await sinc(tablet);         // la tablet la vuelve a crear con lo suyo (más viejo)
  await sinc(celu);
  await sinc(tablet);
  for (const x of [celu, tablet]) assert.deepEqual(x.d.movs.map((m) => m.id).sort(), ["a1", "a2", "a3", "viejo"]);
});

test("un medio de fábrica que está en un solo lado queda oculto con la marca de los medios", async () => {
  const { mediosIniciales } = await import("../src/logic/categorias.js");
  const fab = mediosIniciales(), sinCripto = fab.filter((m) => m.id !== "cripto");
  const M = Vn.juntar(new Map([["config|medios", sinCripto]]), new Map([["config|medios", fab]]), Vn.huellas(new Map([["config|medios", []]])));
  const cripto = M.get("config|medios").find((m) => m.id === "cripto");
  assert.equal(cripto.oculto, true);
  assert.equal("oculta" in cripto, false);
});

/* ---------- lo que hace un dispositivo con una versión vieja (revisión del 21/12/2026) ---------- */
// La versión 10 no conoce las cantidades de cripto y acciones ni los grupos en dólares que mueven la plata: al tocar eso, lo borraba para todos.
const cripto = { id: "p1", tipo: "cripto", nombre: "Mi cripto", moneda: "USD", monto: 80000, color: 5, fecha: "2026-12-16", donde: "belo", cosas: [{ t: "BTC", n: 0.015 }] };
const cedears = { id: "p2", tipo: "acc", nombre: "Cedears", moneda: "USD", monto: 4500, color: 3, fecha: "2026-12-16", mercado: "cedear", cosas: [{ t: "AAPL", n: 3 }] };
const usdt = { id: "p3", tipo: "usdt", nombre: "USDT", moneda: "USD", monto: 10000, color: 1, fecha: "2026-12-16", donde: "belo" };
const platasDe = (items, mod) => ({ items, orden: ["total", "pesos", ...items.map((x) => x.id)], ocultas: [], mod });
// Así guarda una plata la versión 10 (e31-1): solo los campos que conoce.
const comoLaVieja = ({ id, tipo, nombre, moneda, monto, color, fecha }, cambios) => ({ id, tipo, nombre, moneda, monto, color, fecha, ...cambios });
// Un dispositivo viejo guarda en el servidor: la caja queda con su número de versión.
async function guardaLaVieja(srv, cl, d) {
  const { cerrarObjeto } = await import("../src/logic/sincro.js"), c = [...srv.cajas.values()][0];
  c.v++; c.datos = await cerrarObjeto({ ...Vn.armar(Vn.aplanar(d)), schemaVersion: 10 }, cl.clave);
}
const loDelServidor = async (srv, cl) => (await import("../src/logic/sincro.js")).abrirObjeto([...srv.cajas.values()][0].datos, cl.clave);

test("un dispositivo con la versión vieja que edita una cripto no le borra las monedas, ni la app, ni el mercado", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), nuevo = aparato([]);
  nuevo.d.config.platas = platasDe([cripto, cedears, usdt], 100);
  await sincro(nuevo, cl, srv.ir);
  await guardaLaVieja(srv, cl, { ...nuevo.d, config: { ...nuevo.d.config, platas: platasDe([comoLaVieja(cripto, { nombre: "Mis monedas" }), comoLaVieja(cedears), comoLaVieja(usdt, { monto: 12000 })], 200) } });
  await sincro(nuevo, cl, srv.ir);
  const [c, a, u] = nuevo.d.config.platas.items;
  assert.deepEqual([c.nombre, c.cosas, c.donde], ["Mis monedas", cripto.cosas, "belo"], "queda el nombre nuevo y las monedas");
  assert.deepEqual([a.cosas, a.mercado], [cedears.cosas, "cedear"]);
  assert.deepEqual([u.monto, u.donde], [12000, "belo"]);
  // Lo recuperado vuelve a subir: los demás también lo ven bien.
  assert.deepEqual((await loDelServidor(srv, cl)).config.platas.items[0].cosas, cripto.cosas);
});

test("lo mismo si el que se había quedado con la versión vieja se actualiza después de editarlas", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), nuevo = aparato([]);
  nuevo.d.config.platas = platasDe([cripto], 100);
  await sincro(nuevo, cl, srv.ir);
  const tarde = { d: structuredClone(nuevo.d), base: nuevo.base };
  tarde.d.config.platas = platasDe([comoLaVieja(cripto, { nombre: "Mis monedas" })], 300);
  await sincro(tarde, cl, srv.ir); await sincro(nuevo, cl, srv.ir);
  for (const x of [tarde, nuevo]) assert.deepEqual([x.d.config.platas.items[0].nombre, x.d.config.platas.items[0].cosas], ["Mis monedas", cripto.cosas]);
});

test("recuperar no inventa: una plata borrada no vuelve, y las cantidades que la persona cambia se respetan", () => {
  const L = new Map([["config|platas", platasDe([cripto, usdt], 100)]]), B = Vn.huellas(L);
  const borro = Vn.juntar(L, new Map([["config|platas", platasDe([usdt], 200)]]), B).get("config|platas");
  assert.deepEqual(borro.items.map((x) => x.id), ["p3"]);
  const cambio = { ...cripto, cosas: [{ t: "ETH", n: 1 }], donde: "" };
  assert.deepEqual(Vn.juntar(L, new Map([["config|platas", platasDe([cambio, usdt], 200)]]), B).get("config|platas").items[0], cambio);
});

const grupoUSD = { id: "g1", nombre: "Viaje", moneda: "USD", ts: 1, yo: "a", loc: "usd", miembros: [{ id: "a", nombre: "Ana", ts: 1 }, { id: "b", nombre: "Beto", ts: 1 }],
  gastos: [{ id: "x1", t: "Hotel", m: 50, p: "a", a: ["a", "b"], sp: "eq", w: {}, f: "2026-12-16", ts: 5 }], pagos: [] };
const movDeGrupo = { ...mov("gx_g1_x1", 7500000), detalle: "Viaje: Hotel", fecha: "2026-12-16", grupo: "g1", usd: { monto: 5000, valor: 150000, fecha: "2026-12-16", tipo: "blue", fuente: "dolarapi", estimado: false } };

test("un dispositivo con la versión vieja no borra lo que se pagó en un grupo en dólares", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), nuevo = aparato([movDeGrupo, mov("otro", 100)]);
  nuevo.d.grupos = [grupoUSD];
  await sincro(nuevo, cl, srv.ir);
  await guardaLaVieja(srv, cl, { ...nuevo.d, movs: [mov("otro", 100)] });
  await sincro(nuevo, cl, srv.ir);
  assert.deepEqual(nuevo.d.movs.map((x) => x.id).sort(), ["gx_g1_x1", "otro"]);
  // El viejo se actualiza: lo que le faltaba a él tampoco se borra en los demás.
  const tarde = { d: { ...structuredClone(nuevo.d), movs: [mov("otro", 100)] }, base: nuevo.base };
  const r = await Vn.sincronizarDatos(cl, tarde.d, tarde.base, srv.ir, 0, { deVieja: true });
  assert.ok(r.M.has("movs|gx_g1_x1"));
});

test("lo de un grupo en dólares que ya no corresponde sí se borra, y lo que la persona borra a mano también", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), nuevo = aparato([movDeGrupo]);
  nuevo.d.grupos = [grupoUSD];
  await sincro(nuevo, cl, srv.ir);
  // Un viejo borró el gasto del grupo: ahí el movimiento se tiene que ir.
  await guardaLaVieja(srv, cl, { ...nuevo.d, movs: [], grupos: [{ ...grupoUSD, gastos: [{ ...grupoUSD.gastos[0], x: true, ts: 9 }] }] });
  await sincro(nuevo, cl, srv.ir);
  assert.deepEqual(nuevo.d.movs, []);
  // Entre dos al día, borrar el movimiento a mano vale en los dos.
  const s2 = servidorFalso(), a = aparato([movDeGrupo]); a.d.grupos = [grupoUSD];
  await sincro(a, cl, s2.ir);
  const b = { d: structuredClone(a.d), base: a.base };
  a.d.movs = [];
  await sincro(a, cl, s2.ir); await sincro(b, cl, s2.ir);
  assert.deepEqual(b.d.movs, []);
});

test("al actualizarse, la caja queda con la versión nueva aunque no haya cambiado nada: los viejos piden actualizar en vez de borrar cosas", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), nuevo = aparato([mov("a", 1)]);
  await sincro(nuevo, cl, srv.ir);
  await guardaLaVieja(srv, cl, nuevo.d);
  await sincro(nuevo, cl, srv.ir);
  assert.equal((await loDelServidor(srv, cl)).schemaVersion, VERSION);
  assert.ok(VERSION > 10, "la versión 10 no conoce las cantidades de cripto y acciones");
  const v = [...srv.cajas.values()][0].v;
  await sincro(nuevo, cl, srv.ir);
  assert.equal([...srv.cajas.values()][0].v, v, "una sola vez");
});

/* ---------- restaurar una copia estando conectado ---------- */
test("restaurar una copia con otros dispositivos conectados: lo de la copia vuelve en todos, y lo que no estaba en ella no se borra", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), celu = aparato([mov("pan", 1), mov("alquiler", 50000)]), compu = aparato([]);
  celu.d.config.platas = platasDe([cripto], 100); celu.d.config.saldo = { monto: 500, ts: 1, fecha: "2026-11-01", mod: 100 };
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir);
  const copia = structuredClone(celu.d);
  // Después borra el alquiler y la cripto por error, corrige mal la plata, y anota un café.
  celu.d.movs = [mov("pan", 1), mov("cafe", 3, 400)]; celu.d.config.platas = platasDe([usdt], 400); celu.d.config.saldo = { monto: 9, ts: 5, fecha: "2026-11-02", mod: 400 };
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir);
  assert.equal(compu.d.movs.some((x) => x.id === "alquiler"), false);
  const vinculo = Vn.vinculoAlRestaurar({ codigo: "K", v: 3, base: celu.base }, undefined, true);
  assert.deepEqual(vinculo, { codigo: "K", v: 0, base: {}, copia: true });
  const r = await Vn.sincronizarDatos(cl, copia, vinculo.base, srv.ir, vinculo.v, vinculo);
  celu.d = { ...Vn.armar(r.M), config: { ...copia.config, ...Vn.armar(r.M).config } }; celu.base = r.base;
  await sincro(compu, cl, srv.ir);
  for (const x of [celu, compu]) {
    assert.deepEqual(x.d.movs.map((m) => m.id).sort(), ["alquiler", "cafe", "pan"]);
    assert.deepEqual(x.d.config.platas.items.map((p) => p.cosas), [cripto.cosas, undefined], "la de la copia vuelve y la cargada después queda");
    assert.equal(x.d.config.saldo.monto, 500);
  }
});

test("restaurar: en un celu nuevo sigue la conexión de la copia; si la persona se había desconectado, sigue desconectado", () => {
  const vieja = { codigo: "K", v: 7, base: { "movs|a": "x" }, error: "red" };
  assert.deepEqual(Vn.vinculoAlRestaurar(undefined, vieja, false), vieja);
  assert.equal(Vn.vinculoAlRestaurar(undefined, vieja, true), undefined);
  assert.equal(Vn.vinculoAlRestaurar(null, null, false), undefined);
  assert.equal(Vn.vinculoAlRestaurar({ codigo: "OTRO", v: 2, base: {} }, vieja, true).codigo, "OTRO", "vale la conexión de ahora");
});

/* ---------- las platas, una por una ---------- */
test("si los dos cambian las platas sin internet, queda lo que hizo cada uno: lo sumado, lo corregido y lo borrado", () => {
  const juntas = (l, r, b) => Vn.juntar(new Map([["config|platas", l]]), new Map([["config|platas", r]]), b).get("config|platas");
  const otra = { ...usdt, id: "p4", nombre: "Dólares", tipo: "usd", donde: undefined };
  const B = Vn.huellas(new Map([["config|platas", platasDe([usdt, otra], 100)]]));
  const ids = (p) => p.items.map((x) => x.id).sort();
  assert.deepEqual(ids(juntas(platasDe([usdt, otra, cripto], 200), platasDe([usdt, otra, cedears], 300), B)), ["p1", "p2", "p3", "p4"], "cada uno sumó una");
  // Uno corrige el monto de los USDT; el otro, después, borra los dólares.
  const p = juntas(platasDe([{ ...usdt, monto: 77 }, otra], 200), platasDe([usdt], 300), B);
  assert.deepEqual([ids(p), p.items[0].monto], [["p3"], 77]);
  // La misma cambiada en los dos: gana lo más nuevo.
  assert.equal(juntas(platasDe([{ ...usdt, monto: 1 }, otra], 200), platasDe([{ ...usdt, monto: 2 }, otra], 300), B).items.find((x) => x.id === "p3").monto, 2);
  // Con lo que recordaba la versión anterior (sin huella por plata) no se pierde ninguna.
  assert.deepEqual(ids(juntas(platasDe([usdt, cripto], 200), platasDe([usdt, cedears], 300), { "config|platas": "x" })), ["p1", "p2", "p3"]);
});

test("conectar dos dispositivos que ya tenían platas cargadas: quedan las de los dos", async () => {
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), celu = aparato([]), compu = aparato([]);
  celu.d.config.platas = platasDe([usdt], 100); compu.d.config.platas = platasDe([cedears], 200);
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir); await sincro(celu, cl, srv.ir);
  for (const x of [celu, compu]) assert.deepEqual(x.d.config.platas.items.map((p) => p.id).sort(), ["p2", "p3"]);
  // Y borrar una después vale en los dos.
  celu.d.config.platas = { ...celu.d.config.platas, items: celu.d.config.platas.items.filter((p) => p.id !== "p2"), mod: 300 };
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir);
  assert.deepEqual(compu.d.config.platas.items.map((p) => p.id), ["p3"]);
});

/* ---------- lo anotado en la moneda de una plata, desde dos dispositivos ---------- */
// «cena 15 usdt» baja los USDT (el movimiento lleva dePlata) y «cobré 100 usdt» los sube (aPlata). Si se anota en los dos dispositivos antes
// de que se junten, de las platas queda la de un lado: lo que hizo el otro se rehace encima, así no se pierde ninguna de las dos cuentas.
test("anotar en USDT desde dos dispositivos sin internet: al juntarse salen las dos cosas, no una sola", async () => {
  const sale = (id, n, t = 1000) => ({ id, tipo: "gasto", monto: n * 15, detalle: id, categoria: "otros", medio: "", fecha: "2026-12-22", ts: t, mod: t, previo: true, usd: { monto: n, en: "usdt" }, dePlata: { id: "p3", n, t } });
  const entra = (id, n, t = 1000) => ({ ...sale(id, n, t), tipo: "ingreso", dePlata: undefined, aPlata: { id: "p3", n, t } });
  const srv = servidorFalso(), cl = await Vn.derivarVinculo(Vn.nuevoCodigoVinculo()), celu = aparato([]), compu = aparato([]);
  const usdtDe = (x) => x.d.config.platas.items.find((p) => p.id === "p3").monto;
  const anotar = (x, m, mod) => { x.d.movs = x.d.movs.filter((y) => y.id !== m.id).concat([m]); x.d.config.platas = platasDe([{ ...usdt, monto: usdtDe(x) + (m.aPlata ? m.aPlata.n : -m.dePlata.n) }], mod); };
  const borrar = (x, id, mod) => { const m = x.d.movs.find((y) => y.id === id); x.d.movs = x.d.movs.filter((y) => y.id !== id); x.d.config.platas = platasDe([{ ...usdt, monto: usdtDe(x) + (m.aPlata ? -m.aPlata.n : m.dePlata.n) }], mod); };
  celu.d.config.platas = platasDe([usdt], 100); // 100 USDT
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir);
  assert.equal(usdtDe(compu), 10000);
  // Los dos anotan sin haberse juntado: 15 en el celu, 10 en la compu.
  anotar(celu, sale("cena", 1500), 200); anotar(compu, sale("taxi", 1000), 300);
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir); await sincro(celu, cl, srv.ir);
  for (const x of [celu, compu]) { assert.equal(usdtDe(x), 7500, "salieron los 15 y los 10"); assert.deepEqual(x.d.movs.map((m) => m.id).sort(), ["cena", "taxi"]); }
  // Juntarse de nuevo sin cambios no vuelve a restar nada.
  await sincro(compu, cl, srv.ir); await sincro(celu, cl, srv.ir);
  for (const x of [celu, compu]) assert.equal(usdtDe(x), 7500);
  // Uno cobra y el otro borra un gasto: entra lo cobrado y vuelve lo borrado.
  anotar(celu, entra("sueldo", 50000), 400); borrar(compu, "taxi", 500);
  await sincro(compu, cl, srv.ir); await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir);
  for (const x of [celu, compu]) { assert.equal(usdtDe(x), 58500, "7.500 + 50.000 que entraron + 1.000 del taxi borrado"); assert.deepEqual(x.d.movs.map((m) => m.id).sort(), ["cena", "sueldo"]); }
  // Uno corrige cuánto fue (de 15 a 40) y el otro anota otra cosa.
  anotar(celu, sale("cena", 4000), 600); celu.d.config.platas.items[0].monto += 1500; // la corrección saca solo la diferencia
  anotar(compu, sale("cafe", 300), 700);
  await sincro(celu, cl, srv.ir); await sincro(compu, cl, srv.ir); await sincro(celu, cl, srv.ir);
  for (const x of [celu, compu]) assert.equal(usdtDe(x), 58500 - 2500 - 300);
});

test("lo que se rehace al juntar es solo lo del otro lado, y nunca lo de antes de que la persona escribiera a mano cuánto tiene", () => {
  const sale = (id, n, t) => ({ id, tipo: "gasto", monto: n, detalle: id, categoria: "otros", fecha: "2026-12-22", ts: t, mod: t, previo: true, dePlata: { id: "p3", n, t } });
  const lado = (monto, mod, movs, extra = {}) => new Map([["config|platas", platasDe([{ ...usdt, monto, ...extra }], mod)], ...movs.map((m) => ["movs|" + m.id, m])]);
  const base = Vn.huellas(lado(10000, 100, []));
  const usdtDe = (M) => M.get("config|platas").items[0].monto;
  // Gana el más nuevo y se le resta lo que anotó el otro, sea cual sea el que gane.
  assert.equal(usdtDe(Vn.juntar(lado(8500, 200, [sale("a", 1500, 150)]), lado(9000, 300, [sale("b", 1000, 250)]), base)), 7500);
  assert.equal(usdtDe(Vn.juntar(lado(8500, 300, [sale("a", 1500, 150)]), lado(9000, 200, [sale("b", 1000, 250)]), base)), 7500);
  // Si la plata cambió de un solo lado, queda esa tal cual: ya tiene todo adentro.
  assert.equal(usdtDe(Vn.juntar(lado(8500, 200, [sale("a", 1500, 150)]), lado(10000, 100, []), base)), 8500);
  // El que gana escribió a mano cuánto tiene (desde) después de lo que anotó el otro: ese número ya lo tiene en cuenta.
  assert.equal(usdtDe(Vn.juntar(lado(9900, 300, [], { desde: 400 }), lado(9000, 200, [sale("b", 1000, 250)]), base)), 9900);
  // Y si lo escribió antes, lo que el otro anotó después sí se resta.
  assert.equal(usdtDe(Vn.juntar(lado(9900, 300, [], { desde: 200 }), lado(9000, 200, [sale("b", 1000, 250)]), base)), 8900);
  // Nunca queda abajo de cero, y lo que no es de esa plata no la mueve.
  assert.equal(usdtDe(Vn.juntar(lado(500, 300, [sale("a", 9500, 150)]), lado(9000, 200, [sale("b", 1000, 250)]), base)), 0);
  assert.equal(usdtDe(Vn.juntar(lado(8500, 300, [sale("a", 1500, 150)]), lado(9900, 200, [{ ...sale("b", 1000, 250), dePlata: { id: "otra", n: 1000, t: 250 } }]), base)), 8500);
  // Datos rotos no rompen nada.
  for (const raro of [{ id: "p3", n: "mucho", t: 250 }, { id: "p3", n: NaN, t: 250 }, null, "x", { id: "p3" }])
    assert.equal(usdtDe(Vn.juntar(lado(8500, 300, [sale("a", 1500, 150)]), lado(9900, 200, [{ ...sale("b", 1000, 250), dePlata: raro }]), base)), 8500, JSON.stringify(raro));
  // Al restaurar una copia manda la copia. Lo que se anotó después de ella sigue estando (no se borra lo que no está en la copia), así
  // que también sale de la plata de la copia: si no, la plata dejaría de coincidir con los movimientos que quedan.
  const restaurada = Vn.juntar(lado(8500, 300, [sale("a", 1500, 150)]), lado(9000, 200, [sale("b", 1000, 250)]), {}, { copia: true });
  assert.equal(usdtDe(restaurada), 7500); assert.deepEqual([...restaurada.keys()].filter((k) => k.startsWith("movs|")).sort(), ["movs|a", "movs|b"]);
  // Lo que ya estaba en la copia no se toca, aunque en el otro lado esté distinto; ni lo de antes de que se escribiera a mano cuánto hay.
  assert.equal(usdtDe(Vn.juntar(lado(8500, 300, [sale("a", 1500, 150)]), lado(9000, 200, [sale("a", 500, 150)]), {}, { copia: true })), 8500);
  assert.equal(usdtDe(Vn.juntar(lado(8500, 300, [], { desde: 400 }), lado(9000, 200, [sale("b", 1000, 250)]), {}, { copia: true })), 8500);
  // Sin saber cómo estaba la última vez (un dispositivo que recién se conecta), no se inventa nada.
  assert.equal(usdtDe(Vn.juntar(lado(8500, 300, [sale("a", 1500, 150)]), lado(9000, 200, [sale("b", 1000, 250)]), {})), 8500);
});

/* ---------- la plata y el número de pesos, de acuerdo entre dispositivos ---------- */
// Lo que sale de los USDT porque no alcanzan los pesos mueve dos cosas a la vez (la plata y el número de pesos), y cada una se junta por
// su lado. Acá se usan las funciones de verdad (acomodar, cubrir, juntar) con dos y tres dispositivos que a veces están sin internet:
// gastos en pesos que necesitan plata de los USDT, gastos e ingresos anotados en USDT, borrados y sincronizaciones al azar en el medio.
// Al final, con todos juntos, la plata total tiene que ser la que corresponde: lo que había, menos lo gastado, más lo que entró.
// (La versión publicada antes de esto, e33-1, fallaba en uno de cada cuatro de estos casos.)
function azarDe(semilla) { let s = semilla >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
async function variosDispositivos(cuantos, casos) {
  const R = await import("../src/logic/respaldo.js"), P = await import("../src/logic/platas.js"), S = await import("../src/logic/saldo.js");
  const HOY = "2026-12-22", T0 = Date.parse(HOY + "T08:00:00"), PRECIO = 1700, precios = { "c|usdt|": { v: PRECIO * 100, m: "ARS", t: T0 } };
  for (let semilla = 1; semilla <= casos; semilla++) {
    const r = azarDe(semilla * 7 + 3), entre = (a, b) => a + Math.floor(r() * (b - a + 1));
    let reloj = T0 + 1000, servidor = null, n = 0;
    const pesos0 = r() < 0.5 ? 0 : entre(0, 60) * 1000;
    const aparato = () => ({ saldo: { monto: pesos0 * 100, ts: T0, fecha: HOY, mod: T0 }, platas: { items: [{ id: "u", tipo: "usdt", nombre: "USDT", moneda: "USD", monto: 5000_00, color: 1, fecha: HOY, donde: "" }], respaldo: "u", mod: T0 }, movs: [], base: {} });
    const e = (d) => ({ saldo: d.saldo, platas: d.platas, movs: d.movs, metas: [], dolar: 1500_00, precios, hoy: HOY });
    // Como app.js: cada cambio en los pesos o en las platas lleva la hora en que se hizo.
    const poner = (d, x) => { const t = reloj++; if (x.saldo !== d.saldo) d.saldo = { ...x.saldo, mod: t }; if (x.platas !== d.platas) d.platas = { ...x.platas, mod: t }; };
    const guardar = (d, m) => { poner(d, R.acomodar(e(d), d.movs.find((x) => x.id === m.id) || null, m, reloj++)); d.movs = d.movs.filter((x) => x.id !== m.id).concat([m]); };
    const quitar = (d, id) => { poner(d, R.acomodar(e(d), d.movs.find((x) => x.id === id), null, reloj++)); d.movs = d.movs.filter((x) => x.id !== id); };
    const alDia = (d) => { const x = R.cubrir(e(d)); if (x) poner(d, x); }; // respaldoAlDia: antes de dibujar, los pesos no quedan abajo
    const mov = (id, tipo, pesos) => ({ id, tipo, monto: pesos * 100, detalle: id, categoria: "otros", medio: "", fecha: HOY, ts: reloj++, mod: reloj });
    const enUsdt = (id, tipo, c) => ({ ...mov(id, tipo, c * 1500), usd: { monto: c * 100, valor: 1500_00, en: "usdt" } });
    const mapa = (d) => new Map([["config|saldo", d.saldo], ["config|platas", d.platas], ...d.movs.map((m) => ["movs|" + m.id, m])]);
    const sincro = (d) => {
      const M = Vn.juntar(mapa(d), servidor || new Map(), d.base);
      d.saldo = M.get("config|saldo"); d.platas = M.get("config|platas"); d.movs = [...M].filter(([k]) => k.startsWith("movs|")).map(([, m]) => m);
      d.base = Vn.huellas(M); servidor = M; alDia(d);
    };
    const ds = Array.from({ length: cuantos }, aparato), historia = [];
    ds.forEach(sincro);
    for (let i = entre(2, 9); i > 0; i--) {
      const d = ds[entre(0, cuantos - 1)], que = r(), quien = ds.indexOf(d);
      if (que < 0.35) { const c = entre(1, 40) * 1000; guardar(d, mov("g" + n++, "gasto", c)); historia.push(quien + ": gasto $" + c); }
      else if (que < 0.6) { const c = entre(1, 30); guardar(d, enUsdt("u" + n++, "gasto", c)); historia.push(quien + ": " + c + " usdt"); }
      else if (que < 0.7) { const c = entre(5, 80); guardar(d, enUsdt("c" + n++, "ingreso", c)); historia.push(quien + ": cobra " + c + " usdt"); }
      else if (que < 0.78) { const c = entre(1, 30) * 1000; guardar(d, mov("i" + n++, "ingreso", c)); historia.push(quien + ": entran $" + c); }
      else if (que < 0.86 && d.movs.length) { const m = d.movs[entre(0, d.movs.length - 1)]; quitar(d, m.id); historia.push(quien + ": borra " + m.id); }
      else { sincro(d); historia.push(quien + ": se junta"); }
    }
    for (let i = 0; i < 3; i++) ds.forEach(sincro);
    const total = (d) => S.podesUsar(d.saldo, d.movs, []) + P.limpiar(d.platas).items[0].monto * PRECIO, d0 = ds[0];
    const esperado = pesos0 * 100 + 5000_00 * PRECIO + d0.movs.reduce((a, m) => a + (m.tipo === "ingreso" ? 1 : -1) * (m.aPlata || m.dePlata ? m.usd.monto * PRECIO : m.monto), 0);
    const donde = cuantos + " dispositivos, semilla " + semilla + " (" + historia.join("; ") + ")";
    for (const d of ds) { assert.ok(Math.abs(total(d) - total(d0)) < 2, donde + ": no quedaron iguales"); assert.equal(d.movs.length, d0.movs.length, donde + ": no tienen los mismos movimientos"); }
    assert.ok(Math.abs(total(d0) - esperado) < 2, donde + ": hay $" + Math.round((total(d0) - esperado) / 100) + " de diferencia");
    assert.ok(S.podesUsar(d0.saldo, d0.movs, []) >= 0, donde + ": los pesos quedaron abajo habiendo USDT");
  }
}
test("dos dispositivos sin internet, gastando pesos que salen de los USDT y anotando en USDT: al juntarse no se pierde ni se repite nada", () => variosDispositivos(2, 1500));
test("lo mismo con tres dispositivos", () => variosDispositivos(3, 1500));

test("si de un lado la persona tocó la plata a mano («Sumar»), eso no se pisa con la cuenta del otro", () => {
  const sale = (id, n, t) => ({ id, tipo: "gasto", monto: n, detalle: id, categoria: "otros", fecha: "2026-12-22", ts: t, mod: t, cub: { id: "p3", n, p: n * 17, t } });
  const lado = (monto, mod, saldo, movs, extra = {}) => new Map([["config|platas", platasDe([{ ...usdt, monto, ...extra }], mod)], ["config|saldo", saldo], ...movs.map((m) => ["movs|" + m.id, m])]);
  const s0 = { monto: 0, ts: 1, fecha: "2026-12-22", mod: 1 }, base = Vn.huellas(lado(10000, 100, s0, []));
  const usdtDe = (M) => M.get("config|platas").items[0].monto;
  // L sumó 2.500 a mano (más nuevo); R gastó pesos que no tenía: salieron 1.000 de sus USDT y su número de pesos subió.
  const L = lado(12500, 300, s0, [], { mano: 300 }), R = lado(9000, 200, { ...s0, monto: 17000, sumado: 17000, mod: 200 }, [sale("g", 1000, 150)]);
  assert.equal(usdtDe(Vn.juntar(L, R, base)), 11500, "queda lo sumado a mano, y sale lo que el otro ya había pasado a pesos");
  assert.equal(usdtDe(Vn.juntar(R, L, base)), 11500, "da igual de qué lado se mire");
  // Sin nada tocado a mano, la plata va con el número de pesos: la del lado que lo cambió.
  assert.equal(usdtDe(Vn.juntar(lado(9900, 300, s0, []), R, base)), 9000);
});


test("un gasto en USDT que cambiaron los dos dispositivos (o uno lo borró): la plata queda con lo que mueve el que quedó", () => {
  const sale = (id, n, t, extra = {}) => ({ id, tipo: "gasto", monto: n, detalle: id, categoria: "otros", fecha: "2026-12-22", ts: 100, mod: t, previo: true, dePlata: { id: "p3", n, t: 100 }, ...extra });
  const lado = (monto, mod, movs) => new Map([["config|platas", platasDe([{ ...usdt, monto }], mod)], ...movs.map((m) => ["movs|" + m.id, m])]);
  // La última vez: 100 USDT menos una cena de 15.
  const base = Vn.huellas(lado(8500, 100, [sale("cena", 1500, 100)]));
  const usdtDe = (M) => M.get("config|platas").items[0].monto, cena = (M) => M.get("movs|cena")?.dePlata.n;
  // El celu la corrige a 40 (salen 25 más). La compu, después, le cambia la categoría y anota un taxi de 10.
  const celu = lado(6000, 200, [sale("cena", 4000, 200)]), compu = lado(7500, 300, [sale("cena", 1500, 300, { categoria: "comida" }), sale("taxi", 1000, 250)]);
  for (const M of [Vn.juntar(celu, compu, base), Vn.juntar(compu, celu, base)]) {
    assert.equal(cena(M), 1500, "de la cena queda la versión más nueva, la de la compu");
    assert.equal(usdtDe(M), 10000 - 1500 - 1000, "y la plata tiene justo lo que mueven los movimientos que quedaron");
  }
  // Al revés: la corrección del monto es la más nueva.
  const celu2 = lado(6000, 400, [sale("cena", 4000, 400)]);
  for (const M of [Vn.juntar(celu2, compu, base), Vn.juntar(compu, celu2, base)]) { assert.equal(cena(M), 4000); assert.equal(usdtDe(M), 10000 - 4000 - 1000); }
  // Uno la borra (vuelven los 15) y anota un taxi; el otro, después, la corrige a 40: queda la corrección.
  const borra = lado(9000, 250, [sale("taxi", 1000, 250)]);
  for (const M of [Vn.juntar(celu2, borra, base), Vn.juntar(borra, celu2, base)]) { assert.equal(cena(M), 4000); assert.equal(usdtDe(M), 10000 - 4000 - 1000); }
});

test("lo que la persona tocó a mano en una plata no lo pisa una cuenta más nueva que el otro dispositivo hizo solo", () => {
  const cubierto = (id, n, t) => ({ id, tipo: "gasto", monto: n * 17, detalle: id, categoria: "otros", fecha: "2026-12-22", ts: t, mod: t, cub: { id: "p3", n, p: n * 17, t } });
  const lado = (monto, mod, saldo, movs, extra = {}) => new Map([["config|platas", platasDe([{ ...usdt, monto, ...extra }], mod)], ["config|saldo", saldo], ...movs.map((m) => ["movs|" + m.id, m])]);
  const s0 = { monto: 0, ts: 1, fecha: "2026-12-22", mod: 1 }, base = Vn.huellas(lado(10000, 100, s0, []));
  const usdtDe = (M) => M.get("config|platas").items[0].monto;
  // El celu sumó 50 a mano. Después, en la compu, un gasto en pesos que no tenía sacó 20 de los USDT (y subió su número de pesos).
  const celu = lado(15000, 200, s0, [], { mano: 200 }), compu = lado(8000, 300, { ...s0, monto: 34000, sumado: 34000, mod: 300 }, [cubierto("super", 2000, 250)]);
  for (const M of [Vn.juntar(celu, compu, base), Vn.juntar(compu, celu, base)]) assert.equal(usdtDe(M), 13000, "quedan los 50 sumados y salen los 20");
  // Lo mismo si escribió a mano cuánto tiene (500) y después el otro anotó «café 5 usdt».
  const cafe = { id: "cafe", tipo: "gasto", monto: 8500, detalle: "cafe", categoria: "otros", fecha: "2026-12-22", ts: 250, mod: 250, previo: true, dePlata: { id: "p3", n: 500, t: 250 } };
  const aMano = lado(50000, 200, s0, [], { desde: 200 }), otro = lado(9500, 300, s0, [cafe]);
  for (const M of [Vn.juntar(aMano, otro, base), Vn.juntar(otro, aMano, base)]) assert.equal(usdtDe(M), 49500);
  // Sin nada a mano de por medio, sigue como siempre: la más nueva, con lo anotado por el otro encima.
  assert.equal(usdtDe(Vn.juntar(lado(9000, 200, s0, []), otro, base)), 9500);
});
