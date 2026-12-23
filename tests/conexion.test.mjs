// Mis dispositivos, con la conexión de verdad (ui/conexion.js) y un servidor de mentira: lo que pasa si se anota algo justo mientras
// este dispositivo se está juntando con el otro. Nada sale a internet: fetch se reemplaza antes de cargar nada.
import { test } from "node:test";
import assert from "node:assert/strict";

const cajas = new Map();
let enViaje = null; // lo que la persona hace mientras el pedido está viajando
globalThis.fetch = async (url, op = {}) => {
  if (!String(url).includes("/g/")) throw new Error("pedido inesperado: " + url);
  const id = String(url).split("/g/")[1], token = op.headers.Authorization.slice(7), c = cajas.get(id);
  const resp = (estado, cuerpo) => ({ status: estado, ok: estado === 200, json: async () => cuerpo });
  if (op.method === "GET") { const r = c ? resp(200, { v: c.v, datos: c.datos }) : resp(404, {}); if (enViaje) { const f = enViaje; enViaje = null; f(); } return r; }
  const b = JSON.parse(op.body), actual = c ? c.v : 0;
  if (b.v !== actual) return resp(409, { v: actual, datos: c?.datos ?? null });
  cajas.set(id, { token, v: actual + 1, datos: b.datos });
  return resp(200, { v: actual + 1 });
};
globalThis.WebSocket = class { constructor() { throw new Error("sin red en esta prueba"); } };
const { crearConexion } = await import("../src/ui/conexion.js");
const Vn = await import("../src/logic/vinculo.js"), R = await import("../src/logic/respaldo.js"), P = await import("../src/logic/platas.js");
const { VERSION } = await import("../src/logic/migraciones.js");

const HOY = "2026-12-22", DOLAR = 150000, PRECIOS = { "c|usdt|": { v: 150000, m: "ARS", de: "", f: HOY, t: 1 } };
let T = 1_800_000_000_000;
// Un dispositivo: su estado y lo mismo que hace app.js al anotar «cena 15 usdt» (guardarMov → acomodar → ponerPlatas con su hora).
function aparato(codigo, platas) {
  const st = { movs: [], dias: [], presupuestos: [], metas: [], deudas: [], fijos: [], grupos: [], cotizaciones: [], tarjetas: [], compras: [], cfg: { vinculo: { codigo, v: 0, base: {} } } };
  if (platas) st.cfg.platas = platas;
  const base = { leerEstado: () => ({ schemaVersion: VERSION, movs: st.movs, dias: st.dias, presupuestos: st.presupuestos, metas: st.metas, deudas: st.deudas, fijos: st.fijos, grupos: st.grupos, cotizaciones: st.cotizaciones, tarjetas: st.tarjetas, compras: st.compras, config: st.cfg }) };
  const ponerItem = (lista, obj) => { const i = st[lista].findIndex((x) => x.id === obj.id); if (i >= 0) st[lista][i] = obj; else st[lista].push(obj); };
  const quitarItem = (lista, id) => { st[lista] = st[lista].filter((x) => x.id !== id); };
  const con = crearConexion({ st, base, listasPlan: [], ponerConfig: (k, v) => { st.cfg[k] = v; }, quitarConfig: (k) => { delete st.cfg[k]; }, ponerDia: () => {}, ponerItem, quitarItem,
    quitarMov: (id) => quitarItem("movs", id), guardarGrupo: () => {}, sincronizarGrupo: () => {}, mostrarAviso: () => {}, dibujar: () => {}, alLlegar: () => {} });
  const usdt = (id, n) => {
    T += 1000;
    const mov = { id, tipo: "gasto", monto: n * 1500, detalle: id, categoria: "otros", medio: "", fecha: HOY, ts: T, mod: T, usd: { monto: n, valor: DOLAR, fecha: HOY, tipo: "blue", en: "usdt" } };
    const r = R.acomodar({ saldo: st.cfg.saldo, platas: st.cfg.platas, movs: st.movs, metas: st.metas, dolar: DOLAR, precios: PRECIOS, hoy: HOY, solo: false }, null, mov, T);
    if (r.platas !== st.cfg.platas) st.cfg.platas = { ...r.platas, mod: T };
    st.movs.push(mov);
  };
  return { st, con, usdt, usdtQueda: () => P.limpiar(st.cfg.platas).items.find((x) => x.id === "p_usdt")?.monto };
}

test("anotar algo justo mientras el dispositivo se está juntando no pisa lo que anotó el otro", async () => {
  const codigo = Vn.nuevoCodigoVinculo();
  const celu = aparato(codigo, { items: [{ id: "p_usdt", tipo: "usdt", nombre: "USDT", moneda: "USD", monto: 10000, color: 1, fecha: HOY, donde: "" }], orden: ["total", "pesos", "p_usdt"], ocultas: [], mod: 1 });
  const compu = aparato(codigo);
  await celu.con.sincronizarVinculo(); await compu.con.sincronizarVinculo();
  assert.equal(compu.usdtQueda(), 10000, "los dos arrancan con 100 USDT");
  // En el celu: cena 15 y taxi 10, y se junta.
  celu.usdt("cena", 1500); celu.usdt("taxi", 1000);
  await celu.con.sincronizarVinculo();
  // La compu se abre y empieza a juntarse; mientras el pedido viaja, la persona anota «café 5 usdt» ahí.
  enViaje = () => compu.usdt("cafe", 500);
  await compu.con.sincronizarVinculo();
  assert.equal(compu.st.movs.some((m) => m.id === "cafe"), true);
  // Unas vueltas más (la app vuelve a juntarse sola enseguida): los dos tienen las tres cosas y salieron los 30.
  for (let i = 0; i < 4; i++) { await compu.con.sincronizarVinculo(); await celu.con.sincronizarVinculo(); }
  for (const d of [celu, compu]) {
    assert.deepEqual(d.st.movs.map((m) => m.id).sort(), ["cafe", "cena", "taxi"]);
    assert.equal(d.usdtQueda(), 10000 - 1500 - 1000 - 500, "100 − 15 − 10 − 5: antes quedaban 95, se perdía lo del celu");
    assert.equal(d.st.cfg.vinculo.error, undefined);
  }
});
