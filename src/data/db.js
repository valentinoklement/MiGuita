// Guardado en el celu con IndexedDB. Si el navegador no lo deja (modo privado de algunos navegadores),
// trabaja en memoria y avisa: los datos se pierden al cerrar.
//
// Dos modos:
// - Sin PIN: una tienda por cada lista de LISTAS, más "config" (clave k, valor v; incluye schemaVersion).
// - Con PIN: todo va junto y cifrado en la tienda "cofre" (un solo registro "datos"). Sin cifrar quedan solo
//   "seguridad" (la clave de datos envuelta con el PIN, intentos y preferencias de bloqueo) y "temaBloqueo".
//
// Varias ventanas en el mismo aparato (la app instalada y una pestaña, por ejemplo): cada una tiene los datos en memoria, y una que quedó
// atrás podía pisar lo de la otra, o borrar todo si en la otra se sacaba el PIN. Dos marcas en "config" lo cuidan:
// - "turno": cambia al abrir con el PIN, al ponerlo o sacarlo y al restaurar una copia. Toda escritura mira primero, en la misma transacción, si
//   el turno sigue siendo el que conoce; si no, no escribe nada y la ventana se vuelve a abrir. Con PIN, entonces, escribe una sola a la vez.
// - "cambio": quién guardó por última vez algo de la persona (sin PIN). Al volver a una ventana, si guardó otra, se vuelve a abrir (ver atrasada).
import { migrar, LISTAS } from "../logic/migraciones.js";
import { CONFIG_COMPARTIDA } from "../logic/vinculo.js";
import * as C from "../logic/cifrado.js";

const NOMBRE = "miguita";
const VERSION_IDB = 5; // subirla cuando se agrega una tienda nueva
const TIENDAS = { ...LISTAS, config: "k", cofre: "k" };
const RESERVADAS = ["seguridad", "temaBloqueo", "schemaVersion", "turno", "cambio"]; // claves de config que no son de la persona
const marcaNueva = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
// Lo que otra ventana necesita volver a leer. Las cotizaciones, los precios y lo de cada aparato (tema, avisos) cambian solos y no hacen falta.
const deLaPersona = (tienda, k) => (tienda === "config" ? CONFIG_COMPARTIDA.includes(k) : tienda !== "cotizaciones");

const prom = (req) => new Promise((ok, mal) => { req.onsuccess = () => ok(req.result); req.onerror = () => mal(req.error); });
const fin = (tx) => new Promise((ok, mal) => { tx.oncomplete = ok; tx.onerror = () => mal(tx.error); tx.onabort = () => mal(tx.error); });

function abrirIDB() {
  return new Promise((ok, mal) => {
    if (!("indexedDB" in globalThis)) return mal(new Error("sin IndexedDB"));
    const req = indexedDB.open(NOMBRE, VERSION_IDB);
    req.onupgradeneeded = () => {
      for (const [t, clave] of Object.entries(TIENDAS)) if (!req.result.objectStoreNames.contains(t)) req.result.createObjectStore(t, { keyPath: clave });
    };
    req.onsuccess = () => {
      globalThis.__miguitaDesbloqueo?.();
      // Si otra ventana trae una versión nueva de la base, esta le deja lugar y se recarga.
      req.result.onversionchange = () => { req.result.close(); location.reload(); };
      ok(req.result);
    };
    req.onerror = () => mal(req.error);
    // Otra ventana vieja la tiene tomada: se espera (no se sigue "en memoria", porque parecería que no hay datos y lo anotado se perdería).
    req.onblocked = () => globalThis.__miguitaBloqueo?.();
  });
}

async function leerTodo(idb) {
  const nombres = [...Object.keys(LISTAS), "config"];
  const tx = idb.transaction(nombres, "readonly");
  const valores = await Promise.all(nombres.map((t) => prom(tx.objectStore(t).getAll())));
  const d = Object.fromEntries(nombres.map((t, i) => [t, valores[i]]));
  const config = Object.fromEntries(d.config.filter((x) => !RESERVADAS.includes(x.k)).map((x) => [x.k, x.v]));
  const marca = (k) => d.config.find((x) => x.k === k)?.v || "";
  const marcas = { turno: marca("turno"), cambio: marca("cambio") }, conPin = !!marca("seguridad").activa;
  d.schemaVersion = marca("schemaVersion") || undefined;
  d.config = config;
  // Una base recién creada no tiene nada: que la migración la arme desde cero.
  if (d.schemaVersion === undefined) for (const t of Object.keys(LISTAS)) if (!d[t].length) delete d[t];
  return { d, marcas, conPin };
}

// Escribe todos los datos en claro (tx: una transacción de todas las tiendas) y saca lo que hubiera.
function ponerTodo(tx, d, marcas) {
  for (const t of Object.keys(TIENDAS)) tx.objectStore(t).clear();
  for (const t of Object.keys(LISTAS)) (d[t] || []).forEach((x) => tx.objectStore(t).put(x));
  for (const [k, v] of Object.entries({ ...d.config, ...marcas, schemaVersion: d.schemaVersion })) tx.objectStore("config").put({ k, v });
}

async function leerUno(idb, tienda, k) {
  return prom(idb.transaction(tienda).objectStore(tienda).get(k));
}

export async function abrirBase() {
  let idb = null;
  try { idb = await abrirIDB(); }
  catch (e) {
    // Datos de una versión más nueva: mejor frenar y avisar que mostrar la app vacía.
    if (e?.name === "VersionError") throw e;
    /* navegador sin base (modo privado): sigue en memoria y lo avisa en Inicio */
  }
  let seg = idb ? (await leerUno(idb, "config", "seguridad"))?.v || null : null;
  let clave = null, crudo = null, timer = 0, pendiente = null;
  // Lo que esta ventana sabe de las marcas (ver arriba). cerrada: otra ventana tomó el turno; esta ya no escribe más y se está volviendo a abrir.
  let turno = idb ? (await leerUno(idb, "config", "turno"))?.v || "" : "", cambio = "", atrasada = false, cerrada = false;

  const base = {
    persistente: !!idb,
    bloqueada: !!seg?.activa,
    seguridad: seg,
    temaBloqueo: idb ? (await leerUno(idb, "config", "temaBloqueo"))?.v || "dark" : "dark",
    datos: null,
    onError: () => {},
    leerEstado: () => base.datos, // la app lo reemplaza por una función que arma el estado actual
  };

  // Otra ventana cambió algo que esta no sabe: volver a abrir. La promesa no termina nunca, así nadie sigue con lo viejo.
  function reabrir() {
    cerrada = true;
    location.reload();
    return new Promise(() => {});
  }
  // Toda escritura pasa por acá: hacer(tx) corre solo si esta ventana conserva el turno.
  async function escribir(tiendas, hacer) {
    if (cerrada) return new Promise(() => {});
    const tx = idb.transaction([...new Set([...tiendas, "config"])], "readwrite"), pide = tx.objectStore("config").get("turno");
    let perdido = false;
    pide.onsuccess = () => { if ((pide.result?.v || "") === turno) hacer(tx); else perdido = true; };
    await fin(tx);
    if (perdido) await reabrir();
  }
  const pasarTurno = (tx) => { turno = marcaNueva(); tx.objectStore("config").put({ k: "turno", v: turno }); };
  const escribirTodo = (d) => escribir(Object.keys(TIENDAS), (tx) => { turno = marcaNueva(); cambio = marcaNueva(); ponerTodo(tx, d, { turno, cambio }); });

  async function cargarClaro() {
    let d = {};
    if (idb) {
      const leido = await leerTodo(idb);
      if (leido.conPin) return reabrir(); // otra ventana acaba de poner el PIN: acá no hay nada que leer, y no es que la base esté vacía
      d = leido.d; ({ turno, cambio } = leido.marcas);
    }
    const antes = d.schemaVersion;
    d = migrar(d);
    if (idb && antes !== d.schemaVersion) await escribirTodo(d);
    base.datos = d;
  }

  const guardarSeg = async () => { if (idb) await escribir(["config"], (tx) => tx.objectStore("config").put({ k: "seguridad", v: seg })); };

  async function guardarCofre(alGuardar = () => {}) {
    const caja = await C.cifrar(clave, base.leerEstado());
    await escribir(["cofre"], (tx) => {
      tx.objectStore("cofre").put({ k: "datos", ...caja });
      tx.objectStore("config").put({ k: "temaBloqueo", v: base.leerEstado().config.tema });
      alGuardar(tx);
    });
  }
  // ¿Otra ventana guardó algo después de que esta leyó? La app lo pregunta cuando la persona vuelve a esta ventana.
  base.atrasada = async () => {
    if (!idb || cerrada) return false;
    try {
      if (atrasada || ((await leerUno(idb, "config", "turno"))?.v || "") !== turno) return true;
      return !clave && !base.bloqueada && ((await leerUno(idb, "config", "cambio"))?.v || "") !== cambio;
    } catch { return false; }
  };
  // Con PIN, cada cambio vuelve a cifrar todo junto (se agrupan los cambios seguidos).
  function programar() {
    clearTimeout(timer);
    pendiente ||= new Promise((ok) => {
      timer = setTimeout(async () => {
        try { await guardarCofre(); } catch (e) { base.onError(e); }
        pendiente = null; ok();
      }, 300);
    });
    return pendiente;
  }

  // Sin PIN se guarda solo lo que cambió. Si entremedio guardó otra ventana, queda anotado que esta está atrasada.
  async function guardarUno(tienda, k, hacer) {
    if (!idb) return;
    if (clave) return programar();
    try {
      await escribir([tienda], (tx) => {
        hacer(tx.objectStore(tienda));
        if (!deLaPersona(tienda, k)) return;
        const config = tx.objectStore("config"), antes = config.get("cambio");
        antes.onsuccess = () => {
          if ((antes.result?.v || "") !== cambio) atrasada = true;
          cambio = marcaNueva();
          config.put({ k: "cambio", v: cambio });
        };
      });
    } catch (e) { base.onError(e); }
  }
  base.poner = (tienda, obj) => guardarUno(tienda, obj[TIENDAS[tienda]], (t) => t.put(obj));
  base.quitar = (tienda, k) => guardarUno(tienda, k, (t) => t.delete(k));
  base.guardarConfig = (k) => base.poner("config", { k, v: base.datos.config[k] });
  base.terminar = async () => { if (pendiente) { clearTimeout(timer); await guardarCofre(); pendiente = null; } };

  /* ---------- desbloquear ---------- */
  // Devuelve null si abrió, o un texto para la persona. secreto: PIN o contraseña.
  base.desbloquear = async (secreto, conHuella = null) => {
    // Mientras esta ventana pedía el PIN, en otra se pudo sacar, cambiar o probar mal: vale lo que está guardado ahora.
    turno = (await leerUno(idb, "config", "turno"))?.v || "";
    seg = base.seguridad = (await leerUno(idb, "config", "seguridad"))?.v || null;
    if (!seg?.activa || (conHuella && !seg.huella)) return reabrir();
    const ahora = Date.now();
    if (seg.esperaHasta > ahora) return "Esperá " + Math.ceil((seg.esperaHasta - ahora) / 1000) + " segundos para probar de nuevo.";
    try {
      ({ clave, crudo } = conHuella ? await C.abrirConSecreto(seg.huella.caja, conHuella) : await C.abrirCofre(seg.cofre, secreto));
    } catch {
      seg.errores = (seg.errores || 0) + 1;
      if (seg.borrarTras10 && seg.errores >= 10) { await base.borrarTodo(); return "Se borraron los datos de este celu."; }
      const espera = C.esperaTrasErrores(seg.errores);
      seg.esperaHasta = espera ? ahora + espera : 0;
      await guardarSeg();
      return (seg.modo === "clave" ? "Contraseña incorrecta." : "PIN incorrecto.") + (espera ? " Esperá " + espera / 1000 + " segundos." : "");
    }
    // Se toma el turno y se leen los datos en el mismo paso: desde ahí ninguna otra ventana puede cambiarlos. Si no hay caja es que en otra se
    // sacó el PIN recién: se abre de nuevo. Nunca se sigue como si no hubiera datos (así se borraba todo).
    let caja = null;
    await escribir(["cofre"], (tx) => { pasarTurno(tx); tx.objectStore("cofre").get("datos").onsuccess = (e) => { caja = e.target.result; }; });
    if (!caja) return reabrir();
    let d = await C.descifrar(clave, caja);
    const antes = d.schemaVersion;
    d = migrar(d);
    base.datos = d;
    if (antes !== d.schemaVersion) { base.leerEstado = () => d; await guardarCofre(); }
    seg.errores = 0; seg.esperaHasta = 0;
    await guardarSeg();
    base.bloqueada = false;
    return null;
  };

  /* ---------- activar, cambiar y quitar el PIN ---------- */
  base.activarSeguridad = async (secreto, modo) => {
    // Se cifra lo que esta ventana tiene en memoria: antes, que ninguna otra pueda guardar más, y que no falte nada de lo que guardó.
    if (await base.atrasada()) return reabrir();
    await escribir(["config"], pasarTurno);
    const nuevo = await C.crearCofre(secreto);
    clave = nuevo.clave; crudo = nuevo.crudo;
    seg = { activa: true, modo, cofre: nuevo.cofre, errores: 0, esperaHasta: 0, bloqueo: "salir", tapar: true, borrarTras10: false, huella: null, ...(seg && { bloqueo: seg.bloqueo, tapar: seg.tapar }) };
    base.seguridad = seg;
    await guardarCofre();
    // Recién con el cofre guardado se borran los datos en claro.
    await escribir(Object.keys(LISTAS), (tx) => {
      for (const t of Object.keys(LISTAS)) tx.objectStore(t).clear();
      const config = tx.objectStore("config");
      config.clear();
      for (const [k, v] of Object.entries({ seguridad: seg, temaBloqueo: base.leerEstado().config.tema, turno })) config.put({ k, v });
    });
  };
  base.cambiarSecreto = async (secreto, modo) => {
    seg.cofre = await C.reenvolver(crudo, secreto); seg.modo = modo;
    await escribir(["config"], (tx) => { tx.objectStore("config").put({ k: "seguridad", v: seg }); pasarTurno(tx); });
  };
  base.quitarSeguridad = async () => {
    await base.terminar();
    // Desde acá se guarda sin cifrar: lo que cambie mientras tanto va después de esto. Si no se pudo, sigue con el PIN.
    const antes = { clave, crudo, seg };
    clave = null; crudo = null; seg = null; base.seguridad = null;
    try { await escribirTodo(base.leerEstado()); }
    catch (e) { ({ clave, crudo, seg } = antes); base.seguridad = seg; throw e; }
  };
  base.ajustarSeguridad = async (cambios) => { Object.assign(seg, cambios); await guardarSeg(); };

  // Huella o cara: guarda la clave de datos envuelta con el secreto que da el celu (WebAuthn PRF).
  base.guardarHuella = async (credencial, sal, secreto) => {
    const caja = await (await C.envolverConSecreto(crudo, secreto)).envolver();
    seg.huella = { credencial, sal, caja };
    await guardarSeg();
  };

  /* ---------- restaurar y borrar ---------- */
  base.reemplazarTodo = async (datos) => {
    const d = migrar(datos);
    base.datos = d;
    if (!idb) return;
    if (clave) { base.leerEstado = () => d; await guardarCofre(pasarTurno); }
    else await escribirTodo(d);
  };
  base.borrarTodo = async () => {
    cerrada = true;
    idb?.close();
    await new Promise((ok) => { const r = indexedDB.deleteDatabase(NOMBRE); r.onsuccess = r.onerror = r.onblocked = ok; });
  };

  if (!base.bloqueada) await cargarClaro();
  // Pedir que el navegador no borre los datos por falta de espacio.
  try { navigator.storage?.persist?.(); } catch { /* opcional */ }
  return base;
}
