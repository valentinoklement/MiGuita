// Comprimir y descomprimir, también como en un iPhone. Safari no deja recorrer un flujo con «for await» y los iPhone viejos no traen
// compresor: por eso Grupos y «Usar en otro dispositivo» no andaban ahí. Acá se prueba el descompresor propio contra el del sistema,
// y los grupos y las cajas cifradas con esas dos faltas puestas a propósito.
import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { readFileSync, readdirSync } from "node:fs";
import { comprimir, descomprimir, inflar, sinComprimir } from "../src/logic/comprimir.js";
import { codificar, decodificar } from "../src/logic/grupos.js";
import { derivar, cerrar, abrir, cerrarObjeto, abrirObjeto } from "../src/logic/sincro.js";

function azar(semilla) { let s = semilla >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
const texto = (n, r) => new TextEncoder().encode(Array.from({ length: n }, () => ["gasto", "ingreso", "{\"id\":\"", "súper", "12345", "\",\"monto\":", "ñandú", " ", "Juan", "0"][Math.floor(r() * 10)]).join(""));
const ruido = (n, r) => Uint8Array.from({ length: n }, () => Math.floor(r() * 256));
const repetido = (n, r) => { const a = new Uint8Array(n), paso = 1 + Math.floor(r() * 40); for (let i = 0; i < n; i++) a[i] = i < paso ? Math.floor(r() * 256) : a[i - paso]; return a; };
const nativo = async (u8, C) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new C("deflate-raw"))).arrayBuffer());

// Como en un iPhone: sin «for await» sobre un flujo y, si se pide, sin compresor.
async function comoEnIphone(viejo, hacer) {
  const it = Object.getOwnPropertyDescriptor(ReadableStream.prototype, Symbol.asyncIterator), vals = Object.getOwnPropertyDescriptor(ReadableStream.prototype, "values");
  const C = globalThis.CompressionStream, D = globalThis.DecompressionStream;
  delete ReadableStream.prototype[Symbol.asyncIterator]; delete ReadableStream.prototype.values;
  if (viejo) { globalThis.CompressionStream = undefined; globalThis.DecompressionStream = undefined; }
  try { return await hacer(); } finally {
    Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, it); if (vals) Object.defineProperty(ReadableStream.prototype, "values", vals);
    globalThis.CompressionStream = C; globalThis.DecompressionStream = D;
  }
}

test("el descompresor propio da lo mismo que el del sistema, con todo tipo de datos y de compresión", async () => {
  let casos = 0;
  for (let semilla = 1; semilla <= 60; semilla++) {
    const r = azar(semilla), n = [0, 1, 2, 300, 5000, 70000, 200000][semilla % 7] + Math.floor(r() * 50);
    for (const datos of [texto(Math.ceil(n / 6), r), ruido(n, r), repetido(n, r), new Uint8Array(n)]) {
      const maneras = [await nativo(datos, CompressionStream), sinComprimir(datos),
        ...[0, 1, 6, 9].map((level) => new Uint8Array(zlib.deflateRawSync(datos, { level }))),
        new Uint8Array(zlib.deflateRawSync(datos, { strategy: zlib.constants.Z_FIXED })), new Uint8Array(zlib.deflateRawSync(datos, { strategy: zlib.constants.Z_HUFFMAN_ONLY })),
        new Uint8Array(zlib.deflateRawSync(datos, { level: 9, memLevel: 1, windowBits: 9 }))];
      for (const z of maneras) { assert.deepEqual(inflar(z), datos, "semilla " + semilla + ", " + datos.length + " bytes"); casos++; }
      // Y lo guardado a mano lo lee el del sistema: así un iPhone viejo y cualquier otro celu se entienden.
      assert.deepEqual(await nativo(sinComprimir(datos), DecompressionStream), datos);
    }
  }
  assert.ok(casos > 2000);
});

test("datos rotos o demasiado grandes: avisa, no se cuelga ni llena la memoria", async () => {
  const r = azar(7), datos = texto(4000, r), z = new Uint8Array(zlib.deflateRawSync(datos));
  assert.throws(() => inflar(z, datos.length - 1), /demasiado grande/);
  assert.deepEqual(inflar(z, datos.length), datos);
  assert.throws(() => inflar(z.subarray(0, z.length - 3)), /cortados|rotos/);
  assert.throws(() => inflar(Uint8Array.of(7)), /rotos|cortados/, "un tipo de bloque que no existe");
  assert.throws(() => inflar(Uint8Array.of(1, 5, 0, 0, 0)), /rotos/, "largo y complemento que no coinciden");
  // Una bomba: 50 MB de ceros que comprimidos son unos pocos KB.
  const bomba = new Uint8Array(zlib.deflateRawSync(new Uint8Array(50_000_000)));
  assert.throws(() => inflar(bomba, 2_000_000), /demasiado grande/);
  await assert.rejects(() => descomprimir(bomba, 2_000_000), /demasiado grande/);
  // Basura al azar: o da error o da algo, pero termina.
  let errores = 0;
  for (let i = 0; i < 400; i++) { try { inflar(ruido(1 + Math.floor(r() * 300), r), 1_000_000); } catch (e) { assert.ok(e instanceof Error); errores++; } }
  assert.ok(errores > 300);
});

test("ida y vuelta en un navegador normal, en un iPhone y en un iPhone viejo, y entre ellos", async () => {
  const r = azar(11), datos = texto(30000, r);
  const normal = await comprimir(datos);
  const iphone = await comoEnIphone(false, () => comprimir(datos)), viejo = await comoEnIphone(true, () => comprimir(datos));
  assert.ok(normal.length < datos.length / 2, "comprime");
  assert.equal(viejo.length, datos.length + 5 * Math.ceil(datos.length / 65535), "el iPhone viejo guarda sin comprimir");
  for (const z of [normal, iphone, viejo]) {
    assert.deepEqual(await descomprimir(z), datos);
    assert.deepEqual(await comoEnIphone(false, () => descomprimir(z, 1_000_000)), datos);
    assert.deepEqual(await comoEnIphone(true, () => descomprimir(z, 1_000_000)), datos);
  }
});

const GRUPO = { id: "g1", nombre: "Asado de los jueves", moneda: "ARS", ts: 5, miembros: [{ id: "a", nombre: "Ana", ts: 1 }, { id: "b", nombre: "Beto", ts: 1 }],
  gastos: Array.from({ length: 40 }, (_, i) => ({ id: "x" + i, t: "Compra " + i, m: 1000 + i, p: i % 2 ? "a" : "b", a: ["a", "b"], sp: "eq", ts: 10 + i })), pagos: [] };

test("un grupo: el código que arma un iPhone lo lee cualquiera, y al revés", async () => {
  const normal = await codificar(GRUPO), iphone = await comoEnIphone(false, () => codificar(GRUPO)), viejo = await comoEnIphone(true, () => codificar(GRUPO));
  assert.match(normal, /^G3:/); assert.match(iphone, /^G3:/); assert.match(viejo, /^G1:/);
  for (const codigo of [normal, iphone, viejo]) for (const donde of [(f) => f(), (f) => comoEnIphone(false, f), (f) => comoEnIphone(true, f)]) {
    const g = await donde(() => decodificar("Sumate: " + codigo + " dale"));
    assert.equal(g.nombre, GRUPO.nombre); assert.equal(g.gastos.length, 40);
  }
});

test("un grupo conectado y «Usar en otro dispositivo»: la caja que cierra un iPhone la abre cualquiera, y al revés", async () => {
  const { clave } = await derivar("ABCD-EFGH-JKMN");
  const datos = { movs: Array.from({ length: 300 }, (_, i) => ({ id: "m" + i, tipo: "gasto", monto: 1000 * i, detalle: "Súper ñandú " + i })), config: { nombre: "Ana" } };
  const cajas = [await cerrarObjeto(datos, clave), await comoEnIphone(false, () => cerrarObjeto(datos, clave)), await comoEnIphone(true, () => cerrarObjeto(datos, clave))];
  for (const caja of cajas) for (const donde of [(f) => f(), (f) => comoEnIphone(false, f), (f) => comoEnIphone(true, f)])
    assert.deepEqual(await donde(() => abrirObjeto(caja, clave)), datos);
  const deGrupo = await comoEnIphone(false, () => cerrar(GRUPO, clave));
  assert.equal((await abrir(deGrupo, clave)).gastos.length, 40);
  assert.equal((await comoEnIphone(true, () => abrir(deGrupo, clave))).nombre, GRUPO.nombre);
  // Lo que llega de afuera no puede llenar la memoria: una caja enorme se rechaza en los tres.
  const enorme = await cerrarObjeto({ x: "a".repeat(3_000_000) }, clave);
  for (const donde of [(f) => f(), (f) => comoEnIphone(false, f), (f) => comoEnIphone(true, f)]) await assert.rejects(() => donde(() => abrirObjeto(enorme, clave)), /demasiado grande/);
});

test("alarma: nada en la app recorre un flujo con «for await» (en un iPhone no anda) ni usa el compresor por su cuenta", () => {
  for (const carpeta of ["logic", "ui", "data", "art"]) for (const archivo of readdirSync(new URL("../src/" + carpeta, import.meta.url))) {
    if (!archivo.endsWith(".js")) continue;
    const t = readFileSync(new URL("../src/" + carpeta + "/" + archivo, import.meta.url), "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n"); // sin los comentarios
    assert.doesNotMatch(t, /for\s+await/, carpeta + "/" + archivo + " usa «for await»: en Safari no se puede recorrer así un flujo. Usá getReader() (ver comprimir.js).");
    if (archivo !== "comprimir.js") assert.doesNotMatch(t, /new (De)?[Cc]ompressionStream/, carpeta + "/" + archivo + " comprime por su cuenta: usá comprimir() y descomprimir(), que andan en todos los celus.");
  }
});
