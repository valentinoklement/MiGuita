// Mis dispositivos conectados: el celu y la compu (o dos celus) ven los mismos datos, sin cuenta ni mail.
// Un código de 16 letras es la única llave: de él salen la dirección en el servidor, el permiso y la clave de cifrado
// (con otra "sal" que los grupos, así un código nunca sirve para las dos cosas). El servidor guarda una caja cifrada.
//
// Cómo se juntan los cambios (de a tres): cada dispositivo recuerda la huella de cada dato tal como quedó en la última
// sincronización ("base"). Si solo cambió uno de los dos lados, gana ese cambio (también si fue borrar). Si cambiaron
// los dos, gana el más nuevo (mod o ts); los grupos se juntan registro por registro y lo aprendido, palabra por palabra.
// Para que «el más nuevo» sea cierto, todo lo que la persona cambia lleva mod (la app lo pone al guardar): metas, deudas, fijos,
// topes, tarjetas, compras, la plata cargada y las platas. Lo que no lo lleva (nombre, alias, dólar) se resuelve a favor del último
// dispositivo que sincroniza, salvo que ese lado tenga lo de fábrica y el otro no: lo de fábrica (lo que trae un dispositivo recién
// instalado) no tiene nada de la persona y nunca pisa lo que ella cambió.
// Las categorías y los medios se juntan uno por uno (por id), con la misma regla, y cada uno lleva mod desde que se edita: nunca se
// borran (solo se ocultan), así que no se pierde ninguno de los dos lados, con su nombre, sus palabras y su ícono. Uno de fábrica sin
// tocar que está en un solo lado falta a propósito en el otro (la migración no lo agregó porque la persona ya tenía uno igual): queda,
// pero oculto, así no aparece repetido y lo ya anotado en él conserva su nombre.
// Las platas también se juntan una por una: si cada dispositivo sumó la suya, quedan las dos.
import { LISTAS, VERSION, migrar } from "./migraciones.js";
import { fusionar, movimientosDeGrupo } from "./grupos.js";
import { RESPALDO } from "./categorias.js";
import { derivar, cerrarObjeto, abrirObjeto, pedir, nuevoCodigo } from "./sincro.js";

// Lo de la configuración que es de la persona (no de cada aparato: tema, PIN, avisos y demás quedan en cada uno).
export const CONFIG_COMPARTIDA = ["nombre", "alias", "categorias", "medios", "dolar", "aprendidas", "saldo", "platas", "metasOrden"];
const SAL = "MiGuita-mis-dispositivos-v1";
const MAX_DESCOMPRIMIDO = 20_000_000;

export const nuevoCodigoVinculo = () => nuevoCodigo(16);
export function leerCodigoVinculo(texto) {
  const s = String(texto ?? "").toUpperCase().replace(/^.*#V=/, "").replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-HJKMNP-TV-Z]{16}$/.test(s) ? s.replace(/(.{4})(?=.)/g, "$1-") : null;
}
export const derivarVinculo = (codigo) => derivar(codigo, SAL);

// Un grupo viaja entre mis dispositivos sin lo que cambia solo (versión, pendiente, error): solo su código.
const grupoParaViajar = (g) => { const { sync, ...resto } = g; return sync ? { ...resto, sync: { codigo: sync.codigo } } : resto; };

// Todos mis datos como un mapa "lista|id" → registro. Lo de ejemplo no viaja.
export function aplanar(d) {
  const m = new Map();
  for (const [lista, clave] of Object.entries(LISTAS))
    for (const x of d[lista] || []) {
      if (x == null || String(x[clave]).startsWith("ej_")) continue;
      m.set(lista + "|" + x[clave], lista === "grupos" ? grupoParaViajar(x) : x);
    }
  for (const k of CONFIG_COMPARTIDA) if (d.config?.[k] !== undefined) m.set("config|" + k, d.config[k]);
  return m;
}
export function armar(m) {
  const d = { schemaVersion: VERSION, config: {} };
  for (const l of Object.keys(LISTAS)) d[l] = [];
  for (const [k, v] of m) {
    const i = k.indexOf("|"), l = k.slice(0, i);
    if (l === "config") d.config[k.slice(i + 1)] = v; else if (d[l]) d[l].push(v);
  }
  return d;
}

// Huella corta de un registro (FNV-1a + largo): para saber si cambió sin guardar copias enteras.
export function huella(x) {
  const s = JSON.stringify(x);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36) + "." + s.length.toString(36);
}
// Las platas son un solo dato, pero llevan además una huella por cada una: así se sabe cuál cambió o se borró (ver juntarPlatas).
const itemsDe = (p) => (Array.isArray(p?.items) ? p.items : []).filter((x) => x && typeof x === "object" && typeof x.id === "string");
export const huellas = (m) => Object.fromEntries([...m].flatMap(([k, v]) => [[k, huella(v)], ...(k === "config|platas" ? itemsDe(v).map((x) => [k + "#" + x.id, huella(x)]) : [])]));
const iguales = (a, b) => { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]); };
const reciente = (x) => Number(x?.mod || x?.ts || 0);

// Lo de fábrica: la configuración de un dispositivo recién instalado. Se compara sin importar el orden de las claves.
let FABRICA = null;
const fabrica = () => (FABRICA ??= migrar({}).config);
const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((c) => [c, v[c]])) : v));
const deFabrica = (k, x) => { const f = fabrica()[k]; return f !== undefined && canon(f) === canon(x); };
// Entre dos valores sin hora (o con la misma), gana el de acá, salvo que el de acá sea de fábrica y el del otro lado no.
const empate = (l, r, intactoL, intactoR) => (intactoL && !intactoR ? r : l);

// Junta dos listas de categorías o de medios por id (l: la de acá; r: la del servidor). Si una está en los dos lados, gana la de mod
// más nuevo; en un empate, la que se cambió. Las de un solo lado se suman (antes de la de respaldo: «Otros» va última), salvo una de
// fábrica sin tocar cuando el otro lado es una lista de verdad: esa queda oculta. orden: de qué lado sale el orden ("l" o "r").
// «Sin tocar»: sin mod y como la de fábrica; las palabras pueden ser menos (una versión vieja traía menos palabras, y no por eso la
// persona la cambió).
// ocultar: cómo se llama la marca de oculto (las categorías usan «oculta»; los medios, «oculto»).
export function juntarPorId(l, r, { respaldo = null, fab = [], orden = "l", ocultar = "oculta" } = {}) {
  const valido = (x) => x && typeof x === "object" && typeof x.id === "string";
  const lista = (x) => (Array.isArray(x) ? x.filter(valido) : []);
  const Ls = lista(l), Rs = lista(r), deL = new Map(Ls.map((x) => [x.id, x])), deR = new Map(Rs.map((x) => [x.id, x]));
  const F = new Map((Array.isArray(fab) ? fab : []).map((x) => [x.id, x]));
  const intacto = (x) => {
    const f = F.get(x.id);
    if (x.mod || !f) return false;
    const { claves, ...resto } = x, { claves: fc, ...fr } = f;
    if (!Array.isArray(fc)) return canon(x) === canon(f);
    return canon(resto) === canon(fr) && Array.isArray(claves) && claves.every((k) => fc.includes(k));
  };
  const deVerdad = (xs) => xs.length > 0 && (!respaldo || xs.some((x) => x.id === respaldo));
  const elegir = (id) => {
    const x = deL.get(id), y = deR.get(id);
    if (x && y) return reciente(x) !== reciente(y) ? (reciente(y) > reciente(x) ? y : x) : empate(x, y, intacto(x), intacto(y));
    const solo = x || y;
    return intacto(solo) && deVerdad(x ? Rs : Ls) ? { ...solo, [ocultar]: true } : solo;
  };
  const [base, otra] = orden === "r" ? [Rs, Ls] : [Ls, Rs];
  const ids = [...new Set(base.map((x) => x.id))], faltan = [...new Set(otra.map((x) => x.id))].filter((id) => !deL.has(id) || !deR.has(id));
  const i = respaldo ? ids.indexOf(respaldo) : -1;
  const todos = i < 0 ? [...ids, ...faltan.filter((id) => !ids.includes(id))] : [...ids.slice(0, i), ...faltan.filter((id) => !ids.includes(id)), ...ids.slice(i)];
  return todos.map(elegir);
}
const objeto = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
function juntarCategorias(l, r, orden) {
  const fab = fabrica().categorias;
  return { ...objeto(r), ...objeto(l),
    gasto: juntarPorId(l?.gasto, r?.gasto, { respaldo: RESPALDO.gasto, fab: fab.gasto, orden }),
    ingreso: juntarPorId(l?.ingreso, r?.ingreso, { respaldo: RESPALDO.ingreso, fab: fab.ingreso, orden }) };
}

// Cuándo tocó la persona esa plata a mano por última vez (0 si nunca): escribió cuánto hay (desde), o usó «Sumar» o una meta en dólares (mano).
const aMano = (y) => Math.max(y?.mano || 0, y?.desde || 0);
// Las platas de los dos lados, una por una y con la regla de siempre (b: huellas de la última vez). El orden y cuáles se ven quedan como en el lado
// que gana: el de cambio más nuevo. De una que está en un solo lado y no estaba antes (o no se sabe), siempre se supone que es nueva y queda.
function juntarPlatas(l, r, b, ganaL = reciente(l) >= reciente(r)) {
  const [g, o] = ganaL ? [l, r] : [r, l], deG = new Map(itemsDe(g).map((x) => [x.id, x])), deO = new Map(itemsDe(o).map((x) => [x.id, x]));
  const elegir = (id) => {
    const x = deG.get(id), y = deO.get(id), antes = b["config|platas#" + id];
    // Si la cambiaron los dos, queda la que la persona tocó a mano más tarde (escribió cuánto hay, «Sumar», una meta en dólares): eso no
    // se pisa con una cuenta que el otro dispositivo hizo solo, aunque esa cuenta sea más nueva. Lo demás lo acomoda ponerDeAcuerdo.
    if (x && y) return huella(x) === antes ? y : antes !== undefined && huella(y) !== antes && aMano(y) > aMano(x) ? y : x;
    return antes !== undefined && huella(x || y) === antes ? null : x || y; // no cambió y falta del otro lado: allá se borró
  };
  return { ...g, items: [...new Set([...deG.keys(), ...deO.keys()])].map(elegir).filter(Boolean) };
}
// Lo que un movimiento movió en una plata por estar anotado en su moneda (ver logic/respaldo.js): más si entró (aPlata), menos si salió (dePlata).
const movioEn = (m, id) => (m?.aPlata?.id === id && Number.isFinite(m.aPlata.n) ? m.aPlata.n : 0) - (m?.dePlata?.id === id && Number.isFinite(m.dePlata.n) ? m.dePlata.n : 0);
// Una plata y el número de pesos se juntan cada uno por su lado (juntarPlatas, y el más nuevo), pero hay cosas que los mueven de a dos o
// que dependen de lo que anotó cada dispositivo. Después de juntar, cada plata que alguno cambió se pone de acuerdo con lo demás.
// Solo con lo que se sabe que cambió un lado desde la última vez (huellas).
//   1. Lo que salió porque no alcanzaban los pesos (cub) va de a dos: baja la plata y sube el número de pesos (saldo). Por eso la plata
//      tiene que ser la del lado del que quedó ese número: si quedó de un lado y la plata del otro, se toma el monto de ese lado. Lo que
//      pasó el otro se acomoda solo: sus gastos están y sus pesos no, así que los pesos quedan abajo y vuelve a salir (cubrir, respaldo.js).
//   2. Lo anotado en la moneda de esa plata («cena 15 usdt» en el celu sin señal, mientras en la compu se anotaba otra cosa): lo que
//      anotó el otro lado entra o sale también acá. Así no se pierde ninguna de las dos restas.
// Lo que alguien escribió a mano en la plata (cuánto hay: desde; «Sumar», metas en dólares: mano) sigue siendo «gana lo más nuevo»: si es
// más nuevo de este lado, queda esta plata, y lo que cada uno pasó a pesos se corrige con lo anotado en sus gastos (cub), que es menos exacto.
// Probado con miles de usos al azar en dos y tres dispositivos (tests/vinculo.test.mjs): sin tocar la plata a mano, no se pierde nada.
function ponerDeAcuerdo(M, L, R, B) {
  const l = L.get("config|platas"), r = R.get("config|platas"), v = M.get("config|platas");
  if (!l || !r || !Array.isArray(v?.items)) return;
  const deL = new Map(itemsDe(l).map((x) => [x.id, x])), deR = new Map(itemsDe(r).map((x) => [x.id, x]));
  const movs = [...new Set([...L.keys(), ...R.keys()])].filter((k) => k.startsWith("movs|"));
  // De qué lado quedó el número de pesos (null si es el mismo en los dos, o si no hay).
  const sl = L.get("config|saldo"), sr = R.get("config|saldo"), sm = M.get("config|saldo");
  const ladoSaldo = !sm || (sl !== undefined && sr !== undefined && huella(sl) === huella(sr)) ? null : sm === sl ? L : sm === sr ? R : null;
  let cambio = false;
  const items = v.items.map((x) => {
    const xl = deL.get(x?.id), xr = deR.get(x?.id), antes = B["config|platas#" + x?.id];
    // Sin saber cómo estaba la última vez no se puede saber qué hizo cada lado: queda como salió de juntar. Si ninguno la tocó, tampoco hay
    // nada que hacer. (Que hayan quedado iguales no alcanza: los dos pueden haber gastado lo mismo.)
    if (!xl || !xr || x.cosas || !Number.isFinite(x.monto) || antes === undefined || (huella(xl) === antes && huella(xr) === antes)) return x;
    const [P, Q] = x === xl ? [L, R] : x === xr ? [R, L] : [null, null];
    if (!P) return x;
    const xq = x === xl ? xr : xl;
    // El número de pesos quedó del otro lado. La cuenta parte entonces de la plata de ese lado, que es la que va con ese número, salvo
    // que de este la persona haya tocado la plata a mano después (ahí manda lo que escribió, y lo que pasó cada uno se corrige con sus sellos).
    const cruzado = ladoSaldo === Q, sigue = cruzado && !(aMano(x) > aMano(xq));
    const [base, A, Z] = sigue ? [xq, Q, P] : [x, P, Q]; // base: de dónde sale el número; A: su lado; Z: el otro, del que se rehace lo anotado
    const desde = base.desde || 0, sirve = (...sellos) => Math.max(0, ...sellos.map((s) => s?.t || 0)) > desde;
    const paso = (m) => (m?.cub?.id === x.id && Number.isFinite(m.cub.n) && (m.cub.t || 0) > Math.max(desde, sm?.ts || 0) ? m.cub.n : 0);
    let delta = 0;
    for (const k of movs) {
      const a = A.get(k), z = Z.get(k), ha = a === undefined ? undefined : huella(a), hz = z === undefined ? undefined : huella(z);
      if (ha === hz) continue;
      if (ha === B[k]) {
        // Lo cambió solo el otro lado (de este está como la última vez, o no está y tampoco estaba): lo que anotó en esta moneda.
        if (sirve(z?.aPlata, z?.dePlata, a?.aPlata, a?.dePlata)) delta += movioEn(z, x.id) - movioEn(a, x.id);
        if (cruzado && !sigue) delta -= paso(z) - paso(a); // y lo que pasó a pesos, que está en el número de pesos y no en esta plata
      } else if (hz === B[k]) {
        if (cruzado && !sigue) delta += paso(a) - paso(z); // lo cambió solo este lado: lo que pasó no está en ese número de pesos, vuelve
      } else {
        // Lo cambiaron los dos (uno le corrigió el monto y el otro la categoría, o uno lo borró): quedó uno solo, el más nuevo. La plata
        // de este lado tiene adentro lo que movía su versión; tiene que tener lo que mueve la que quedó.
        const m = M.get(k);
        if (sirve(m?.aPlata, m?.dePlata, a?.aPlata, a?.dePlata)) delta += movioEn(m, x.id) - movioEn(a, x.id);
      }
    }
    const monto = Math.max(0, base.monto + delta);
    if (monto === x.monto) return x;
    cambio = true;
    return { ...x, monto, ...(sigue && base.desde !== undefined && { desde: base.desde }) };
  });
  if (cambio) M.set("config|platas", { ...v, items });
}
// Al restaurar una copia estando conectado, de cada plata manda la copia. Pero lo que se anotó después de esa copia sigue estando (lo que no
// está en la copia no se borra), y si entró o salió de una plata, el monto de la copia no lo tiene: se rehace encima, así la plata sigue
// coincidiendo con los movimientos que quedan.
function sobreLaCopia(M, L, R) {
  const l = L.get("config|platas"), v = M.get("config|platas");
  if (!l || !Array.isArray(v?.items)) return;
  const deL = new Map(itemsDe(l).map((x) => [x.id, x]));
  const despues = [...R.keys()].filter((k) => k.startsWith("movs|") && !L.has(k) && M.has(k)).map((k) => M.get(k));
  if (!despues.length) return;
  let cambio = false;
  const items = v.items.map((x) => {
    if (!x || x !== deL.get(x.id) || x.cosas || !Number.isFinite(x.monto)) return x; // solo las que vienen de la copia
    const delta = despues.reduce((a, m) => a + (Math.max(m?.aPlata?.t || 0, m?.dePlata?.t || 0) > (x.desde || 0) ? movioEn(m, x.id) : 0), 0);
    if (!delta) return x;
    cambio = true;
    return { ...x, monto: Math.max(0, x.monto + delta) };
  });
  if (cambio) M.set("config|platas", { ...v, items });
}
// Una versión vieja guarda las platas sin lo que no conoce: qué monedas o acciones hay y cuántas (cosas), en qué app (donde) y de qué mercado.
// La de ahora nunca guarda una cripto sin monedas ni un USDT sin «donde» (aunque sea vacío): si falta, lo borró una vieja, y se toma del otro lado.
// Lo demás (nombre, monto) queda como lo cambió. Una plata que se borró no vuelve, y una que cambió de tipo es otra.
function recuperarCosas(v, l, r) {
  if (!Array.isArray(v?.items)) return v;
  const lados = [l, r].map((p) => new Map(itemsDe(p).map((x) => [x.id, x])));
  const falta = (x) => (x?.tipo === "cripto" || x?.tipo === "acc" ? !x.cosas?.length : (x?.tipo === "usdt" || x?.tipo === "usdc") && x.donde === undefined);
  let cambio = false;
  const items = v.items.map((x) => {
    const de = falta(x) && lados.map((m) => m.get(x.id)).find((y) => y && y.tipo === x.tipo && !falta(y));
    if (!de) return x;
    cambio = true;
    return { ...x, ...(de.cosas && { cosas: de.cosas }), ...(de.donde !== undefined && { donde: de.donde }), ...(de.mercado !== undefined && { mercado: de.mercado }) };
  });
  return cambio ? { ...v, items } : v;
}
// Una versión vieja no sabe que un grupo en dólares puede mover la plata, y borra esos movimientos cada vez que el grupo cambia. Vuelven los que el
// grupo dice que siguen siendo de esta persona. Solo se mira cuando uno de los dos lados viene de una vieja: si no, los borró ella a mano.
function recuperarDeGrupos(M, L, R) {
  for (const g of [...M].filter(([k, x]) => k.startsWith("grupos|") && x.moneda === "USD").map(([, x]) => x)) {
    const suyos = ["movs|gx_" + g.id + "_", "movs|gp_" + g.id + "_"];
    const faltan = new Map([...R, ...L].filter(([k]) => !M.has(k) && suyos.some((p) => k.startsWith(p))));
    if (!faltan.size) continue;
    const { quitar } = movimientosDeGrupo(g, [...faltan.values()]);
    for (const [k, m] of faltan) if (!quitar.includes(m.id)) M.set(k, m);
  }
}

// Restaurar una copia estando conectado: lo que trae la copia vale en todos los dispositivos, aunque los otros tengan algo más nuevo, y lo que
// tienen los otros y no está en la copia no se borra (ver «copia» en juntar). Antes se juntaba como siempre: lo restaurado parecía borrado o viejo
// y desaparecía a los dos segundos. actual: la conexión de este dispositivo; deCopia: la que venía en la copia; conDatos: si acá ya había algo.
// En un celu nuevo sigue la conexión de la copia. Si la persona se había desconectado, restaurar no la vuelve a conectar.
export function vinculoAlRestaurar(actual, deCopia, conDatos) {
  if (actual?.codigo) return { codigo: actual.codigo, v: 0, base: {}, copia: true };
  return (!conDatos && deCopia) || undefined;
}

// Junta lo de acá (L) con lo del servidor (R), sabiendo cómo estaban la última vez (B: huellas).
// copia: lo de acá se acaba de restaurar de una copia (ver vinculoAlRestaurar). deVieja: uno de los dos lados viene de una versión vieja.
export function juntar(L, R, B, { copia = false, deVieja = false } = {}) {
  const M = new Map();
  // Sin huellas de antes, este dispositivo recién se conecta: las categorías y los medios quedan en el orden del que ya se usaba.
  const orden = Object.keys(B).length ? "l" : "r";
  const copiaManda = (k) => copia && !k.startsWith("grupos|") && !["config|aprendidas", "config|categorias", "config|medios"].includes(k); // esos se suman
  for (const k of new Set([...L.keys(), ...R.keys(), ...Object.keys(B)])) {
    const l = L.get(k), r = R.get(k), b = B[k];
    const hl = l === undefined ? undefined : huella(l), hr = r === undefined ? undefined : huella(r);
    let v;
    if (hl === hr) v = l;
    else if (copiaManda(k)) v = l === undefined ? r : k === "config|platas" && r ? juntarPlatas(l, r, {}, true) : l;
    else if (hl === b) v = r;              // solo cambió el otro (o lo borró)
    else if (hr === b) v = l;              // solo cambié yo (o lo borré)
    else if (l === undefined) v = r;       // yo lo borré y el otro lo cambió: queda el cambio
    else if (r === undefined) v = l;
    else if (k.startsWith("grupos|")) v = fusionar(l, r);
    else if (k === "config|aprendidas") v = { ...r, ...l };  // lo que enseñó cada dispositivo se suma; lo olvidado queda como "" y no vuelve
    else if (k === "config|categorias") v = juntarCategorias(l, r, orden);
    else if (k === "config|medios") v = juntarPorId(l, r, { fab: fabrica().medios, orden, ocultar: "oculto" });
    else if (k === "config|platas") v = juntarPlatas(l, r, B);
    else if (reciente(r) !== reciente(l)) v = reciente(r) > reciente(l) ? r : l;
    else if (k.startsWith("config|")) v = empate(l, r, deFabrica(k.slice(7), l), deFabrica(k.slice(7), r));
    else v = l;
    if (k === "config|platas") v = recuperarCosas(v, l, r);
    if (v !== undefined) M.set(k, v);
  }
  if (deVieja) recuperarDeGrupos(M, L, R);
  if (copia) sobreLaCopia(M, L, R); else ponerDeAcuerdo(M, L, R, B);
  return M;
}

// Deja iguales este dispositivo y el servidor. local: mis datos (como base.leerEstado()); base: huellas de la última vez;
// vAntes: la versión de la caja la última vez. Devuelve { M (mapa juntado), v, base (huellas nuevas) }. Si otro guardó justo en el
// medio (409), vuelve a juntar. copia y deVieja: ver juntar.
export async function sincronizarDatos(d, local, base, ir, vAntes = 0, { copia = false, deVieja = false } = {}) {
  let L = aplanar(local), B = base || {};
  let r = await pedir(d, "GET", null, ir);
  // La versión de una caja solo sube: si es menor que la última vez, la caja venció y otro dispositivo la volvió a crear con lo
  // suyo. Las huellas de antes ya no sirven (lo que falta no es que «el otro lo borró»): se junta como la primera vez.
  if (r.datos && vAntes && r.v < vAntes) B = {};
  for (let i = 0; i < 5; i++) {
    if (r.estado !== 200 && r.estado !== 404 && r.estado !== 409) throw new Error("servidor " + r.estado);
    let R = new Map(), v = 0, cajaVieja = false;
    if (r.datos) {
      const obj = await abrirObjeto(r.datos, d.clave, MAX_DESCOMPRIMIDO);
      if (obj.schemaVersion > VERSION) throw new Error("version");
      R = aplanar(migrar(obj));
      v = r.v;
      cajaVieja = obj.schemaVersion !== VERSION;
    }
    // Si en el servidor no hay nada (la caja venció después de 400 días sin cambios, o se borró), no es que «el otro borró todo»:
    // se junta como la primera vez y lo de acá vuelve a subir entero.
    const M = juntar(L, R, r.datos ? B : {}, { copia, deVieja: deVieja || cajaVieja }), hM = huellas(M);
    // La caja que dejó una versión vieja se vuelve a guardar aunque diga lo mismo: con el número nuevo, un dispositivo sin actualizar ya no la pisa.
    if (r.datos && !cajaVieja && iguales(hM, huellas(R))) return { M, v, base: hM };
    const s = await pedir(d, "PUT", { v, datos: await cerrarObjeto(armar(M), d.clave) }, ir);
    if (s.estado === 200) return { M, v: s.v, base: hM };
    if (s.estado !== 409) throw new Error("servidor " + s.estado);
    // Otro guardó en el medio: lo mío ya incluye lo que había antes; se junta de nuevo con lo nuevo.
    L = M; B = huellas(R); r = s; copia = false;
  }
  throw new Error("demasiados cambios a la vez");
}
