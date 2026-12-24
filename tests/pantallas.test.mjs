// Dibuja las pantallas de grupos y Plan con textos maliciosos: nada de lo que escriba otra persona puede convertirse en HTML.
import { test } from "node:test";
import assert from "node:assert/strict";
import { migrar } from "../src/logic/migraciones.js";

globalThis.matchMedia ??= () => ({ matches: false });
if (!globalThis.navigator) globalThis.navigator = { userAgent: "" };
const { crearVistas } = await import("../src/ui/pantallas.js");
const { crearVistasGrupos } = await import("../src/ui/grupos.js");
const { crearVistasPlan } = await import("../src/ui/plan.js");

const X = '<img src=x id=xss>';
const hoy = "2026-11-15";
const miembros = [{ id: "a", nombre: "Yo", ts: 1 }, { id: "b", nombre: X, alias: "", ts: 1 }];
const g = { id: "g", nombre: X, moneda: "ARS", ts: 1, yo: "a", miembros, pagos: [{ id: "p", de: "a", a: "b", m: 5, f: hoy, ts: 1, j: "j" }],
  juntadas: [{ id: "j", nombre: X, f: hoy, gente: ["a", "b"], ts: 1 }], gastos: [{ id: "x", t: X, m: 100, p: "b", a: ["a", "b"], sp: "eq", w: {}, f: hoy, ts: 1, j: "j" }],
  hist: [{ id: "h", ts: 1, por: "b", q: "a", k: "g", o: "x", t: X, j: "j", m: 100 }] };

function estado() {
  const d = migrar({});
  return { ...d, cfg: { ...d.config, primeraVez: hoy }, grupos: [g], grupoId: "g", juntadaId: "j", vistoAntes: 0, persistente: true, filtro: { texto: "", tipo: "todos", cat: "" }, mes: hoy.slice(0, 7), planTab: "cuotas",
    tarjetas: [{ id: "t", nombre: X, ts: 1 }], compras: [{ id: "c", tarjeta: "t", detalle: X, categoria: "otros", total: 1000, cuotas: 2, desde: "2026-11", dia: 1, previas: 0, hechas: 1, ts: 1, mod: 1 }],
    movs: [{ id: "m", tipo: "gasto", monto: 100, detalle: X, categoria: "otros", medio: "", fecha: hoy, ts: 1, mod: 1 }], dias: [], presupuestos: [], metas: [], deudas: [], fijos: [], cotizaciones: [],
    histJ: "j", pendiente: g, nombreNuevo: "", aliasQuien: "", yoElegido: "" };
}

test("ningún nombre ajeno se dibuja como HTML", async () => {
  const st = estado(), V = crearVistas(st, hoy), VG = crearVistasGrupos(st, hoy, V), VP = crearVistasPlan(st, hoy, V);
  const limpio = (n, h) => { assert.ok(!h.includes("<img"), n); };
  limpio("lista", VG.lista());
  limpio("grupo", VG.unGrupo());
  limpio("juntada", VG.juntada());
  limpio("historial", VG.historial());
  limpio("quién", VG.quien());
  st.gform = { tipo: "gasto", id: null, error: "", vals: { j: "j", t: X, m: "", pagan: ["a"], pp: {}, a: ["a"], f: hoy } };
  limpio("compra", VG.formulario());
  st.gform = { tipo: "juntada", id: "j", error: "", vals: { nombre: X, f: hoy, gente: ["a"], otro: X } };
  limpio("form juntada", VG.formulario());
  st.gform = { tipo: "pago", id: null, error: "", vals: { de: "a", a: "b", m: "", f: hoy } };
  limpio("pago", VG.formulario());
  st.gform = { tipo: "persona", id: "b", error: "", vals: { nombre: X, alias: "", soyYo: false, pj: null, cam: 0 } };
  limpio("persona", VG.formulario());
  limpio("cuotas", VP.plan());
  st.planTab = "analisis"; st.cfg.categorias.gasto.find((c) => c.id === "otros").nombre = X;
  st.metas = [{ id: "a", nombre: X, moneda: "ARS", objetivo: 1e7, ahorrado: 0, ts: 1 }];
  st.fijos = [{ id: "f", nombre: X, tipo: "gasto", activo: true, monto: 5000, moneda: "ARS", dia: 1 }];
  for (let i = 0; i < 6; i++) st.movs.push({ id: "h" + i, tipo: "gasto", monto: 100, detalle: X, categoria: "otros", medio: "", fecha: "2026-11-0" + (i + 1), ts: 1, mod: 1 }, { id: "o" + i, tipo: "gasto", monto: 900, detalle: "x", categoria: "otros", medio: "", fecha: "2026-10-1" + i, ts: 1, mod: 1 }, { id: "s" + i, tipo: "gasto", monto: 900, detalle: "x", categoria: "otros", medio: "", fecha: "2026-09-1" + i, ts: 1, mod: 1 });
  limpio("análisis", VP.plan());
  assert.ok(VP.plan().includes("Mes a mes"));
  st.cfg.saldo = { monto: 100, ts: 0, fecha: hoy }; st.fijos = [{ id: "s", nombre: X, tipo: "ingreso", categoria: "sueldo", activo: true, monto: 100, moneda: "ARS", dia: 1 }];
  limpio("cargar plata", V.cargarPlata());
  st.dudaSaldo = { ids: ["m"] };
  limpio("inicio", V.inicio());
  assert.ok(V.inicio().includes("Te queda"));
  st.dudaPlata = { monto: 100000, gastos: 2000000, ingresos: 0, lista: [{ ...st.movs[0], monto: 2000000 }] };
  limpio("duda de plata", V.cargarPlata());
  assert.ok(V.cargarPlata().includes("Restalo"));
  st.dudaPlata = null;
  limpio("resumen", V.resumen());
  assert.ok(V.resumen().includes("De dónde sale"));
  limpio("movimientos", V.movimientos());
  st.dudaMonto = { texto: X, p: { opciones: [100, 200] } }; st.dudaCat = { id: "m", detalle: X, tipo: "gasto" };
  limpio("dudas", V.inicio());
  // Una categoría que llega de otro dispositivo o de una copia con un ícono o un dibujo armados para meter HTML.
  st.cfg.categorias.gasto.push({ id: "c_x", nombre: X, claves: [X], oculta: false, icono: X, dibujo: { c: X, t: [[1, 2, X, 3], X] } },
    { id: X, nombre: X, claves: [], oculta: false, icono: "constructor" });
  st.movs.push({ id: "mx", tipo: "gasto", monto: 100, detalle: X, categoria: X, medio: "", fecha: hoy, ts: 1, mod: 1 });
  st.catTab = "gasto";
  limpio("categorías", V.categorias());
  for (const id of ["c_x", X]) {
    st.editCat = { tipo: "gasto", id };
    limpio("editar categoría", V.editarCat());
    limpio("elegir ícono", V.elegirIconoCat());
    st.dibujo = { c: X, t: [[1, 2, X, 3]] };
    limpio("dibujar ícono", V.dibujoCat());
    assert.ok(!V.dibujoCat().includes("function"), "un id raro no trae otra cosa");
  }
  limpio("resumen con el ícono", V.resumen());
  st.hoja = { tipo: "gasto", expr: "", centavos: 0, detalle: X, categoria: "c_x", medio: "", fecha: hoy, moneda: "ARS", modo: "nuevo" };
  limpio("hoja con el ícono", V.hoja());
  st.hoja = null; st.dudaMonto = st.dudaCat = st.dudaSaldo = null;
  // Platas, precios y el dólar de una app que llegan de otro dispositivo o de una copia armada a propósito.
  st.cfg.dolar = { tipo: "cripto:" + X, fuente: "dolarapi", manual: 100000, hora: "10:00", conversion: X };
  st.cfg.platas = { items: [{ id: X, tipo: "usdt", nombre: X, moneda: "USD", monto: 100, donde: X, color: 1, fecha: X }, { id: "p1", tipo: "acc", nombre: X, moneda: X, monto: 5, mercado: X, cosas: [{ t: X, n: 1 }, { t: "AAPL", n: 2 }, { t: "B", n: X }] },
    { id: "p2", tipo: "cripto", nombre: X, moneda: "USD", monto: 5, donde: "belo", cosas: [{ t: "BTC", n: 1 }] }, { id: "p3", tipo: X, nombre: X, moneda: X, monto: 5, fecha: X }] };
  st.cfg.precios = { "c|btc|belo": { v: 5, m: "ARS", de: X, f: X, t: 1, a: { v: 4, f: X } }, "a|us|AAPL": { v: X, m: X }, "c|usdt|": { v: 100000, m: "ARS", de: X, f: hoy, t: 1, a: { v: 1, f: X } } };
  const { crearVistasPlatas } = await import("../src/ui/platas.js"), VPL = crearVistasPlatas(st, hoy, V);
  limpio("mis platas", VPL.platas());
  for (const id of ["total", "pesos", X, "p1", "p2", "p3"]) { st.cfg.vistaPlata = id; limpio("inicio con una plata", V.inicio()); }
  st.cfg.dolar.tipo = X; st.cotizaciones = [{ id: "c", fecha: hoy, tipo: X, valor: 100000, fuente: X }]; st.cfg.precios = {};
  for (const id of ["total", X, "p1"]) { st.cfg.vistaPlata = id; limpio("inicio con un dólar raro", V.inicio()); }
  for (const x of st.cfg.platas.items) {
    st.plataEd = { id: x.id, tipo: x.tipo, nombre: X, moneda: X, monto: X, error: X, errorMueve: X, donde: X, mercado: X, cosas: [{ t: X, n: X }, { t: X, n: X }], mueve: "1", pesos: X };
    limpio("editar una plata", VPL.plataEd());
  }
  // Sin elegir de cuál sale lo que se gasta, Inicio lo pregunta nombrando esa plata; elegida, pregunta por lo guardado en metas en dólares,
  // y su nombre aparece en la tarjeta, en Resumen, en «Mi plata» y en Mis platas.
  st.cfg.precios = { "c|usdt|": { v: 100000, m: "ARS", de: X, f: hoy, t: 1 } };
  st.cfg.vistaPlata = "pesos";
  assert.ok(V.inicio().includes("data-act=\"respaldoSi\""), "pregunta de cuál sale");
  limpio("la pregunta de la plata de respaldo", V.inicio());
  st.cfg.platas = { ...st.cfg.platas, respaldo: X, porPreguntar: 50000, metasVistas: true };
  st.metas.push({ id: "mu", nombre: X, icono: X, moneda: "USD", objetivo: 0, ahorrado: 50000, ts: 1 });
  for (const id of ["total", "pesos", X]) { st.cfg.vistaPlata = id; limpio("inicio con plata de respaldo", V.inicio()); }
  assert.ok(V.inicio().includes("data-act=\"metasUsdAdentro\""), "pregunta por lo guardado en metas en dólares");
  assert.ok(!V.inicio().includes("data-act=\"respaldoSi\""), "y ya no pregunta de cuál sale");
  limpio("resumen con las partes", V.resumen());
  assert.ok(V.resumen().includes("row parte"), "Resumen muestra las partes de lo que te queda");
  limpio("mi plata con respaldo", V.cargarPlata());
  limpio("mis platas con respaldo", VPL.platas());
  st.plataEd = { id: X, tipo: "usdt", nombre: X, moneda: "USD", monto: X, error: "", donde: X, mercado: X, cosas: [{ t: "", n: "" }], mueve: "", pesos: "" };
  limpio("la plata de respaldo", VPL.plataEd());
  assert.ok(VPL.plataEd().includes("data-act=\"plataRespaldo\""), "y se puede apagar desde ahí");
  // Platas en otra moneda (euros, reales…), con nombres armados para meter HTML y una moneda que no existe.
  st.cfg.platas = { items: [{ id: "e1", tipo: "div", nombre: X, moneda: "EUR", monto: 30000, color: 4, fecha: X }, { id: "e2", tipo: "div", nombre: "Reales", moneda: "BRL", monto: 5000, color: 2, fecha: hoy },
    { id: "e3", tipo: "div", nombre: X, moneda: X, monto: 5, color: 1 }, { id: X, tipo: "usdt", nombre: X, moneda: "USD", monto: 100, donde: X, color: 1 }] };
  st.cfg.precios = { "d|EUR": { v: 110, m: "USD", de: X, f: hoy, t: 1, d: 100000, a: { v: 100, f: X, d: 100000 } } };
  limpio("mis platas con otra moneda", VPL.platas());
  assert.ok(!VPL.platas().includes("e3"), "una moneda que no se conoce no se dibuja");
  assert.ok(VPL.platas().includes("o en otra moneda"), "y se explica con qué dólar se pasa a pesos");
  for (const id of ["total", "pesos", "e1", "e2"]) { st.cfg.vistaPlata = id; limpio("inicio con euros", V.inicio()); }
  st.cfg.vistaPlata = "e1"; assert.ok(V.inicio().includes("€ 300"), "los euros se ven en euros");
  st.cfg.vistaPlata = "e2"; assert.ok(V.inicio().includes("Falta traer el precio"), "sin el precio de los reales, se dice eso y no «falta el dólar»");
  limpio("resumen con euros", V.resumen());
  // La hoja de una plata en otra moneda: se elige la moneda, y dice que lo anotado en esa moneda entra o sale de ahí.
  st.plataEd = { id: null, tipo: "div", nombre: X, moneda: "EUR", monto: X, error: X, donde: X, mercado: X, cosas: [{ t: "", n: "" }], mueve: "", pesos: "" };
  limpio("sumar una plata en otra moneda", VPL.plataEd());
  assert.ok(VPL.plataEd().includes("¿Cuántos euros tenés?") && VPL.plataEd().includes("Pesos uruguayos"));
  st.plataEd = { id: "e2", tipo: "div", nombre: "Reales", moneda: "BRL", monto: "50", error: "", donde: "", mercado: "us", cosas: [{ t: "", n: "" }], mueve: "10", pesos: X };
  limpio("cambiar una plata en otra moneda", VPL.plataEd());
  assert.ok(VPL.plataEd().includes("cena 100 reales") && VPL.plataEd().includes("entra o sale de acá"), "cuenta que lo anotado en reales sale de ahí");
  assert.ok(!VPL.plataEd().includes("data-act=\"plataRespaldo\""), "no puede ser la plata de la que sale lo que falta en pesos");
  for (const moneda of [X, "__proto__", "constructor", undefined]) { st.plataEd = { ...st.plataEd, id: null, moneda }; limpio("una moneda rara en la hoja", VPL.plataEd()); }
  // De los USDT sin elegir: dice que lo anotado en USDT sale de ahí.
  st.plataEd = { id: X, tipo: "usdt", nombre: X, moneda: "USD", monto: "1", error: "", donde: "", mercado: "us", cosas: [{ t: "", n: "" }], mueve: "", pesos: "" };
  assert.ok(VPL.plataEd().includes("cena 15 usdt"));
  limpio("los USDT sin elegir", VPL.plataEd());
});

test("el dólar de la app: grande va lo que te dan si vendés, y si falta ese dato se dice cuál es", async () => {
  const st = estado(), V = crearVistas(st, hoy), ver = () => V.inicio().match(/<button class="dolar-fijo".*?<\/button>/s)[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  st.grupos = [];
  st.cfg.dolar = { ...st.cfg.dolar, tipo: "cripto:belo", fuente: "dolarapi", manual: 0 };
  const cot = (fecha, compra) => ({ id: fecha + "|cripto:belo", fecha, tipo: "cripto:belo", valor: 175800, ...(compra && { compra }), fuente: "criptoya", hora: "09:00" });
  st.cotizaciones = [cot(hoy, 173700)];
  assert.equal(ver(), "Dólar en Belo $1.737 si comprás, $1.758 ›");
  assert.match(V.inicio(), /<b>\$1\.737<\/b><small>si comprás, \$1\.758<\/small>/, "el de vender es el grande");
  // Donde se usa el de comprar para hacer una cuenta, se dice: no puede haber dos precios distintos con el mismo nombre.
  assert.match(V.resumen(), /gastados · dólar cripto de Belo \$1\.758 si comprás</);
  st.cotizaciones = [cot("2026-11-14", 173700)];
  assert.equal(ver(), "Dólar en Belo $1.737 si comprás, $1.758 · del 14/11 ›", "sin internet, el último, con su fecha");
  st.cotizaciones = [cot(hoy)];
  assert.equal(ver(), "Dólar en Belo $1.758 si comprás ›");
  st.cfg.dolar.fuente = "manual"; st.cfg.dolar.manual = 170000;
  assert.equal(ver(), "Dólar en Belo $1.700 ›");
  st.cfg.dolar.fuente = "dolarapi"; st.cotizaciones = []; st.cfg.dolar.manual = 0;
  assert.equal(ver(), "Dólar en Belo sin precio todavía ›");
});

test("en Mis platas los pesos se tocan como cualquier otra, con el mismo número que en Inicio", async () => {
  const { crearVistasPlatas } = await import("../src/ui/platas.js");
  const st = estado(), V = crearVistas(st, hoy), VPL = crearVistasPlatas(st, hoy, V);
  st.movs = []; st.cfg.precios = {}; st.cfg.vistaPlata = "pesos";
  st.cfg.platas = { items: [{ id: "u", tipo: "usdt", nombre: "USDT", moneda: "USD", monto: 20553, donde: "belo", color: 1, fecha: hoy }], respaldo: "u" };
  const fila = () => VPL.platas().match(/<button class="plata-nombre rowb" data-act="corregirPlata">.*?<\/button>/s)?.[0] || "";
  assert.match(fila(), /Pesos.*Tocá para poner cuántos tenés/s, "sin nada cargado también se puede");
  st.cfg.saldo = { monto: 90000000, ts: 5, fecha: hoy, listo: true, vistas: 16315852 };
  st.metas = [{ id: "a", nombre: "Viaje", moneda: "ARS", objetivo: 0, ahorrado: 16315852, ts: 1 }];
  assert.ok(fila().includes("$736.841,48, sin lo de tus metas · baja y sube"), fila());
  assert.ok(V.inicio().includes(">$736.841,48</span>"), "el mismo que en Inicio");
  assert.match(V.inicio(), /<button class="ver-res" data-act="corregirPlata"><span>Corregir mis pesos/);
  // Viniendo a corregir, eso va primero y con el campo abierto; por «Me entró plata» sigue primero lo que entró.
  const orden = () => { const h = V.cargarPlata(); return [h.indexOf('data-act="cargarIngreso"'), h.indexOf('data-act="plataMonto"'), h]; };
  let [entro, campo, h] = orden();
  assert.ok(entro > 0 && campo === -1 && h.includes("plata-sec") && h.includes("‹ Inicio"));
  st.plataDesde = "platas"; st.plataCorregir = true;
  [entro, campo, h] = orden();
  assert.ok(campo > 0 && campo < entro && !h.includes("plata-sec") && h.includes("‹ Mis platas") && h.includes("Mis pesos"));
  assert.ok(h.includes("contando lo que guardaste para tus metas"), "ese número lleva adentro lo de las metas");
  st.metas = []; assert.ok(!V.cargarPlata().includes("contando lo que guardaste") && fila().includes("$900.000 · baja y sube"));
  // Sin plata cargada el número sale de lo anotado: lo de las metas no está restado, así que no se dice.
  const cargada = st.cfg.saldo; delete st.cfg.saldo; st.metas = [{ id: "a", nombre: "Viaje", moneda: "ARS", objetivo: 0, ahorrado: 100, ts: 1 }];
  st.movs = [{ id: "i", tipo: "ingreso", monto: 5000000, detalle: "", categoria: "sueldo", medio: "", fecha: hoy, ts: 1, mod: 1 }];
  assert.ok(fila().includes("$50.000 · baja y sube"), fila());
  st.cfg.saldo = cargada; st.movs = [];
  st.cfg.ocultar = true; assert.ok(!VPL.platas().includes("$900.000"), "con los montos ocultos no se ve");
});
