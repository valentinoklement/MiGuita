// MiGuita: estado, guardado y eventos. Las pantallas están en pantallas.js.
import { Art } from "../art/art.js";
import { evaluar, enTeclado, formatear, leerMonto, montoEnCampo } from "../logic/dinero.js";
import { leerTexto, leerSinMonto, leerVarios, leerCambioYResto, adivinarCategoria, categoriaPara, quedoSinCategoria, claveDe } from "../logic/anotar.js";
import { DIRECCION, textoInvitacion, enDireccionVieja } from "../logic/instalar.js";
import { RESPALDO, ponerBilletera, paraAdivinar } from "../logic/categorias.js";
import { fechaLocal, cambiarMes, referencia, resumenMes } from "../logic/mes.js";
import { idsDeTarjeta, esPagoDeTarjeta, porPagar, sinCubrir, comprasPosibles, pagoParaSaldar, restoSiEligen } from "../logic/tarjeta.js";
import { infoRacha, salvavidasPara, regaloPara, festejoDeHoy } from "../logic/racha.js";
import { EN_PRUEBA, mandarComentario } from "../logic/buzon.js";
import { correrFijos, mesDeInicio, infoMeta, moverMeta, restante, movimientoDeFijo, movimientoDePago, mesPendiente, fechaAlConfirmar, posponer, conMesCerrado, DIAS_PARA_VOLVER_A_PREGUNTAR, estadoPresupuestos } from "../logic/plan.js";
import { limpiar as limpiarPlatas, TIPOS_PLATA, MONEDAS_DIV, CON_APP, CON_COSAS, clavesDe, enPesos as plataEnPesos, etiquetaDe, enOtraMoneda, siguienteVista, moverVista, alternarVista, colorLibre, quedaCon } from "../logic/platas.js";
import { acomodar, cubrir, elegir, responderMetas, metaCorregida, porMeta, partida, plataDe, plataDelMov, porSuMoneda, precioDe } from "../logic/respaldo.js";
import { esDivisa, nombreDivisa, pluralDivisa, enDivisa, buscarDivisas, tocaBuscar, divisaEnPesos } from "../logic/divisas.js";
import { buscarPrecios, juntarPrecios, soloUsados, vencidos, appValida, leerTicker, leerCantidad, textoCantidad } from "../logic/precios.js";
import { correrCuotas, movsDeCompra, MAX_CUOTAS, primeraCuota } from "../logic/cuotas.js";
import { abrirBase } from "../data/db.js";
import { centavos, fusionar, novedades, decodificar, codificar, validarAlias, nombreDeCuenta, movimientosDeGrupo, mueveMiPlata, locPrendido, pagadores, conHistorial } from "../logic/grupos.js";
import { nuevoCodigo, buscarCodigo, derivar, sincronizar, bajar, escuchar } from "../logic/sincro.js";
import { CONFIG_COMPARTIDA, leerCodigoVinculo, vinculoAlRestaurar } from "../logic/vinculo.js";
import { porContar, contar } from "../logic/contador.js";
import { parchar } from "./parche.js";
import { prepararLienzo } from "./lienzo.js";
import { limpiarDibujo, conTrazo, sinUltimo, trazoListo, COLORES_DIBUJO, GROSORES, GROSOR_INICIAL } from "../logic/iconos.js";
import { crearConexion } from "./conexion.js";
import { crearAvisos } from "./avisos.js";
import { crearGrabador } from "./grabador.js";
import { crearMudanza } from "./mudanza.js";
import { datosDeEjemplo, planDeEjemplo, grupoDeEjemplo } from "./ejemplo.js";
import { crearVistas, esc } from "./pantallas.js";
import { crearVistasPlan } from "./plan.js";
import { crearVistasPlatas } from "./platas.js";
import { crearVistasGrupos, pesosDe } from "./grupos.js";
import { svgQR, escanear } from "./qr.js";
import { VERSION, migrar } from "../logic/migraciones.js";
import { buscarDolar, necesitaConfirmar, tocaActualizar, tipoBase, appDe, valorPara, dolarElegido, dolarDicho, aPesos } from "../logic/dolar.js";
import { presupuestosPorAvisar, enNoMolestar } from "../logic/avisos.js";
import { validarPin, armarCopia, abrirCopia } from "../logic/cifrado.js";
import { movimientosCSV } from "../logic/exportar.js";
import { leerCSV, leerXLSX, armarMovimientos, filasDesdePDF, claveComercio } from "../logic/importar.js";
import { textoDePDF } from "./pdf.js";
import { crearVistaImportar } from "./importar.js";
import { CHISTES, CHISTES_MES_DIFICIL, ESPECIALES, chisteDelMes } from "./chistes.js";
import { armarTarjeta, crearVistaTuMes } from "./tumes.js";
import { datosDelMes, elegirDelMes } from "../logic/tumes.js";
import { pantallaBloqueo } from "./bloqueo.js";
import { crearVistasAjustes } from "./ajustes.js";
import { hayHuella, registrarHuella } from "./huella.js";
import { crearVistasPrimera, instalada, navegadorActual } from "./primera.js";
import { crearVistasVoz } from "./voz.js";
import { resumenParaIA } from "../logic/analisis.js";
import { hayQuePreguntar, anotadoAntes, saldoDesde, podesUsar, tuPlata, apartado, saldoEfectivo, porQueNoCuenta, plataNueva, sumarPesos, sumarAMeta, ahorrosAlDia, responderAhorro, sacarDeMeta, gastoDeMetaAparte } from "../logic/saldo.js";

const PESTANAS = [["inicio", "Inicio"], ["plan", "Mis cuentas"], ["grupos", "Grupos"], ["mas", "Ajustes"]];
const TAB_DE = { mudanza: "inicio", movimientos: "inicio", resumen: "inicio", racha: "inicio", tuMes: "inicio", platas: "inicio", plataEd: "inicio", personalizacion: "mas", categorias: "mas", editarCat: "mas", elegirIconoCat: "mas", dibujoCat: "mas", aprendidas: "mas", form: "plan",
  plata: "inicio", grupo: "grupos", juntada: "grupos", historial: "grupos", gform: "grupos", compartir: "grupos", unido: "grupos", quien: "grupos", whatsapp: "grupos",
  comprasTarjeta: "inicio", notif: "mas", seguridad: "mas", dolar: "mas", copias: "mas", dispositivos: "mas", comentario: "mas", privacidad: "mas", instalar: "mas", yaInstalada: "mas", tutorial: "mas", importar: "inicio", grabar: "inicio", revisar: "inicio" };
const SIN_BARRA = ["tutorial", "yaInstalada", "grabar", "revisar", "mudanza"];
const RUEDITA = '<svg viewBox="0 0 24 24" aria-hidden="true" style="stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="6.8"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/></svg>';
const PLAN = ["presupuestos", "metas", "deudas", "fijos", "tarjetas", "compras"];
const hoy = fechaLocal();
const raiz = document.getElementById("app");

const base = await abrirBase();
// Con PIN, antes que nada va la pantalla de bloqueo.
// Al volver a esta ventana: si en otra de este mismo aparato se guardó algo, se abre de nuevo para no trabajar sobre datos viejos (ver db.js).
const siHayOtraVentana = async () => { if (!document.hidden && await base.atrasada()) location.reload(); };
document.addEventListener("visibilitychange", siHayOtraVentana);
addEventListener("focus", siHayOtraVentana);
if (base.bloqueada) await pantallaBloqueo(base, raiz);
const st = {
  movs: base.datos.movs,
  dias: base.datos.dias,
  presupuestos: base.datos.presupuestos,
  metas: base.datos.metas,
  deudas: base.datos.deudas,
  fijos: base.datos.fijos,
  grupos: base.datos.grupos,
  cotizaciones: base.datos.cotizaciones,
  tarjetas: base.datos.tarjetas,
  compras: base.datos.compras,
  seguridad: base.seguridad,
  hayHuella: false,
  pinFlujo: null,    // { modo, paso, primero, actual, error }
  segMsg: "",
  dolarPendiente: null,
  dolarError: "",
  dolarCargando: false,
  copiaFlujo: null,
  guiaPaso: null, // la guía de la primera vez: 0 anotar, 1 lo que hizo, 2 lo demás
  guiaBase: 0,
  ayuda: "", // qué explicación del signo de pregunta está abierta
  voz: null,
  varios: null, // varios gastos para revisar antes de anotarlos
  desdePrimera: false,
  tutorialPaso: 0,
  tutorialDesde: "", // a dónde se va al terminar el tutorial
  imp: { movs: [], elegidos: new Set(), soloGastos: true, sinTransf: false, medio: "mp", error: "", leyendo: false },
  puedeInstalar: false, // Chrome ofreció instalar la app (Android y compus)
  versionNueva: null, // el modo sin internet ya bajó una versión nueva y espera
  cfg: base.datos.config,
  persistente: base.persistente,
  pantalla: "inicio",
  mes: hoy.slice(0, 7),
  error: "",
  hoja: null,
  aviso: null,       // { texto, deshacer? }
  festejo: null,
  confirmar: "",     // "mov" | "todo": segundo toque para borrar
  filtro: { texto: "", tipo: "todos", cat: "" },
  catTab: "gasto",
  editCat: null,
  dibujo: null,      // { c, t, g? }: el ícono que se está dibujando (pantalla dibujoCat)
  trazoG: GROSOR_INICIAL, // el tamaño del trazo elegido para dibujar (índice de GROSORES)
  preciosCargando: false, // buscando los precios de cripto y acciones (ver actualizarPrecios)
  preciosError: "",
  avisoLuego: 0,
  planTab: "presupuesto",
  form: null,        // { tipo, id, vals, error }
  verSaldadas: false,
  metaOk: null,
  grupoId: null,
  grupoTab: "gastos",
  gform: null,       // { tipo, id, vals, error }
  compartir: null,   // { codigo, svg, pegado, error, escaneando }
  unido: null,
  pendiente: null,   // grupo recién llegado, antes de elegir quién sos
  yoElegido: "",
  nombreNuevo: "",
  aliasQuien: "",
  juntadaId: null,   // juntada abierta ("" = gastos sueltos)
  vistoAntes: 0,     // cuándo se había mirado esa juntada (para marcar lo nuevo)
  whatsJ: undefined, // resumen de WhatsApp de una juntada
  errorQuien: "",
  errorAlias: "",
};
const V = crearVistas(st, hoy);
const VP = crearVistasPlan(st, hoy, V);
const VPL = crearVistasPlatas(st, hoy, V);
const VG = crearVistasGrupos(st, hoy, V);
let apagarCamara = null, videoCamara = null;
let timerAviso = 0;
const VA = crearVistasAjustes(st, hoy, V);
const VI = crearVistasPrimera(st, V);
const VV = crearVistasVoz(st, V);
const importarVista = crearVistaImportar(st, V);
const tuMesVista = crearVistaTuMes(st, V);
const { programarVinculo, sincronizarVinculo, vigilarVinculo, prepararVinculo, crearVinculo, unirVinculo, cortarEscucha } =
  crearConexion({ st, base, listasPlan: PLAN, ponerConfig, quitarConfig, ponerDia, ponerItem, quitarItem, quitarMov, guardarGrupo, sincronizarGrupo, mostrarAviso, dibujar, alLlegar: () => preciosAlDia() });
const { programarAvisos, enviarAvisos, activarAvisos, apagarAvisos, pedirAvisos } = crearAvisos({ st, hoy, ponerConfig, mostrarAviso, dibujar });
const { grabarVoz, cortarGrabacion, pararGrabacion } = crearGrabador({ st, abrir, volver, dibujar, irA, abrirCambio, sinOtrasMonedas, esperarDolar });
const mudanza = crearMudanza({ st, hoy, V, ponerConfig, sincronizarVinculo, unirVinculo, cortarEscucha, apagarAvisos, dibujar, irA, abrir, mostrarAviso });
// Lo que se guarda (cifrado, si hay PIN) y lo que va en una copia.
base.leerEstado = () => ({ schemaVersion: VERSION, movs: st.movs, dias: st.dias, presupuestos: st.presupuestos, metas: st.metas, deudas: st.deudas,
  fijos: st.fijos, grupos: st.grupos, cotizaciones: st.cotizaciones, tarjetas: st.tarjetas, compras: st.compras, config: st.cfg });
hayHuella().then((h) => { st.hayHuella = h; });
base.onError = () => mostrarAviso("No se pudo guardar el último cambio. Probá de nuevo.");

const nuevoId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");

/* ---------- guardado ---------- */
// solo: true si se anotó solo (un fijo, una cuota). Tiene que venir escrito así: en un forEach el segundo dato es el número de orden.
function guardarMov(mov, solo) {
  marcarTarjeta(mov);
  const i = st.movs.findIndex((x) => x.id === mov.id);
  acomodarRespaldo(i >= 0 ? st.movs[i] : null, mov, solo === true);
  if (i >= 0) st.movs[i] = mov; else st.movs.push(mov);
  base.poner("movs", mov);
  programarVinculo();
  programarAvisos();
}
function quitarMov(id) {
  const antes = st.movs.find((x) => x.id === id);
  if (antes) acomodarRespaldo(antes, null);
  st.movs = st.movs.filter((x) => x.id !== id);
  base.quitar("movs", id);
  programarVinculo();
}
function ponerDia(d) {
  st.dias = st.dias.filter((x) => x.fecha !== d.fecha).concat(d);
  base.poner("dias", d);
  programarVinculo();
  programarAvisos();
}
// Presupuestos, metas, deudas, fijos, tarjetas y compras. Cada cambio lleva su hora (mod): entre dos dispositivos gana lo más nuevo.
// sello = false: llega de otro dispositivo y se guarda tal cual.
function ponerItem(lista, obj, sello = true) {
  if (sello && PLAN.includes(lista)) obj = { ...obj, mod: Date.now() };
  const i = st[lista].findIndex((x) => x.id === obj.id);
  if (i >= 0) st[lista][i] = obj; else st[lista].push(obj);
  base.poner(lista, obj);
  programarVinculo();
  if (lista === "metas") ajustarAhorros();
}
function quitarItem(lista, id) {
  st[lista] = st[lista].filter((x) => x.id !== id);
  base.quitar(lista, id);
  programarVinculo();
  if (lista === "metas") ajustarAhorros();
}
// Si bajó lo guardado en metas, esa plata vuelve a estar para usar.
function ajustarAhorros() {
  const s = ahorrosAlDia(st.cfg.saldo, st.metas);
  if (s !== st.cfg.saldo) ponerSaldo(s);
}
function ponerConfig(k, v) {
  st.cfg[k] = v;
  base.guardarConfig(k);
  if (CONFIG_COMPARTIDA.includes(k)) programarVinculo();
}
function quitarConfig(k) {
  delete st.cfg[k];
  base.quitar("config", k);
  if (CONFIG_COMPARTIDA.includes(k)) programarVinculo();
}
// Con la hora del cambio: si dos dispositivos las cambian a la vez, queda lo más nuevo.
const ponerPlatas = (p) => ponerConfig("platas", { ...p, mod: Date.now() });
const ponerSaldo = (s) => ponerConfig("saldo", { ...s, mod: Date.now() });

/* ---------- la tarjeta de crédito ---------- */
// Lo comprado con crédito desde esta versión lleva la marca enTarjeta: no resta de «Te queda» hasta que se paga la tarjeta
// (ver logic/tarjeta.js). Se decide por la hora en que se anotó (ts; en lo que se anota solo, el comienzo de su día): lo anotado antes
// de actualizar sigue restando como siempre, así el número no cambia solo. Al editar se conserva la marca que tenía (ver anotar).
// Pagar la tarjeta con la tarjeta no existe: un pago de la tarjeta nunca queda con medio crédito.
function marcarTarjeta(mov) {
  if (mov.medio === "credito" && mov.tipo !== "ingreso" && idsDeTarjeta(st.cfg.categorias).has(mov.categoria)) mov.medio = "";
  if (mov.medio !== "credito") { delete mov.enTarjeta; return; }
  if (mov.enTarjeta === undefined) mov.enTarjeta = mov.ts >= (st.cfg.creditoDesde ?? Infinity);
}


/* ---------- la plata de respaldo ---------- */
// Quien tiene su plata en dólares o USDT elige de cuál sale cuando los pesos no alcanzan, y la app hace esa cuenta sola (ver logic/respaldo.js).
// Y lo que se anota aclarando la moneda («15 usdt cena», «cena 20 euros») entra o sale de la plata que la persona tiene en esa moneda.
// Todo lo que guarda o borra un movimiento en este dispositivo pasa por las dos funciones de arriba, y de ahí por acá. Lo que llega de
// otro dispositivo no: ya viene acomodado.
const estadoRespaldo = () => ({ saldo: st.cfg.saldo, platas: st.cfg.platas, movs: st.movs, metas: st.metas, dolar: dolarHoy(), precios: st.cfg.precios || {}, hoy });
// Lo que la app acomoda sola durante un toque (lo que sale de esa plata, lo que vuelve) se deshace con «Deshacer», junto con lo demás:
// la foto es de cómo estaban los pesos y las platas al empezar ese toque. salio: lo que salió de la plata en este toque, para contarlo.
// sinAcomodar: mientras se deshace algo o la persona corrige sus pesos a mano no se hace la cuenta movimiento por movimiento: al deshacer
// se repone todo junto como estaba (la foto), y el número que la persona escribe ya tiene adentro lo que se había pasado.
let foto = null, salio = null, sinAcomodar = false;
const sinTocarLaPlata = (hacer) => { sinAcomodar = true; try { return hacer(); } finally { sinAcomodar = false; } };
function fotoAbierta() {
  if (!foto?.abierta) { const f = (foto = { saldo: st.cfg.saldo, platas: st.cfg.platas, tocado: false, abierta: true }); setTimeout(() => { f.abierta = false; }, 0); }
  return foto;
}
for (const ev of ["click", "submit", "keydown", "change"]) document.addEventListener(ev, () => { if (foto) foto.abierta = false; salio = null; fotoAbierta(); }, true);
// Lo normal es que desde ese toque no haya cambiado nada más: todo vuelve tal cual estaba. Pero en esos segundos pudo llegar algo de otro
// dispositivo, o la persona pudo apagar una plata o contestar otra pregunta: ahí no se pisa lo de ahora con la foto vieja, se deshace
// solo lo que ese toque había movido (f.despues: cómo quedaron los pesos y las platas al terminar el toque).
function volverALaFoto(f) {
  const d = f.despues;
  if (f.saldo !== st.cfg.saldo) {
    if (!d || d.saldo === st.cfg.saldo || !f.saldo || !d.saldo || !st.cfg.saldo) { if (f.saldo) ponerSaldo(f.saldo); else quitarConfig("saldo"); }
    else if (f.saldo !== d.saldo) ponerSaldo({ ...st.cfg.saldo, monto: st.cfg.saldo.monto + f.saldo.monto - d.saldo.monto, sumado: Math.max(0, (st.cfg.saldo.sumado || 0) + (f.saldo.sumado || 0) - (d.saldo.sumado || 0)) });
  }
  if (f.platas && f.platas !== st.cfg.platas) {
    if (!d || d.platas === st.cfg.platas) ponerPlatas(f.platas);
    else if (f.platas !== d.platas) {
      const era = new Map(limpiarPlatas(f.platas).items.map((x) => [x.id, x])), quedo = new Map(limpiarPlatas(d.platas).items.map((x) => [x.id, x])), p = limpiarPlatas(st.cfg.platas);
      ponerPlatas({ ...p, items: p.items.map((x) => { const a = era.get(x.id), b = quedo.get(x.id); return a && b && !x.cosas && a.monto !== b.monto ? { ...x, monto: Math.max(0, x.monto + a.monto - b.monto) } : x; }) });
    }
  }
}
function aplicarRespaldo(r) {
  const cambioSaldo = r.saldo !== st.cfg.saldo, cambioPlatas = r.platas !== st.cfg.platas;
  if (!cambioSaldo && !cambioPlatas) return;
  fotoAbierta().tocado = true;
  if (cambioSaldo) ponerSaldo(r.saldo);
  if (cambioPlatas) ponerPlatas(r.platas);
  if (r.salio) salio = salio?.id === r.salio.id ? { id: salio.id, n: salio.n + r.salio.n, p: salio.p + r.salio.p } : r.salio;
}
function acomodarRespaldo(antes, mov, solo = false) {
  if (sinAcomodar) return;
  // Sin plata de respaldo solo hay algo que hacer si el movimiento es de una plata: ya lo era, o le toca una por su moneda. Eso lo
  // decide porSuMoneda, la misma que usa acomodar: así vale igual para uno nuevo que para uno que se corrige («cena 15» que eran US$ 15).
  const d = porSuMoneda(st.cfg.platas, antes, mov, solo);
  const deUnaPlata = antes?.cub || antes?.aPlata || antes?.dePlata || d.plata || d.adentro;
  if (!deUnaPlata && !limpiarPlatas(st.cfg.platas).respaldo) return;
  aplicarRespaldo(acomodar({ ...estadoRespaldo(), solo }, antes, mov));
}
// Lo que no viene de anotar algo: que llegue el precio que faltaba, que la persona elija la plata, que cambie una meta, lo que llega de otro
// dispositivo. Se mira antes de dibujar: con una plata elegida, los pesos nunca quedan abajo mientras en ella haya de dónde sacar.
function respaldoAlDia() {
  if (!limpiarPlatas(st.cfg.platas).respaldo) return;
  if (!st.cfg.saldo) {
    // La cuenta necesita un punto de partida en pesos: si nunca se cargó, es el número de ahora (o cero).
    const r = partida(st.movs, st.metas, hoy);
    fotoAbierta().tocado = true;
    sinTocarLaPlata(() => { r.previos.forEach((m) => guardarMov({ ...m, previo: true, mod: Date.now() })); ponerSaldo(r.saldo); });
  }
  const r = cubrir(estadoRespaldo());
  if (r) aplicarRespaldo({ saldo: r.saldo, platas: r.platas });
}
// Para el cartelito: lo que salió de una plata por lo que se acaba de anotar, o lo que entró a ella.
function deLaPlata(mov) {
  const plataCon = (id) => limpiarPlatas(st.cfg.platas).items.find((y) => y.id === id);
  const $ = (x, n) => (x ? formatear(n, { moneda: etiquetaDe(x), oculto: st.cfg.ocultar }) : "");
  const faltaban = () => { const y = salio && plataCon(salio.id); return y ? ". Salieron " + $(y, salio.n) + " porque faltaban pesos" : ""; };
  if (mov?.aPlata) { const x = plataCon(mov.aPlata.id); return x ? "Entraron " + $(x, mov.aPlata.n) + faltaban() : ""; }
  if (mov?.dePlata) {
    // Se anotó en la moneda de una plata: salió de ahí y no de los pesos. Si ahí había menos, se dice: ese número estaba viejo.
    const x = plataCon(mov.dePlata.id), n = mov.dePlata.n, pedido = mov.usd ? mov.usd.monto : mov.div?.n || n;
    if (!x) return "";
    if (!(n > 0)) return "No salió nada de " + V.deTus(x) + ": ahí tenías 0 anotado. Corregilo en Mis platas";
    return "Salieron " + $(x, n) + (n < pedido ? ": es todo lo que tenías anotado ahí" : "");
  }
  const x = salio && plataCon(salio.id);
  return x ? "Salieron " + $(x, salio.n) : "";
}

/* ---------- qué pasó con «Te queda» ---------- */
// Lo que te queda ahora, o null si todavía no hay un número (ni plata cargada ni ingresos). Con otra plata a la vista además de los pesos,
// es todo junto: el mismo número que el pan de Inicio (quedaCon, en platas.js).
const teQueda = () => quedaCon(st.cfg.platas, podesUsar(saldoEfectivo(st.cfg.saldo, st.movs), st.movs, st.metas), dolarHoy(), st.cfg.precios || {});
// Después de algo que mueve plata, lo que hay que decirle a la persona: cuánto le queda ahora, o por qué no cambió.
// Así nunca queda la duda de si se restó o no. antes: teQueda() de antes de hacerlo. movs: lo que se anotó, por si algo no cuenta.
function efecto(antes, movs = []) {
  const ahora = teQueda();
  if (ahora === null) return "";
  if (ahora !== antes) return (ahora < 0 ? "Estás abajo " : "Te queda ") + V.plata(Math.abs(ahora));
  // Lo que entró o salió de otra plata no se explica acá: el cartelito ya dice de cuál (deLaPlata).
  const saldo = saldoEfectivo(st.cfg.saldo, st.movs), porque = movs.map((m) => (m.aPlata || m.dePlata ? "" : porQueNoCuenta(saldo, m))).find(Boolean);
  return porque ? "No cambia lo que te queda: " + porque : "";
}
const unir = (texto, extra) => (!extra ? texto : texto + (/[.!?]$/.test(texto) ? " " : ". ") + extra);

function mostrarAviso(texto, deshacer) {
  clearTimeout(timerAviso);
  if (foto?.abierta) foto.despues = { saldo: st.cfg.saldo, platas: st.cfg.platas };
  st.aviso = { texto, deshacer, foto: foto?.abierta ? foto : null };
  timerAviso = setTimeout(() => { st.aviso = null; dibujar(); }, deshacer ? 6000 : 4500);
}

// Recién cargada tu plata, lo que se anota ese día puede ser de antes: se pregunta, para no restarlo dos veces.
function preguntarSaldo(movs) {
  // Lo que entra o sale de otra plata (lo anotado en su moneda) no toca los pesos: no hay nada que preguntar.
  const ids = movs.filter((m) => !m.aPlata && !m.dePlata && !plataDelMov(st.cfg.platas, m) && hayQuePreguntar(st.cfg.saldo, m, hoy)).map((m) => m.id);
  if (ids.length && st.guiaPaso === null) st.dudaSaldo = { ids };
}


// Cuenta sin saber quién sos cuánta gente instala la app y la sigue usando (ver logic/contador.js). Se apaga en Privacidad.
async function contarUso() {
  if (st.cfg.sinContar || navigator.onLine === false || /^(localhost|127\.)/.test(location.hostname) || enDireccionVieja(location.hostname)) return;
  if (!st.cfg.contadoDesde) ponerConfig("contadoDesde", hoy);
  const pendientes = porContar({ hechos: st.cfg.contado, desde: st.cfg.contadoDesde, hoy, anoto: st.movs.some((m) => !m.id.startsWith("ej_")), instalada: instalada() });
  for (const ev of pendientes) {
    try { if (await contar(ev)) ponerConfig("contado", [...(st.cfg.contado || []), ev]); else return; } catch { return; }
  }
}

// Guarda un movimiento nuevo o editado, ofrece deshacer y festeja si la racha llegó a un premio.
function anotar(mov, anterior) {
  if (anterior?.previo) mov.previo = true;
  // Al editar algo comprado con crédito, sigue como estaba: si esperaba al pago de la tarjeta, sigue esperando; si restaba, sigue restando.
  if (anterior?.medio === "credito" && mov.medio === "credito") mov.enTarjeta = anterior.enTarjeta === true;
  // Un pago de la tarjeta editado conserva «quedó paga» y «es un gasto nuevo» (la hoja arma el movimiento de nuevo).
  if (anterior && esPagoDeTarjeta(mov, idsDeTarjeta(st.cfg.categorias))) { if (anterior.salda) mov.salda = true; if (anterior.sinElegir !== undefined) mov.sinElegir = anterior.sinElegir; }
  if (!anterior) preguntarSaldo([mov]);
  const antes = infoRacha(st.movs, st.dias, hoy), queda0 = teQueda(), enInicio = st.pantalla === "inicio";
  // Un fijo que la persona anota o corrige sí cuenta para la racha (el que se anota solo, no).
  if (mov.fijo && !st.dias.some((d) => d.fecha === mov.fecha)) ponerDia({ fecha: mov.fecha, anoto: true });
  guardarMov(mov);
  st.mes = mov.fecha.slice(0, 7);
  // En Inicio el número está a la vista: solo se aclara cuando no cambió. En cualquier otra pantalla se dice cómo quedó.
  const ef = efecto(queda0, [mov]);
  const texto = unir(unir((anterior ? "Cambiado: " : "Anotado: ") + (mov.detalle || V.nombreCat(mov.categoria)) + " " + V.plata(mov.monto), enInicio && teQueda() !== queda0 ? "" : ef), deLaPlata(anterior ? null : mov));
  mostrarAviso(texto, () => (anterior ? guardarMov(anterior) : quitarMov(mov.id)));
  revisarFestejo(antes);
  avisarPresupuesto();
  contarUso();
}

async function avisarPresupuesto() {
  const mes = hoy.slice(0, 7), n = st.cfg.notif;
  const cats = presupuestosPorAvisar(estadoPresupuestos(st.presupuestos, V.movsGasto(), mes), mes, st.cfg.avisados || []);
  if (!cats.length) return;
  ponerConfig("avisados", [...(st.cfg.avisados || []), ...cats.map((c) => mes + "|" + c)].slice(-60));
  const ahora = new Date().toTimeString().slice(0, 5);
  if (!n.tipos.presupuesto || enNoMolestar(n.noMolestar, ahora) || globalThis.Notification?.permission !== "granted") return;
  const reg = await navigator.serviceWorker?.ready;
  reg?.showNotification("MiGuita", { body: "Ya usaste el 90% del tope de " + cats.map(V.nombreCat).join(" y ") + ".", tag: "presupuesto", silent: n.forma === "silencio" });
}

function revisarFestejo(antes) {
  const ahora = infoRacha(st.movs, st.dias, hoy);
  const n = festejoDeHoy(ahora);
  if (!antes.hoyHecho && n && st.cfg.ultimoFestejo !== hoy + ":" + n) {
    ponerConfig("ultimoFestejo", hoy + ":" + n);
    st.festejo = n;
  }
}

function revisarSalvavidas() {
  const motivos = V.motivosApretado();
  const f = salvavidasPara(st.movs, st.dias, hoy, motivos);
  if (f) {
    ponerDia({ fecha: f, salvavidas: true });
    mostrarAviso("Te regalamos un salvavidas: ayer cuenta para tu racha. Motivo: " + motivos[0] + ".");
    return;
  }
  const regalo = EN_PRUEBA && regaloPara(st.movs.filter((m) => !m.id.startsWith("ej_")), st.dias, hoy);
  if (!regalo) return;
  regalo.forEach((fecha) => ponerDia({ fecha, salvavidas: true, regalo: true }));
  st.regaloRacha = true;
}

// Anota los gastos fijos que ya llegaron a su día.
// El dólar guardado para una fecha (el tipo elegido en Ajustes › Dólar), o null si todavía no hay.
function cotizar(fecha) {
  const d = st.cfg.dolar, c = dolarElegido(d, fecha, st.cotizaciones);
  return c && { ...c, tipo: d.tipo };
}
function revisarFijos() {
  const { nuevos, cambiados } = correrFijos(st.fijos, st.movs, hoy, cotizar);
  nuevos.forEach((m) => guardarMov(m, true));
  cambiados.forEach((f) => ponerItem("fijos", f));
  if (nuevos.length === 1) mostrarAviso("Se anotó solo: " + nuevos[0].detalle + " " + V.plata(nuevos[0].monto));
  else if (nuevos.length > 1) mostrarAviso("Se anotaron solos " + nuevos.length + " gastos fijos.");
}

// Anota las cuotas que ya llegaron a su fecha. Devuelve los movimientos nuevos.
function revisarCuotas(callado) {
  const { nuevos, cambiadas } = correrCuotas(st.compras, st.movs, hoy, cotizar);
  nuevos.forEach((m) => guardarMov(m, true));
  cambiadas.forEach((c) => ponerItem("compras", c));
  if (!callado && nuevos.length === 1) mostrarAviso("Se anotó sola: " + nuevos[0].detalle + " " + V.plata(nuevos[0].monto));
  else if (!callado && nuevos.length > 1) mostrarAviso("Se anotaron solas " + nuevos.length + " cuotas.");
  return nuevos;
}
// Guarda una compra en cuotas (nueva o editada): sus cuotas se vuelven a armar con los datos nuevos. Devuelve cómo deshacerlo.
function guardarCompra(c, antes) {
  const movsAntes = antes ? movsDeCompra(st.movs, antes.id) : [], horas = new Map(movsAntes.map((x) => [x.id, x]));
  movsAntes.forEach((x) => quitarMov(x.id));
  ponerItem("compras", c);
  // Las cuotas que ya estaban anotadas siguen contando (o no) igual que antes: conservan su hora, si ya estaban en la plata cargada
  // y si esperaban al pago de la tarjeta (también las que la persona eligió como compras de la tarjeta).
  for (const m of revisarCuotas(true)) {
    const v = horas.get(m.id);
    // Y en dólares, su cotización: editar el nombre de la compra no cambia lo que salió cada cuota.
    const mismoUsd = v?.usd && m.usd && v.usd.monto === m.usd.monto && v.fecha === m.fecha && v.monto !== m.monto;
    if (!v || (v.ts === m.ts && !v.previo && v.enTarjeta === m.enTarjeta && !mismoUsd)) continue;
    const { enTarjeta, ...cuota } = m;
    guardarMov({ ...cuota, ...(mismoUsd && { monto: v.monto, usd: v.usd }), ts: v.ts, ...(v.previo && { previo: true }), ...(v.enTarjeta !== undefined && { enTarjeta: v.enTarjeta }) });
  }
  return () => {
    movsDeCompra(st.movs, c.id).forEach((x) => quitarMov(x.id));
    if (antes) ponerItem("compras", antes); else quitarItem("compras", c.id);
    movsAntes.forEach(guardarMov);
  };
}
// La tarjeta elegida, o una nueva con el nombre que escribió. null si no hay ninguna de las dos.
function tarjetaElegida(id, nombreNuevo) {
  const nombre = (nombreNuevo || "").trim().slice(0, 30);
  if (nombre) {
    const ya = st.tarjetas.find((t) => t.nombre.toLowerCase() === nombre.toLowerCase());
    if (ya) return ya.id;
    const t = { id: nuevoId(), nombre, ts: Date.now() };
    ponerItem("tarjetas", t);
    return t.id;
  }
  return st.tarjetas.some((t) => t.id === id) ? id : null;
}

// «Mi plata» se abre para anotar lo que entró o, con desde (la pantalla de la que se viene), para corregir cuánto hay: ahí eso va primero.
function prepararPlata(desde = "") {
  st.plataDesde = desde; st.plataCorregir = !!desde;
  st.dudaPlata = null; st.plataTexto = ""; st.plataError = "";
}
// Guarda cuánta plata tiene la persona y vuelve a donde estaba, para ver cómo quedó el número.
// previos: lo ya anotado que con ese número queda adentro (ver plataNueva en saldo.js).
function fijarPlata(saldo, previos = []) {
  sinTocarLaPlata(() => { previos.forEach((m) => guardarMov({ ...m, previo: true, mod: Date.now() })); ponerSaldo(saldo); });
  st.plataTexto = ""; st.plataError = ""; st.dudaSaldo = null; st.dudaPlata = null;
  const q = teQueda();
  // Con otras platas, «Te queda» es todo junto: se nombran los pesos, para que se vea el número que se acaba de escribir.
  mostrarAviso((limpiarPlatas(st.cfg.platas).items.length ? "Listo: tenés " + V.plata(tuPlata(saldo, st.movs)) + " en pesos" + (apartado(saldo, st.metas) ? ", contando lo de tus metas. " : ". ") : "Listo. ") + (q < 0 ? "Estás abajo " : "Te queda ") + V.plata(Math.abs(q)));
  return volver();
}

/* ---------- formularios de Mis cuentas ---------- */
const LISTA_DE = { presupuesto: "presupuestos", meta: "metas", deuda: "deudas", fijo: "fijos", ahorro: "metas", retiro: "metas", pago: "deudas", compra: "compras", tarjeta: "tarjetas" };
const FORM_DE_TAB = { presupuesto: "presupuesto", metas: "meta", deudas: "deuda", fijos: "fijo", cuotas: "compra" };

function abrirForm(tipo, id) {
  const x = id ? st[LISTA_DE[tipo]].find((i) => i.id === id) : null;
  if (id && !x) return;
  const m = (c) => montoEnCampo(c, x?.moneda === "USD");
  const usadas = new Set(st.presupuestos.map((p) => p.categoria));
  const vals = {
    presupuesto: () => x ? { categoria: x.categoria, tope: m(x.tope) } : { categoria: (st.cfg.categorias.gasto.find((c) => !c.oculta && !usadas.has(c.id)) || {}).id || "otros", tope: "" },
    meta: () => x ? { nombre: x.nombre, icono: x.icono, moneda: x.moneda, objetivo: x.objetivo > 0 ? m(x.objetivo) : "", ahorrado: m(x.ahorrado), sumar: "", corregir: false, fecha: x.fecha || "" } : { nombre: "", icono: "meta", moneda: "ARS", objetivo: "", ahorrado: "", fecha: "" },
    deuda: () => x ? { tipo: x.tipo, quien: x.quien, concepto: x.concepto, moneda: x.moneda || "ARS", total: m(x.total), pagado: m(x.pagado), vence: x.vence || "" } : { tipo: "debo", quien: "", concepto: "", moneda: "ARS", total: "", pagado: "", vence: "" },
    fijo: () => x ? { tipo: x.tipo || "gasto", modo: x.modo || "auto", nombre: x.nombre, moneda: x.moneda || "ARS", monto: m(x.monto), categoria: x.categoria, dia: String(x.dia), medio: x.medio, activo: x.activo } : { tipo: "gasto", modo: "auto", nombre: "", moneda: "ARS", monto: "", categoria: "servicios", dia: "", medio: "", activo: true },
    compra: () => x ? { detalle: x.detalle, moneda: x.moneda || "ARS", total: m(x.total), cuotas: String(x.cuotas), yaPagas: x.previas ? String(x.previas) : "", tarjeta: x.tarjeta, tarjetaNueva: "", categoria: x.categoria, proxima: "este" } :
      { detalle: "", moneda: "ARS", total: "", cuotas: "", yaPagas: "", tarjeta: st.tarjetas.length === 1 ? st.tarjetas[0].id : "", tarjetaNueva: "", categoria: "otros", proxima: "este" },
    tarjeta: () => ({ nombre: x?.nombre || "", cierre: x?.cierre ? String(x.cierre) : "", vence: x?.vence ? String(x.vence) : "" }),
    ahorro: () => ({ monto: "" }),
    retiro: () => ({ monto: "", gasto: false }),
    pago: () => ({ monto: m(restante(x)), anotar: true }),
  }[tipo]();
  st.form = { tipo, id: id || null, vals, error: "" };
  abrir("form");
}

// Devuelve un texto de error, o null si se guardó.
function guardarForm() {
  const { tipo, id, vals: v } = st.form;
  // En dólares el punto se lee distinto (leerMonto). Sumar, sacar y pagar van en la moneda de esa meta o esa deuda.
  const usd = (["ahorro", "retiro", "pago"].includes(tipo) ? st[LISTA_DE[tipo]].find((x) => x.id === id)?.moneda : v.moneda) === "USD";
  const monto = (k, nombre, { cero = false } = {}) => {
    const c = leerMonto(v[k] === "" && cero ? "0" : v[k], usd);
    if (c === null || (!cero && c <= 0)) throw "Revisá " + nombre + ": escribilo con números, por ejemplo 70.000.";
    return c;
  };
  const deshacerItem = (lista, antes, nuevo) => () => (antes ? ponerItem(lista, antes) : quitarItem(lista, nuevo.id));
  try {
    if (tipo === "presupuesto") {
      const antes = st.presupuestos.find((p) => p.id === id);
      const p = { id: id || nuevoId(), categoria: v.categoria, tope: monto("tope", "el tope") };
      ponerItem("presupuestos", p);
      mostrarAviso("Tope de " + V.nombreCat(p.categoria) + ": " + V.plata(p.tope), deshacerItem("presupuestos", antes, p));
    } else if (tipo === "meta") {
      if (!v.nombre.trim()) throw "Poné para qué ahorrás.";
      const antes = st.metas.find((x) => x.id === id);
      const queda0 = teQueda(), saldoAntes = st.cfg.saldo, platasAntes = st.cfg.platas, suma = antes && (v.sumar || "").trim() ? monto("sumar", "lo que sumás") : 0;
      // El objetivo es opcional: vacío (o 0) es una meta para ir guardando, como «Ahorros»; sin objetivo la fecha no tiene sentido.
      const objetivo = monto("objetivo", "el objetivo", { cero: true });
      const m = { ...antes, id: id || nuevoId(), nombre: v.nombre.trim(), icono: v.icono, moneda: v.moneda, objetivo, ahorrado: monto("ahorrado", "lo ahorrado", { cero: true }), fecha: objetivo ? v.fecha || "" : "", ts: antes?.ts || Date.now() };
      ponerItem("metas", m);
      // En dólares, con una plata de respaldo: si cambió «ya guardado» sin decir de dónde salió, se pregunta si está dentro de esa plata.
      const corregida = m.moneda === "USD" && !m.id.startsWith("ej_") && metaCorregida(st.cfg.platas, m.ahorrado - (antes?.moneda === "USD" ? antes.ahorrado : 0));
      if (corregida) ponerPlatas(corregida);
      // «¿Cuánto le sumás?» es lo mismo que el botón Sumar plata: la misma cuenta (sumarAMeta), hecha sobre lo que quedó guardado.
      if (suma) {
        const r = sumarAMeta(st.cfg.saldo, st.metas.find((x) => x.id === m.id), suma), saleDePlata = porMeta(st.cfg.platas, r.meta, -suma, hoy);
        ponerItem("metas", r.meta);
        if (r.saldo !== st.cfg.saldo) ponerSaldo(r.saldo);
        if (saleDePlata) ponerPlatas(saleDePlata);
        if (infoMeta(r.meta, hoy).cumplida && !infoMeta(antes, hoy).cumplida) st.metaOk = r.meta;
      }
      const $ = (n) => V.plata(n, { moneda: m.moneda === "USD" ? "US$ " : "$" });
      mostrarAviso(unir(suma ? "Sumaste " + $(suma) + " a " + m.nombre + ". Ahora tenés " + $(m.ahorrado + suma) : (antes ? "Guardada: " : "Nueva meta: ") + m.nombre, efecto(queda0)),
        () => { deshacerItem("metas", antes, m)(); if (saldoAntes && saldoAntes !== st.cfg.saldo) ponerSaldo(saldoAntes); if (platasAntes && platasAntes !== st.cfg.platas) ponerPlatas(platasAntes); });
    } else if (tipo === "deuda") {
      if (!v.quien.trim() && !v.concepto.trim()) throw "Poné quién o por qué.";
      const antes = st.deudas.find((x) => x.id === id);
      const d = { ...antes, id: id || nuevoId(), tipo: v.tipo, quien: v.quien.trim(), concepto: v.concepto.trim(), moneda: v.moneda, total: monto("total", "el monto total"), pagado: monto("pagado", "lo pagado", { cero: true }), vence: v.vence || "", ts: antes?.ts || Date.now() };
      if (d.pagado > d.total) throw "Lo pagado no puede ser más que el total.";
      ponerItem("deudas", d);
      mostrarAviso("Deuda guardada", deshacerItem("deudas", antes, d));
    } else if (tipo === "fijo") {
      if (!v.nombre.trim()) throw "Poné un nombre, por ejemplo «Alquiler».";
      const dia = Number(v.dia);
      if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw "El día tiene que ser un número del 1 al 31.";
      const antes = st.fijos.find((x) => x.id === id);
      const reactivado = v.activo && (!antes || !antes.activo);
      const f = { ...antes, id: id || nuevoId(), tipo: v.tipo, modo: v.modo, nombre: v.nombre.trim(), moneda: v.moneda, monto: monto("monto", "el monto"), categoria: v.categoria, medio: v.medio, dia, activo: !!v.activo,
        desde: reactivado || !antes ? mesDeInicio(dia, hoy) : antes.desde, hechos: antes?.hechos || [], ...(!antes && { ts: Date.now() }) };
      ponerItem("fijos", f);
      mostrarAviso("Fijo guardado. " + (f.activo ? (f.desde === hoy.slice(0, 7) ? "Empieza este mes." : "Empieza el mes que viene.") : "Está pausado."), deshacerItem("fijos", antes, f));
      revisarFijos();
    } else if (tipo === "compra") {
      if (!v.detalle.trim()) throw "Poné qué compraste, por ejemplo «Heladera».";
      const cuotas = Number(v.cuotas);
      if (!Number.isInteger(cuotas) || cuotas < 1 || cuotas > MAX_CUOTAS) throw "Las cuotas tienen que ser un número del 1 al " + MAX_CUOTAS + ".";
      const previas = v.yaPagas.trim() === "" ? 0 : Number(v.yaPagas);
      if (!Number.isInteger(previas) || previas < 0 || previas >= cuotas) throw "Las cuotas que ya pagaste tienen que ser menos que el total de cuotas.";
      const total = monto("total", "el total");
      if (total < cuotas) throw "El total es muy chico para tantas cuotas.";
      const tarjeta = tarjetaElegida(v.tarjeta, v.tarjetaNueva);
      if (!tarjeta) throw "Elegí la tarjeta o escribí una nueva.";
      const antes = st.compras.find((x) => x.id === id);
      // Compra nueva: la próxima cuota es este mes o el que viene, y de ahí se calcula cuándo fue la primera.
      const proxima = v.proxima === "sig" ? cambiarMes(hoy.slice(0, 7), 1) : hoy.slice(0, 7);
      const c = { id: id || nuevoId(), tarjeta, detalle: v.detalle.trim().slice(0, 60), categoria: v.categoria, moneda: v.moneda, total, cuotas,
        desde: antes ? antes.desde : cambiarMes(proxima, -previas), dia: antes ? antes.dia : Number(hoy.slice(8, 10)), previas, hechas: previas, ts: antes?.ts || Date.now(), mod: Date.now() };
      mostrarAviso((antes ? "Guardada: " : "Sumada: ") + c.detalle, guardarCompra(c, antes));
    } else if (tipo === "tarjeta") {
      const nombre = v.nombre.trim().slice(0, 30);
      if (!nombre) throw "Poné un nombre, por ejemplo «Visa».";
      const antes = st.tarjetas.find((x) => x.id === id);
      if (st.tarjetas.some((t) => t.id !== id && t.nombre.toLowerCase() === nombre.toLowerCase())) throw "Ya tenés una tarjeta con ese nombre.";
      const dia = (k) => { if (!v[k].trim()) return 0; const n = Number(v[k]); if (!Number.isInteger(n) || n < 1 || n > 31) throw "El cierre y el vencimiento son días del 1 al 31."; return n; };
      const cierre = dia("cierre"), vence = dia("vence");
      if (!cierre !== !vence) throw "Poné el cierre y el vencimiento, o dejá los dos vacíos.";
      const t = { id: id || nuevoId(), nombre, ts: antes?.ts || Date.now(), ...(cierre && { cierre, vence }) };
      ponerItem("tarjetas", t);
      mostrarAviso("Tarjeta guardada", deshacerItem("tarjetas", antes, t));
    } else if (tipo === "ahorro") {
      const antes = st.metas.find((x) => x.id === id), saldoAntes = st.cfg.saldo, platasAntes = st.cfg.platas, queda0 = teQueda();
      // Sumar a una meta mueve plata que ya tenés: no hace falta preguntar nada (la cuenta está en sumarAMeta, saldo.js).
      // En dólares sale de la plata de respaldo, si hay una (porMeta, respaldo.js).
      const r = sumarAMeta(st.cfg.saldo, antes, monto("monto", "el monto")), m = r.meta, saleDePlata = porMeta(st.cfg.platas, antes, antes.ahorrado - m.ahorrado, hoy);
      ponerItem("metas", m);
      if (r.saldo !== saldoAntes) ponerSaldo(r.saldo);
      if (saleDePlata) ponerPlatas(saleDePlata);
      mostrarAviso(unir("Sumaste " + V.plata(m.ahorrado - antes.ahorrado, { moneda: m.moneda === "USD" ? "US$ " : "$" }) + " a " + m.nombre + ". Ahora tenés " + V.plata(m.ahorrado, { moneda: m.moneda === "USD" ? "US$ " : "$" }), efecto(queda0)), () => { ponerItem("metas", antes); if (saldoAntes) ponerSaldo(saldoAntes); if (saleDePlata) ponerPlatas(platasAntes); });
      if (infoMeta(m, hoy).cumplida && !infoMeta(antes, hoy).cumplida) st.metaOk = m;
    } else if (tipo === "retiro") {
      const antes = st.metas.find((x) => x.id === id), saldoAntes = st.cfg.saldo, platasAntes = st.cfg.platas, queda0 = teQueda();
      const c = monto("monto", "el monto");
      const $ = (n) => V.plata(n, { moneda: antes.moneda === "USD" ? "US$ " : "$" });
      if (c > antes.ahorrado) throw "Es más de lo que tenés guardado (" + $(antes.ahorrado) + ").";
      const cot = antes.moneda === "USD" && v.gasto ? cotizar(hoy) : null;
      if (antes.moneda === "USD" && v.gasto && !cot) throw faltaDolar("apagá «Ya la gasté»");
      // La plata sale de la meta y queda para usar; si ya se gastó, además se anota el gasto. La cuenta está en sacarDeMeta (saldo.js).
      const r = sacarDeMeta(st.cfg.saldo, st.metas, antes, c);
      // De una meta en dólares, con una plata de respaldo: lo que se saca vuelve a esa plata, salvo que ya se haya gastado.
      const aLaPlata = v.gasto ? null : porMeta(st.cfg.platas, antes, c, hoy);
      ponerItem("metas", r.meta);
      if (r.saldo && r.saldo !== saldoAntes) ponerSaldo(r.saldo);
      if (aLaPlata) ponerPlatas(aLaPlata);
      let mov = null;
      if (v.gasto) {
        // Lo de una meta de ejemplo es de ejemplo, y lo que salió de una meta en dólares nunca estuvo en lo que te queda.
        mov = { id: (antes.id.startsWith("ej_") ? "ej_" : "") + nuevoId(), tipo: "gasto", monto: c, detalle: "De la meta: " + antes.nombre, categoria: "otros", medio: "", fecha: hoy, ts: Date.now(), mod: Date.now(), ...(gastoDeMetaAparte(antes) && { previo: true }) };
        if (cot) { mov.monto = aPesos(c, cot.valor); mov.usd = { monto: c, valor: cot.valor, fecha: cot.fecha, tipo: cot.tipo, fuente: cot.fuente, estimado: cot.estimado }; }
        guardarMov(mov);
      }
      const ahora = teQueda();
      mostrarAviso(unir("Sacaste " + $(c) + " de " + antes.nombre, ahora === null ? "" : ahora !== queda0 ? efecto(queda0) : "Lo que te queda no cambia"),
        () => { ponerItem("metas", antes); if (saldoAntes) ponerSaldo(saldoAntes); if (aLaPlata) ponerPlatas(platasAntes); if (mov) quitarMov(mov.id); });
    } else if (tipo === "pago") {
      const antes = st.deudas.find((x) => x.id === id), queda0 = teQueda();
      const c = monto("monto", "el monto");
      const $ = (n) => V.plata(n, { moneda: antes.moneda === "USD" ? "US$ " : "$" });
      if (c > restante(antes)) throw "Es más de lo que falta (" + $(restante(antes)) + ").";
      const me = antes.tipo === "meDeben";
      const mov = v.anotar ? movimientoDePago(antes, c, { id: nuevoId(), hoy, ahora: Date.now(), cot: antes.moneda === "USD" ? cotizar(hoy) : null, cats: st.cfg.categorias }) : null;
      if (v.anotar && !mov) throw faltaDolar("apagá «" + (me ? "Sumarlo a mi plata" : "Restarlo de mi plata") + "»");
      const d = { ...antes, pagado: antes.pagado + c };
      ponerItem("deudas", d);
      if (mov) { guardarMov(mov); preguntarSaldo([mov]); }
      mostrarAviso(unir(unir((me ? "Cobraste " : "Pagaste ") + $(c) + (restante(d) ? "" : ". ¡Saldada!"), mov ? efecto(queda0, [mov]) : teQueda() === null ? "" : "No cambia lo que te queda: elegiste no " + (me ? "sumarlo" : "restarlo")), mov ? deLaPlata(mov) : ""),
        () => { ponerItem("deudas", antes); if (mov) quitarMov(mov.id); st.dudaSaldo = null; });
    }
  } catch (e) {
    if (typeof e === "string") return e;
    throw e;
  }
  return null;
}

function borrarForm() {
  const lista = LISTA_DE[st.form.tipo];
  const x = st[lista].find((i) => i.id === st.form.id);
  const cuotas = st.form.tipo === "compra" ? movsDeCompra(st.movs, x.id) : [], saldoAntes = st.cfg.saldo, platasAntes = st.cfg.platas;
  cuotas.forEach((m) => quitarMov(m.id));
  quitarItem(lista, x.id);
  // Una meta en dólares que se borra: si de lo suyo quedaba algo por preguntar (¿está dentro de la plata de respaldo?), ya no hace falta.
  const sinPreguntar = lista === "metas" && x.moneda === "USD" && !x.id.startsWith("ej_") && metaCorregida(st.cfg.platas, -x.ahorrado);
  if (sinPreguntar) ponerPlatas(sinPreguntar);
  mostrarAviso("Borrado", () => { ponerItem(lista, x); cuotas.forEach(guardarMov); if (lista === "metas" && saldoAntes && saldoAntes !== st.cfg.saldo) ponerSaldo(saldoAntes); if (sinPreguntar) ponerPlatas(platasAntes); });
}

/* ---------- grupos ---------- */
const grupoActual = () => st.grupos.find((g) => g.id === st.grupoId);

// Guarda el grupo y pone al día mis movimientos: lo que pagué y lo que me pagaron en él (ver movimientosDeGrupo). Devuelve los que cambiaron.
// Si el grupo está conectado, el cambio se manda al servidor un ratito después (subir = false: vino del servidor).
// historial = false: lo que cambió no lo hizo esta persona (se juntó con lo de otro).
function guardarGrupo(g, subir = true, historial = subir) {
  const anterior = historial && st.grupos.find((x) => x.id === g.id);
  if (anterior) g = conHistorial(anterior, g);
  if (subir && g.sync) g = { ...g, sync: { ...g.sync, pendiente: true } };
  ponerItem("grupos", g);
  const { poner, quitar } = movimientosDeGrupo(g, st.movs, hoy, cotizar);
  poner.forEach(guardarMov);
  quitar.forEach(quitarMov);
  if (subir && g.sync) programarSubida(g.id);
  return poner;
}
// Lo que hay que decir después de tocar algo de plata en un grupo. mio: la plata salió o entró de mi bolsillo.
function efectoGrupo(g, queda0, puestos, mio = true) {
  if (!mio || !g.yo || teQueda() === null) return "";
  if (g.moneda === "USD" && mueveMiPlata(g) && !puestos.length && !cotizar(hoy)) return faltaDolar() === BUSCO_DOLAR ? "Lo que te queda cambia apenas llegue el valor del dólar" : "No cambia lo que te queda todavía: falta el valor del dólar";
  if (!mueveMiPlata(g)) return "No cambia lo que te queda: este grupo no toca tu plata";
  return efecto(queda0, puestos);
}
// Deshacer en un grupo: lo que vuelve atrás lleva la hora de ahora, para que le gane al cambio que ya viajó a los demás.
function restaurarGrupo(antes) {
  const act = st.grupos.find((x) => x.id === antes.id), ahora = Date.now();
  // Lo que se había sumado queda como borrado: si no, al juntarse con los demás volvería a aparecer.
  const re = (lista) => [...(antes[lista] || []).map((y) => { const c = act?.[lista]?.find((z) => z.id === y.id); return c && JSON.stringify(c) !== JSON.stringify(y) ? { ...y, ts: ahora } : y; }),
    ...(act?.[lista] || []).filter((z) => !z.x && !(antes[lista] || []).some((y) => y.id === z.id)).map((z) => ({ ...z, x: true, ts: ahora }))];
  const juntadas = re("juntadas");
  guardarGrupo({ ...antes, sync: act?.sync, hist: act?.hist, ts: act && JSON.stringify([act.nombre, act.moneda]) !== JSON.stringify([antes.nombre, antes.moneda]) ? ahora : antes.ts,
    miembros: re("miembros"), gastos: re("gastos"), pagos: re("pagos"), ...(juntadas.length && { juntadas }) });
  for (const m of movsDeCopia.get(antes) || []) if (st.movs.some((x) => x.id === m.id)) guardarMov({ ...m, mod: ahora });
}
// La copia para deshacer lleva también mis movimientos de ese grupo: si algo se borra y se deshace, vuelve con su hora, su categoría y su «ya estaba contado».
const movsDeCopia = new WeakMap();
function copiaGrupo(g) {
  const c = structuredClone(g);
  movsDeCopia.set(c, st.movs.filter((m) => /^(ej_)?g[xp]_/.test(m.id) && m.id.replace(/^ej_/, "").slice(3).startsWith(g.id + "_"))); // por el id: al editarlo se pierde el campo grupo
  return c;
}
// Lo que pasó en una juntada mientras la miro (o lo que cambio yo) no se marca como "nuevo".
function marcarVisto() {
  const g = grupoActual();
  if (!g || st.juntadaId == null) return;
  ponerConfig("vistos", Object.fromEntries(Object.entries({ ...(st.cfg.vistos || {}), [g.id + "|" + st.juntadaId]: Date.now() }).slice(-300)));
}
// Pone mi alias en mi persona del grupo. Devuelve el mismo grupo si no hay nada que cambiar.
function conMiAlias(g, alias) {
  const yo = g.miembros.find((m) => m.id === g.yo);
  if (!alias || !yo || yo.alias === alias) return g;
  return { ...g, miembros: g.miembros.map((m) => (m.id === yo.id ? { ...m, alias, ts: Date.now() } : m)) };
}

function irA(p) {
  history.replaceState({ p }, "");
  st.pantalla = p;
  scrollTo(0, 0);
}

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const t = document.createElement("textarea");
    t.value = texto; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); } catch { /* sin copiar */ }
    t.remove();
  }
}

async function unirCodigo(texto) {
  const corto = /G[123]:/.test(texto) ? null : buscarCodigo(texto);
  if (corto) return unirCorto(corto);
  let g;
  try { g = await decodificar(texto); }
  catch { st.compartir.error = "Ese código no es válido. Pedile que lo copie de nuevo."; dibujar(); return; }
  entrarAGrupo(g);
}

/* ---------- grupos conectados ---------- */
// Cada grupo conectado se junta con el servidor al abrir la app, al volver a ella, al recuperar internet,
// cuando otro guarda (aviso al instante) y un ratito después de cada cambio propio.
const llaves = new Map(), colas = new Map(), subidas = new Map();
// Si sacar la llave falla una vez, no queda guardado el error: la próxima se intenta de nuevo.
const llaveDe = (codigo) => { if (!llaves.has(codigo)) llaves.set(codigo, derivar(codigo).catch((e) => { llaves.delete(codigo); throw e; })); return llaves.get(codigo); };
function sincronizarGrupo(id, avisar = false) {
  const p = (colas.get(id) || Promise.resolve()).then(() => sincroUna(id, avisar));
  colas.set(id, p.catch(() => {}));
  return p;
}
function programarSubida(id) { clearTimeout(subidas.get(id)); subidas.set(id, setTimeout(() => sincronizarGrupo(id), 700)); }
const sincronizarTodos = () => st.grupos.filter((g) => g.sync).forEach((g) => sincronizarGrupo(g.id));

async function sincroUna(id, avisar) {
  const g = st.grupos.find((x) => x.id === id);
  if (!g?.sync || navigator.onLine === false) return;
  let r;
  try { r = await sincronizar(await llaveDe(g.sync.codigo), g); }
  catch (e) {
    const error = /403/.test(e.message) ? "codigo" : "red";
    const ahora = st.grupos.find((x) => x.id === id);
    if (ahora?.sync && ahora.sync.error !== error) { ponerItem("grupos", { ...ahora, sync: { ...ahora.sync, error } }); dibujar(); }
    return;
  }
  const ahora = st.grupos.find((x) => x.id === id);
  if (!ahora?.sync || ahora.sync.codigo !== g.sync.codigo) return;
  const cambioLocal = ahora !== g; // se anotó algo mientras viajaba: se junta y se vuelve a mandar
  const f = cambioLocal ? fusionar(ahora, r.g) : r.g;
  f.sync = { codigo: ahora.sync.codigo, v: r.v, ...(cambioLocal && { pendiente: true }) };
  const n = novedades(ahora, f);
  const hayNuevo = ["gastos", "pagos", "miembros"].some((k) => n[k].nuevos || n[k].cambiados);
  if (!hayNuevo && JSON.stringify(f.sync) === JSON.stringify(ahora.sync)) return;
  const queda0 = teQueda(), puestos = guardarGrupo(f, false);
  if (cambioLocal) programarSubida(id);
  // Si lo que anotó otro movió mi plata (alguien marcó que le pagué, o que me pagó), se dice siempre: el número no cambia callado.
  const movio = teQueda() !== queda0;
  if ((hayNuevo && avisar || movio) && !st.aviso) mostrarAviso(unir("Llegó algo nuevo en «" + f.nombre + "»", movio ? efecto(queda0, puestos) : ""));
  dibujar();
}

// Mientras se mira un grupo conectado, queda escuchando: si otro anota algo, aparece solo.
let escucha = null;
function vigilar() {
  const g = !document.hidden && TAB_DE[st.pantalla] === "grupos" ? grupoActual() : null;
  const quiero = g?.sync ? g.id + "|" + g.sync.codigo : "";
  if ((escucha?.clave || "") === quiero) return;
  dejarDeEscuchar();
  if (!quiero) return;
  const gid = g.id, e = (escucha = { clave: quiero, cortar: null });
  llaveDe(g.sync.codigo).then((d) => {
    if (escucha !== e) return;
    e.cortar = escuchar(d, (v) => { const x = st.grupos.find((y) => y.id === gid); if (x?.sync && v !== x.sync.v) sincronizarGrupo(gid, true); });
  });
}
function dejarDeEscuchar() { escucha?.cortar?.(); escucha = null; }

async function conectarGrupo() {
  const g = grupoActual();
  if (!g || st.compartir.conectando) return;
  st.compartir.conectando = true; st.compartir.error = ""; dibujar();
  const codigo = nuevoCodigo();
  try {
    const r = await sincronizar(await llaveDe(codigo), g);
    guardarGrupo({ ...fusionar(grupoActual() || g, r.g), sync: { codigo, v: r.v } }, false);
    mostrarAviso("¡Listo! El grupo quedó conectado.");
  } catch { if (st.compartir) st.compartir.error = "No pude conectar el grupo. Revisá que tengas internet y probá de nuevo."; }
  if (st.compartir) st.compartir.conectando = false;
  await prepararCompartir().catch(() => {});
  dibujar();
}

async function unirCorto(codigo) {
  st.compartir.error = ""; st.compartir.uniendo = true; dibujar();
  try {
    const r = await bajar(await llaveDe(codigo));
    if (!r) st.compartir.error = "No encontré un grupo con ese código. Revisá que esté bien escrito.";
    else { st.compartir.uniendo = false; return entrarAGrupo({ ...r.g, sync: { codigo, v: r.v } }); }
  } catch (e) {
    st.compartir.error = /403/.test(e.message) ? "Ese código no es de ningún grupo. Revisá que esté bien escrito." : "No pude conectarme. Revisá que tengas internet y probá de nuevo.";
  }
  if (st.compartir) st.compartir.uniendo = false;
  dibujar();
}

function entrarAGrupo(g) {
  const local = st.grupos.find((x) => x.id === g.id);
  if (local) {
    const f = fusionar(local, g);
    if (g.sync) f.sync = g.sync;
    st.unido = novedades(local, f);
    guardarGrupo(f, true, false);
    st.grupoId = f.id;
    irA("unido");
  } else {
    st.pendiente = g;
    st.errorQuien = ""; st.nombreNuevo = st.cfg.nombre || ""; st.aliasQuien = st.cfg.alias || "";
    // Si el grupo lo armó alguien solo, lo normal es sumarse; si ya hay más gente anotada, que elija.
    st.yoElegido = g.miembros.filter((m) => !m.x).length <= 1 ? "_otra" : "";
    irA("quien");
  }
  dibujar();
}

const invitacion = () => "Sumate al grupo «" + grupoActual().nombre + "» en MiGuita: " + st.compartir.link + "\n\nO en Grupos › Unirme con un código, poné: " + st.compartir.codigo;

function abrirGForm(tipo, id, vals) {
  st.gform = { tipo, id: id || null, vals, error: "" };
  st.confirmar = "";
  abrir("gform");
}

function formGasto(x) {
  const g = grupoActual(), vivos = g.miembros.filter((m) => !m.x);
  const j = x ? x.j : st.juntadaId || undefined;
  if (j) {
    const ju = (g.juntadas || []).find((y) => y.id === j);
    const gente = vivos.map((m) => m.id).filter((i) => !ju || ju.gente.includes(i));
    if (!x) return { j, t: "", m: "", pagan: g.yo && gente.includes(g.yo) ? [g.yo] : gente.slice(0, 1), pp: {}, a: gente, f: ju?.f || hoy };
    const pg = pagadores(x), varios = Object.keys(pg).length > 1;
    return { j, t: x.t, m: montoEnCampo(centavos(x.m), g.moneda === "USD"), pagan: Object.keys(pg), pp: varios ? Object.fromEntries(Object.entries(pg).map(([k, c]) => [k, montoEnCampo(c, g.moneda === "USD")])) : {}, a: [...x.a], f: x.f || hoy };
  }
  if (!x) return { t: "", m: "", p: g.yo && vivos.some((m) => m.id === g.yo) ? g.yo : vivos[0]?.id, a: vivos.map((m) => m.id), sp: "eq", w: {}, f: hoy };
  const w = {};
  for (const [k, val] of Object.entries(x.w || {})) w[k] = x.sp === "ex" ? montoEnCampo(centavos(val), g.moneda === "USD") : String(val);
  return { t: x.t, m: montoEnCampo(centavos(x.m), g.moneda === "USD"), p: x.p, a: [...x.a], sp: x.sp, w, f: x.f || hoy };
}

// Devuelve un texto de error, o null si se guardó.
function guardarGForm() {
  const { tipo, id, vals: v } = st.gform;
  const g = grupoActual(), antes = g && copiaGrupo(g), ahora = Date.now(), queda0 = teQueda(), usd = g?.moneda === "USD";
  const deshacer = () => restaurarGrupo(antes);
  if (tipo === "grupoNuevo") {
    const nombre = v.nombre.trim();
    if (!nombre) return "Ponele un nombre al grupo.";
    const filas = v.miembros.map((m, i) => ({ nombre: m.nombre.trim() || (i ? "" : st.cfg.nombre || "Yo"), alias: m.alias })).filter((m) => m.nombre);
    if (!filas.length) return "Poné tu nombre.";
    const miembros = [];
    for (const m of filas) {
      const al = validarAlias(m.alias);
      if (!al.ok) return m.nombre + ": " + al.error;
      miembros.push({ id: nuevoId(), nombre: m.nombre.slice(0, 40), alias: al.alias, ts: ahora, x: false });
    }
    const nuevo = { id: nuevoId(), nombre: nombre.slice(0, 60), moneda: v.moneda, ts: ahora, yo: miembros[0].id, loc: locPrendido(v.moneda), miembros, gastos: [], pagos: [] };
    guardarGrupo(nuevo);
    st.grupoId = nuevo.id; st.grupoTab = "gastos";
    irA("grupo");
    // Como en las mejores apps de este tipo: el grupo nace conectado y lo primero es invitar.
    st.compartir = { codigo: "", svg: "", pegado: "", error: "", escaneando: false };
    abrir("compartir");
    conectarGrupo();
    return "listo";
  }
  if (tipo === "grupoEditar") {
    if (!v.nombre.trim()) return "Ponele un nombre al grupo.";
    guardarGrupo({ ...g, nombre: v.nombre.trim().slice(0, 60), moneda: v.moneda, ts: ahora, ...(mueveMiPlata(g) && { loc: locPrendido(v.moneda) }) });
  } else if (tipo === "gasto" && v.j) {
    const total = leerMonto(v.m, usd);
    if (!total) return "Revisá cuánto salió: escribilo con números, por ejemplo 30.000.";
    if (!v.pagan.length) return "Elegí quién pagó.";
    if (!v.a.length) return "Elegí entre quiénes se divide.";
    let pp;
    if (v.pagan.length > 1) {
      const vacios = v.pagan.filter((i) => !String(v.pp[i] ?? "").trim());
      if (vacios.length > 1) return "Poné cuánto puso cada uno (podés dejar uno solo vacío).";
      const c = Object.fromEntries(v.pagan.filter((i) => !vacios.includes(i)).map((i) => [i, leerMonto(v.pp[i], usd) || 0]));
      const suma = Object.values(c).reduce((s, n) => s + n, 0);
      if (vacios.length) c[vacios[0]] = total - suma;
      if (Object.values(c).some((n) => n <= 0) || Object.values(c).reduce((s, n) => s + n, 0) !== total) return "Lo que puso cada uno suma " + V.plata(suma) + " y la compra es " + V.plata(total) + ".";
      pp = Object.fromEntries(Object.entries(c).map(([k, n]) => [k, n / 100]));
    }
    const x = { id: id || nuevoId(), t: (v.t.trim() || "Compra").slice(0, 80), m: total / 100, p: v.pagan[0], a: v.a, sp: "eq", w: {}, f: v.f || hoy, ts: ahora, x: false, por: g.yo || "", j: v.j, ...(pp && { pp }) };
    const puestos = guardarGrupo({ ...g, gastos: [...g.gastos.filter((y) => y.id !== x.id), x] });
    mostrarAviso(unir((id ? "Cambiado: " : "Sumado: ") + x.t, efectoGrupo(g, queda0, puestos, v.pagan.includes(g.yo) || puestos.length > 0)), deshacer);
  } else if (tipo === "juntada") {
    const nombre = v.nombre.trim();
    if (!nombre) return "Ponele un nombre, por ejemplo «asado del sábado».";
    if (v.gente.length < 2) return "Marcá quiénes fueron (al menos dos).";
    const ju = { id: id || nuevoId(), nombre: nombre.slice(0, 60), f: v.f || hoy, gente: v.gente, ts: ahora, x: false };
    // Si alguien ya no figura como que fue, sale de las compras de esa juntada.
    const gastos = g.gastos.map((x) => x.j === ju.id && !x.x && x.a.some((i) => !ju.gente.includes(i)) ? { ...x, a: x.a.filter((i) => ju.gente.includes(i)), ts: ahora } : x);
    guardarGrupo({ ...g, gastos, juntadas: [...(g.juntadas || []).filter((y) => y.id !== ju.id), ju] });
    if (!id) { st.juntadaId = ju.id; st.vistoAntes = ahora; history.replaceState({ p: "juntada" }, ""); st.pantalla = "juntada"; scrollTo(0, 0); return "listo"; }
  } else if (tipo === "gasto") {
    const total = leerMonto(v.m, usd);
    if (!total) return "Revisá el monto: escribilo con números, por ejemplo 41.200.";
    if (!v.a.length) return "Elegí entre quiénes se reparte.";
    const w = pesosDe(v, usd);
    if (v.sp === "pc") {
      const suma = v.a.reduce((a, i) => a + (Number(w[i]) || 0), 0);
      if (Math.abs(suma - 100) > 0.01) return "Los porcentajes suman " + Math.round(suma * 100) / 100 + "%. Tienen que sumar 100.";
    }
    if (v.sp === "ex") {
      const suma = v.a.reduce((a, i) => a + centavos(w[i] || 0), 0);
      if (suma !== total) return "Los montos suman " + V.plata(suma) + " y el gasto es " + V.plata(total) + ".";
    }
    const x = { id: id || nuevoId(), t: (v.t.trim() || "Gasto").slice(0, 80), m: total / 100, p: v.p, a: v.a, sp: v.sp, w: v.sp === "eq" ? {} : w, f: v.f || hoy, ts: ahora, x: false, por: g.yo || "" };
    const puestos = guardarGrupo({ ...g, gastos: [...g.gastos.filter((y) => y.id !== x.id), x] });
    mostrarAviso(unir((id ? "Cambiado: " : "Sumado: ") + x.t, efectoGrupo(g, queda0, puestos, v.p === g.yo || puestos.length > 0)), deshacer);
  } else if (tipo === "pago") {
    const c = leerMonto(v.m, usd);
    if (!c) return "Revisá el monto: escribilo con números.";
    if (!v.de || !v.a || v.de === v.a) return "Elegí quién paga y a quién (tienen que ser personas distintas).";
    const viejo = id && g.pagos.find((y) => y.id === id);
    const p = { id: id || nuevoId(), de: v.de, a: v.a, m: c / 100, f: v.f || hoy, ts: ahora, x: false, ...(viejo?.j && { j: viejo.j }) };
    const puestos = guardarGrupo({ ...g, pagos: [...g.pagos.filter((y) => y.id !== p.id), p] });
    mostrarAviso(unir("Pago registrado", efectoGrupo(g, queda0, puestos, p.de === g.yo || p.a === g.yo || puestos.length > 0)), deshacer);
  } else if (tipo === "persona") {
    const nombre = v.nombre.trim();
    if (!nombre) return "Poné un nombre.";
    const al = validarAlias(v.alias);
    if (!al.ok) return al.error;
    if (!id && g.miembros.filter((m) => !m.x).length >= 50) return "Un grupo puede tener hasta 50 personas.";
    const mid = id || nuevoId();
    const m = { ...(g.miembros.find((y) => y.id === mid) || { x: false }), id: mid, nombre: nombre.slice(0, 40), alias: al.alias, ts: ahora };
    if (Number.isInteger(v.pj)) m.pj = v.pj; else delete m.pj;
    if (v.cam) m.cam = v.cam; else delete m.cam;
    const nuevo = { ...g, miembros: [...g.miembros.filter((y) => y.id !== mid), m] };
    if (v.soyYo) nuevo.yo = mid; else if (g.yo === mid) delete nuevo.yo;
    guardarGrupo(nuevo);
  }
  return null;
}

function borrarGForm() {
  const { tipo, id } = st.gform;
  const g = grupoActual(), antes = copiaGrupo(g), ahora = Date.now();
  const lapida = (lista) => lista.map((y) => (y.id === id ? { ...y, x: true, ts: ahora } : y));
  if (tipo === "grupoEditar") {
    quitarItem("grupos", g.id);
    mostrarAviso("Borraste " + g.nombre + " de este celu.", () => ponerItem("grupos", antes));
    history.go(-2);
    return;
  }
  if (tipo === "juntada") {
    const fuera = (lista) => lista.map((y) => (y.j === id && !y.x ? { ...y, x: true, ts: ahora } : y));
    guardarGrupo({ ...g, juntadas: lapida(g.juntadas || []), gastos: fuera(g.gastos), pagos: fuera(g.pagos) });
    mostrarAviso("Juntada borrada", () => restaurarGrupo(antes));
    history.go(-2);
    return;
  }
  if (tipo === "gasto") guardarGrupo({ ...g, gastos: lapida(g.gastos) });
  else if (tipo === "pago") guardarGrupo({ ...g, pagos: lapida(g.pagos) });
  else if (tipo === "persona") guardarGrupo({ ...g, miembros: lapida(g.miembros) });
  mostrarAviso("Borrado", () => restaurarGrupo(antes));
  volver();
}

async function prepararCompartir() {
  const g = grupoActual();
  if (!g) return;
  // Conectado: código corto y un link (el QR lleva el link, así se abre directo con la cámara del celu).
  const link = g.sync ? location.origin + location.pathname + "#u=" + g.sync.codigo : "";
  // Si no se puede armar el código o el QR, la pantalla igual se muestra (antes, en un iPhone, se quedaba en «Conectando…» para siempre).
  const codigo = g.sync ? g.sync.codigo : await codificar(g).catch(() => "");
  const svg = codigo ? await svgQR(link || codigo).catch(() => null) : null;
  if (st.compartir && st.pantalla === "compartir") { Object.assign(st.compartir, { codigo, svg, link }); dibujar(); }
}

function cerrarCamara() {
  apagarCamara?.();
  apagarCamara = null; videoCamara = null;
  if (st.compartir) st.compartir.escaneando = false;
}

/* ---------- dólar ---------- */
const horaAhora = () => new Date().toTimeString().slice(0, 5);
// tipo: el que se pidió. Mientras se buscaba, la persona pudo haber elegido otro: cada precio queda con su nombre.
function guardarCotizacion(r, tipo) {
  const habia = !!cotizar(hoy);
  ponerItem("cotizaciones", { id: hoy + "|" + tipo, fecha: hoy, tipo, valor: r.valor, ...(r.compra && { compra: r.compra }), fuente: r.fuente, hora: horaAhora() });
  loQueEsperabaElDolar(habia);
}
// Lo que estaba en dólares y esperaba su valor (un fijo, una cuota, lo pagado en un grupo) se anota ahora, sin esperar a que se vuelva a abrir la app.
// habia: si ya había un valor para usar. En ese caso, en los grupos no quedó nada esperando: lo que la persona corrigió o borró no se toca.
function loQueEsperabaElDolar(habia) {
  if (!cotizar(hoy)) return;
  revisarFijos();
  revisarCuotas();
  if (habia) return;
  for (const g of st.grupos) if (g.moneda === "USD") movimientosDeGrupo(g, st.movs, hoy, cotizar).poner.filter((m) => !st.movs.some((x) => x.id === m.id)).forEach(guardarMov);
}
// Nadie se queda sin anotar porque falte el dólar: vale el último guardado, y si no hay ninguno se busca en el momento.
const seBuscaDolar = () => st.cfg.dolar.tipo !== "fijo" && st.cfg.dolar.fuente !== "manual";
const BUSCO_DOLAR = "Estoy buscando a cuánto está el dólar: probá de nuevo en un momento.";
const sinDolar = (o = "") => (seBuscaDolar() ? "No pude traer el valor del dólar. Probá de nuevo con internet" + (o ? ", " : " o ") + "cargalo" : "Falta el valor del dólar. Cargalo") + " en Ajustes › Dólar" + (o ? " o " + o : "") + ".";
const errorDeDolar = (t) => t === BUSCO_DOLAR || /el valor del dólar/.test(t || "");
// Lo que hay que decir cuando algo no se puede guardar porque no hay dólar. De paso lo busca. o: qué más puede hacer la persona.
let otraSalida = "";
function faltaDolar(o = "") {
  otraSalida = o;
  if (!seBuscaDolar() || navigator.onLine === false) return sinDolar(o);
  if (!buscandoDolar) actualizarDolar(true);
  return BUSCO_DOLAR;
}
// Antes de anotar algo en dólares sin tener ningún valor: espera a que llegue (o a que no se pueda) y sigue solo.
async function esperarDolar(items) {
  if (!items.some((x) => x.moneda === "USD" && !dolarPara(x.en)) || !seBuscaDolar() || navigator.onLine === false) return;
  mostrarAviso("Busco a cuánto está el dólar…");
  clearTimeout(timerAviso); // queda a la vista hasta que se sepa
  const suyo = st.aviso;
  dibujar();
  await (buscandoDolar || actualizarDolar(true));
  if (st.aviso === suyo) { st.aviso = null; dibujar(); }
}
// El dólar con el que se anota algo. Si no hay ninguno, sirve el precio de la plata de la que sale (los USDT, lo que da su app por ellos).
function dolarPara(en, fecha = hoy) {
  const c = cotizar(fecha);
  if (c) return c;
  const x = plataDe(st.cfg.platas, en === "usdt" || en === "usdc" ? en : "usd"), valor = x && x.tipo !== "usd" ? Math.round(precioDe(x, 0, st.cfg.precios || {}) * 100) : 0;
  return valor > 0 ? { valor, fecha: hoy, tipo: x.donde ? "cripto:" + x.donde : "cripto", fuente: "criptoya", estimado: true } : null;
}
// antes: el tipo de dólar que había, si la persona lo acaba de cambiar. Si del nuevo no se consigue ningún precio, se sigue con ese.
let buscandoDolar = null;
function actualizarDolar(silencio, antes = "") {
  const p = (buscandoDolar = traerDolar(silencio, antes).finally(() => { if (buscandoDolar === p) buscandoDolar = null; }));
  return p;
}
async function traerDolar(silencio, antes) {
  const { tipo, fuente } = st.cfg.dolar, pedido = (actualizarDolar.ultimo = {}), habia = !!cotizar(hoy);
  st.dolarCargando = true; st.dolarError = "";
  if (!silencio) dibujar();
  const r = await buscarDolar(tipo, fuente), elegido = st.cfg.dolar.tipo === tipo;
  if (actualizarDolar.ultimo === pedido) st.dolarCargando = false;
  if (!r && !elegido) return;
  if (!r) {
    // (A «Cripto» se entra igual: ahí adentro se elige la app, y su precio viene de otra página.)
    const vuelve = antes && tipo !== "cripto" && !cotizar(hoy) && dolarElegido({ ...st.cfg.dolar, tipo: antes }, hoy, st.cotizaciones);
    if (vuelve) { st.cfg.dolar.tipo = antes; ponerConfig("dolar", st.cfg.dolar); }
    st.dolarError = vuelve ? "No pude traer el " + dolarDicho(tipo) + ", así que sigo con el " + dolarDicho(antes) + ". Probá de nuevo con internet."
      : cotizar(hoy) ? "No se pudo traer el dólar. Se usa el último valor guardado o el que cargaste a mano." : "No pude traer el valor del dólar. Probá de nuevo con internet o escribilo a mano acá abajo.";
  } else {
    const anterior = valorPara(hoy, tipo, st.cotizaciones, 0)?.valor;
    if (!necesitaConfirmar(r.valor, anterior)) guardarCotizacion(r, tipo);
    else if (elegido) st.dolarPendiente = { ...r, anterior, tipo };
  }
  // Si alguien estaba esperando el valor para guardar algo, el cartel se va (o dice que no se pudo) y se ve a cuánto queda.
  const hay = !!cotizar(hoy), esperando = [st.hoja, st.varios, st.form].filter((x) => x && errorDeDolar(x.error));
  for (const x of esperando) x.error = hay ? "" : sinDolar(otraSalida);
  if (!silencio || esperando.length || (!habia && st.hoja) || (["dolar", "inicio", "plan", "platas"].includes(st.pantalla) && !st.hoja)) dibujar();
}

/* ---------- precios de cripto y acciones ---------- */
// Trae los precios de lo que hay en «Mis platas» (ver logic/precios.js): al abrir la app, al volver a ella, al guardar una plata y con el botón.
// forzar: todos, aunque sean de hace poco. Si ya se están buscando, espera y sigue con lo que falte.
let preciosEnCurso = null;
function actualizarPrecios(forzar = false) {
  if (preciosEnCurso) return preciosEnCurso;
  const claves = clavesDe(st.cfg.platas), pedir = forzar ? claves : vencidos(st.cfg.precios, claves);
  if (!pedir.length || navigator.onLine === false) {
    if (forzar && pedir.length) { st.preciosError = "Sin internet no puedo traer precios. Sigo con los últimos que tengo."; dibujar(); }
    return Promise.resolve();
  }
  st.preciosCargando = true; st.preciosError = "";
  if (forzar) dibujar();
  preciosEnCurso = buscarPrecios(pedir).catch(() => ({})).then((r) => {
    preciosEnCurso = null; st.preciosCargando = false;
    const ahora = clavesDe(st.cfg.platas);
    if (Object.keys(r).length) ponerConfig("precios", soloUsados(juntarPrecios(st.cfg.precios, r, hoy, Date.now(), dolarHoy()), ahora));
    const faltan = pedir.filter((k) => !r[k]);
    if (forzar && faltan.length) st.preciosError = "No pude traer el precio de " + faltan.map(codigoDe).join(", ") + ". Sigo con el último que tenga.";
    if (["inicio", "platas", "plataEd"].includes(st.pantalla) && !st.hoja) dibujar();
    // Si mientras tanto se sumó algo, se busca también eso.
    if (ahora.some((k) => !pedir.includes(k) && !st.cfg.precios?.[k])) return actualizarPrecios();
  });
  return preciosEnCurso;
}
const codigoDe = (clave) => { const [q, a, b] = clave.split("|"); return q === "c" ? a.toUpperCase() : q === "d" ? pluralDivisa(a) || a : b; };
const dolarHoy = () => cotizar(hoy)?.valor || 0;

// Guarda lo que se cargó o cambió en una plata. Con monedas o acciones, primero se fija que existan (trae su precio).
async function guardarPlataEd() {
  const f = st.plataEd, conCosas = CON_COSAS.includes(f.tipo), nombre = f.nombre.trim().slice(0, 24);
  if (f.buscando) return;
  const fallar = (t) => { f.error = t; f.buscando = false; dibujar(); };
  if (!nombre) return fallar("Ponele un nombre.");
  if ((f.mueve || "").trim()) { f.errorMueve = "Escribiste " + f.mueve.trim() + " acá: tocá «Sumar» o «Pasar a pesos», o borralo."; dibujar(); scrollTo(0, 0); return; }
  const escrito = JSON.stringify([f.cosas, f.nombre, f.donde, f.mercado]);
  const p0 = limpiarPlatas(st.cfg.platas), antes = p0.items.find((x) => x.id === f.id);
  const item = { id: f.id || "p_" + nuevoId().slice(0, 10), tipo: f.tipo, nombre, moneda: f.moneda, monto: 0, color: antes ? antes.color : colorLibre(p0.items, f.tipo), fecha: hoy,
    ...(CON_APP.includes(f.tipo) && { donde: appValida(f.donde) }), ...(f.tipo === "acc" && { mercado: f.mercado }) };
  if (conCosas) {
    const juntas = new Map();
    for (const c of f.cosas) {
      if (!c.t.trim() && !c.n.trim()) continue;
      const t = leerTicker(c.t, f.tipo), n = leerCantidad(c.n);
      if (!t) return fallar((c.t.trim() ? "Revisá «" + c.t.trim() + "»: poné" : "Poné") + " el código, por ejemplo " + (f.tipo === "acc" ? "AAPL." : "BTC."));
      if (!n) return fallar("Poné cuántas tenés de " + t + ", por ejemplo 0,015.");
      juntas.set(t, (juntas.get(t) || 0) + n);
    }
    if (!juntas.size) return fallar(f.tipo === "acc" ? "Poné al menos una acción y cuántas tenés." : "Poné al menos una moneda y cuántas tenés.");
    item.cosas = [...juntas].map(([t, n]) => ({ t, n }));
    // Un código mal escrito quedaría sin precio para siempre: se avisa una vez y, si insiste, se guarda igual.
    // Se guarda antes de buscar: si la persona sale de la pantalla mientras tanto, ya está, y no queda repetida.
    const claves = clavesDe({ items: [item] }).filter((k) => !st.cfg.precios?.[k]), clave = claves.join();
    if (claves.length && f.insiste !== clave && navigator.onLine !== false) { f.id = item.id; f.antes ??= { p: p0, nueva: !antes }; ponerEnPlatas({ ...item, moneda: "USD", monto: antes?.monto || 0 }); }
    if (claves.length && f.insiste !== clave && navigator.onLine !== false) {
      f.error = ""; f.buscando = true; dibujar();
      const r = await buscarPrecios(claves).catch(() => ({}));
      f.buscando = false;
      if (f.borrada) return dibujar();
      if (Object.keys(r).length) ponerConfig("precios", juntarPrecios(st.cfg.precios, r, hoy, Date.now(), dolarHoy()));
      // Si corrigió algo mientras se buscaba, se guarda lo de ahora. Si ya salió de la pantalla, se guarda igual lo que había al tocar Guardar.
      const sigue = st.plataEd === f && st.pantalla === "plataEd", sin = claves.filter((k) => !r[k]);
      if (sigue && JSON.stringify([f.cosas, f.nombre, f.donde, f.mercado]) !== escrito) return guardarPlataEd();
      if (sin.length && sigue) { f.insiste = sin.join(); return fallar("No encontré el precio de " + sin.map(codigoDe).join(", ") + ". Fijate si el código es ese. Si está bien, es que no lo tengo: tocá Guardar de nuevo, lo guardo igual y sumo lo demás."); }
    }
    const v = plataEnPesos(item, dolarHoy(), st.cfg.precios);
    item.moneda = "USD"; item.monto = v && dolarHoy() ? Math.round(v * 100 / dolarHoy()) : 0;
  } else {
    const c = leerMonto(f.monto, f.moneda !== "ARS");
    if (c === null || c < 0) return fallar("Escribí cuánto tenés con números, por ejemplo 1.200.");
    // Si no tocó el número, queda el que estaba (el de la plata de respaldo puede tener más decimales que los que se ven). Si lo cambió,
    // ese número es lo que hay: lo que la app había movido sola antes ya no se deshace (desde).
    // Cambiarle la moneda es como escribirla de nuevo: 480 euros que pasan a ser 480 reales ya no tienen nada que ver con lo anotado antes.
    const igual = !!antes && Math.round(antes.monto) === c, otraMoneda = !!antes && antes.moneda !== item.moneda;
    item.monto = igual ? antes.monto : c;
    if (igual) item.fecha = antes.fecha;
    if (antes && (!igual || otraMoneda)) item.desde = Date.now(); else if (antes?.desde) item.desde = antes.desde;
    if (antes?.mano) item.mano = antes.mano; // cuándo se tocó a mano («Sumar», una meta): lo mira vinculo.js al juntar
  }
  // Mientras se buscaba el precio pudo llegar un cambio de otro dispositivo: se parte de lo de ahora.
  const p = f.antes?.p || limpiarPlatas(st.cfg.platas), nueva = f.antes ? f.antes.nueva : !antes;
  ponerEnPlatas(item);
  // La plata nueva queda a la vista, así se entiende enseguida para qué sirven los puntitos.
  if (nueva) ponerConfig("vistaPlata", item.id);
  mostrarAviso((nueva ? "Sumada: " : "Guardada: ") + nombre, () => ponerPlatas(p));
  actualizarPrecios();
  if (st.plataEd === f && st.pantalla === "plataEd") volver(); else dibujar();
}
function ponerEnPlatas(item) {
  const p = limpiarPlatas(st.cfg.platas), esta = p.items.some((x) => x.id === item.id);
  ponerPlatas({ ...p, items: esta ? p.items.map((x) => (x.id === item.id ? item : x)) : [...p.items, item] });
}
// Abre una plata para cambiarla. extra: lo que ya se sabe («cambié 50 usdt a 75000»).
function editarPlata(id, extra = {}) {
  const x = limpiarPlatas(st.cfg.platas).items.find((y) => y.id === id);
  if (!x) return;
  st.plataEd = { id: x.id, tipo: x.tipo, nombre: x.nombre, moneda: x.moneda, monto: montoEnCampo(x.monto, enOtraMoneda(x)), error: "", donde: x.donde || "", mercado: x.mercado || "us",
    cosas: x.cosas?.length ? x.cosas.map((c) => ({ t: c.t, n: textoCantidad(c.n, true) })) : [{ t: "", n: "" }], mueve: "", pesos: "", ...extra };
  abrir("plataEd");
}
// «cambié 50 usdt a 75000» no es un gasto: se abre esa plata con todo puesto, para tocar «Pasar a pesos». Sin esa plata cargada, se explica dónde va.
// Si en la misma frase había algo más («… y gasté 20000 en nafta»), eso queda escrito en Inicio para anotarlo después.
function abrirCambio({ cambio: { que, monto, pesos }, resto }) {
  st.quedaEscrito = resto;
  const solas = limpiarPlatas(st.cfg.platas).items.filter((x) => !x.cosas), items = solas.filter((x) => x.moneda === "USD");
  const x = esDivisa(que) ? solas.find((y) => y.tipo === "div" && y.moneda === que) : items.find((y) => y.tipo === que) || (que === "usd" ? items[0] : null);
  if (!x) {
    mostrarAviso("Cambiar " + (esDivisa(que) ? pluralDivisa(que) : "dólares o USDT") + " a pesos no es un gasto ni un ingreso. Sumá acá los que tenés y, desde ahí, tocá «Pasar a pesos».");
    abrir("platas"); return;
  }
  // El número puede ser el total («a 75000») o a cuánto se los pagaron («a 1500»): se mira cuál se parece al precio de hoy.
  const uno = plataEnPesos({ ...x, monto: 100 }, dolarHoy(), st.cfg.precios), cerca = (a, b) => b && a > b / 2 && a < b * 2;
  const total = !pesos ? 0 : cerca(pesos, uno) && monto !== 100 ? Math.round(pesos * monto / 100) : !uno || cerca(pesos, uno * monto / 100) ? pesos : 0;
  editarPlata(x.id, { mueve: montoEnCampo(monto, true), pesos: total ? montoEnCampo(total) : "" });
}

/* ---------- seguridad ---------- */
async function terminarPin(secreto) {
  const f = st.pinFlujo;
  const error = validarPin(secreto, f.modo);
  if (error) { f.error = error; f.actual = ""; return; }
  if (f.paso === 1) { f.primero = secreto; f.actual = ""; f.paso = 2; f.error = ""; return; }
  if (secreto !== f.primero) { st.pinFlujo = { modo: f.modo, paso: 1, primero: "", actual: "", error: "No coinciden. Empezá de nuevo." }; return; }
  f.error = "Cifrando tus datos…"; dibujar();
  if (st.seguridad) await base.cambiarSecreto(secreto, f.modo); else await base.activarSeguridad(secreto, f.modo);
  st.seguridad = base.seguridad;
  st.pinFlujo = null;
  st.segMsg = "Listo: tus datos quedaron cifrados. Hacé una copia de seguridad por si te olvidás.";
}

// Al volver a la app: se tapa en multitarea y se bloquea según lo elegido.
let ocultaDesde = 0;
let toques = 0, chisteTimer = 0, toquesTimer = 0;
document.addEventListener("visibilitychange", async () => {
  if (document.hidden) {
    ocultaDesde = Date.now();
    if (st.cfg.tapar) document.body.classList.add("tapado");
    dejarDeEscuchar();
    cortarEscucha();
    if (st.seguridad?.bloqueo === "salir") await base.terminar();
    return;
  }
  document.body.classList.remove("tapado");
  const seg = st.seguridad;
  const minutos = seg ? (seg.bloqueo === "salir" ? 0 : Number(seg.bloqueo)) : Infinity;
  if (fechaLocal() !== hoy || Date.now() - ocultaDesde >= minutos * 60000) { await base.terminar(); location.reload(); return; }
  vigilar();
  sincronizarTodos();
  vigilarVinculo();
  sincronizarVinculo();
  programarAvisos();
  preciosAlDia();
});
// El dólar y los precios de cripto y acciones, si ya pasó un rato desde los últimos.
function preciosAlDia() {
  if (navigator.onLine === false) return;
  if (!st.dolarCargando && tocaActualizar(st.cfg.dolar, st.cotizaciones, hoy, horaAhora())) actualizarDolar(true);
  actualizarPrecios();
}
addEventListener("online", () => { sincronizarTodos(); sincronizarVinculo(); preciosAlDia(); });
// Si la app queda abierta pasada la medianoche, se recarga con el día nuevo (salvo que esté anotando algo).
setInterval(async () => {
  if (fechaLocal() !== hoy && !st.hoja && !document.hidden) { await base.terminar(); location.reload(); }
}, 60000);

/* ---------- tu mes en MiGuita ---------- */
function abrirTuMes(mes) {
  st.tuMes = { mes, montos: false };
  // Ya no hace falta avisar de este mes.
  if ((st.cfg.mesVisto || "") < mes && mes < hoy.slice(0, 7)) ponerConfig("mesVisto", mes);
  abrir("tuMes");
  prepararTuMes();
}
async function prepararTuMes() {
  const t = st.tuMes;
  if (t.descarga) URL.revokeObjectURL(t.descarga);
  Object.assign(t, { url: "", descarga: "", archivo: null });
  const d = datosDelMes(st.movs, st.dias, t.mes, V.movsGasto());
  const r = await armarTarjeta(d, {
    titulo: V.mesTexto(t.mes) + " " + t.mes.slice(0, 4), hastaHoy: t.mes === hoy.slice(0, 7), montos: t.montos, nombreCat: V.nombreCat,
    estado: V.estadoDelMes(t.mes, resumenMes(V.movsGasto(), referencia(t.mes, hoy))), chiste: chisteDelMes(t.mes, d.top[0]?.id, elegirDelMes),
  });
  if (st.tuMes !== t) return;
  const nombre = "MiGuita-" + V.mesTexto(t.mes).toLowerCase() + "-" + t.mes.slice(0, 4) + ".png";
  const archivo = new File([r.blob], nombre, { type: "image/png" });
  Object.assign(t, { url: r.url, nombre, archivo, descarga: URL.createObjectURL(archivo), compartible: !!navigator.canShare?.({ files: [archivo] }) });
  if (st.pantalla === "tuMes") dibujar();
}

/* ---------- copias ---------- */
async function crearCopia() {
  const f = st.copiaFlujo;
  if (f.c1.length < 8) { f.error = "La contraseña tiene que tener 8 caracteres o más."; return; }
  if (f.c1 !== f.c2) { f.error = "Las dos contraseñas no coinciden."; return; }
  f.trabajando = true; f.error = ""; dibujar();
  const texto = await armarCopia(base.leerEstado(), f.c1);
  const nombre = "MiGuita-copia-" + hoy + ".miguita";
  const archivo = new File([texto], nombre, { type: "application/json" });
  ponerConfig("copias", { ...st.cfg.copias, ultima: new Date().toISOString() });
  st.copiaFlujo = { paso: "listo", nombre, archivo, url: URL.createObjectURL(archivo), compartible: !!navigator.canShare?.({ files: [archivo] }) };
}
async function leerCopia() {
  const f = st.copiaFlujo;
  if (!f.texto) { f.error = "Elegí el archivo de la copia."; return; }
  f.trabajando = true; f.error = ""; dibujar();
  try {
    const { datos, creada } = await abrirCopia(f.texto, f.c1);
    const d = migrar(datos);
    f.datos = d; f.creada = creada;
    f.resumen = { movs: d.movs.length, grupos: d.grupos.length };
  } catch (e) { f.error = e.message; }
  f.trabajando = false;
}

// La copia trae la conexión con los otros dispositivos de cuando se hizo: la que vale es la de ahora (ver vinculoAlRestaurar).
async function restaurarCopia(datos) {
  const conDatos = !!st.cfg.saldo || [st.movs, st.grupos, ...PLAN.map((l) => st[l])].some((l) => l.some((x) => !x.id.startsWith("ej_")));
  const { vinculo, ...config } = datos.config, sigue = vinculoAlRestaurar(st.cfg.vinculo, vinculo, conDatos);
  cortarEscucha();
  await base.reemplazarTodo({ ...datos, config: { ...config, ...(sigue && { vinculo: sigue }) } });
  location.reload();
}

/* ---------- navegación (el botón "atrás" del celu también funciona) ---------- */
// Las pantallas de una categoría guardan en el historial de cuál eran: así una vieja (de otra categoría) no se aplica a la de ahora.
const DE_CATEGORIA = ["editarCat", "elegirIconoCat", "dibujoCat"];
const catActual = () => (st.editCat ? st.editCat.tipo + "|" + st.editCat.id : "");
function abrir(p) {
  history.pushState(DE_CATEGORIA.includes(p) ? { p, cat: catActual() } : { p }, "");
  st.pantalla = p;
  st.confirmar = "";
  scrollTo(0, 0);
}
// Si el historial no coincide con lo que se ve (después de recargar, o cuando una pantalla se cambió por otra), «‹» va a la de arriba.
const ARRIBA = { dibujoCat: "elegirIconoCat", elegirIconoCat: "editarCat", editarCat: "categorias", aprendidas: "categorias", categorias: "personalizacion" };
function volver() {
  if (history.state?.p === st.pantalla && TAB_DE[st.pantalla]) history.back();
  else { st.pantalla = pantallaValida(ARRIBA[st.pantalla] || TAB_DE[st.pantalla] || "inicio"); dibujar(); }
}
// Las pantallas de una categoría necesitan saber cuál se edita (y la de dibujar, el dibujo): después de recargar no están en memoria,
// y si lo que se edita es un medio de pago, no tiene ícono. En esos casos, a la lista.
function pantallaValida(p) {
  if (p === "editarCat" && !st.editCat) return "categorias";
  if ((p === "elegirIconoCat" || p === "dibujoCat") && (!st.editCat || st.editCat.tipo === "medios")) return "categorias";
  if (p === "dibujoCat" && !st.dibujo) return "elegirIconoCat";
  return p;
}
function abrirHoja(datos) {
  history.pushState({ p: st.pantalla, hoja: 1 }, "");
  st.confirmar = "";
  st.hoja = {
    modo: "nuevo", id: null, tipo: "gasto", expr: "", tocada: true, centavos: 0,
    categoria: "super", medio: "", fecha: hoy, detalle: "", error: "", moneda: "ARS", ...datos,
  };
  dibujar();
  raiz.querySelector(".sheet [data-act=tecla]")?.focus();
}
function cerrarHoja() {
  if (history.state?.hoja) history.back();
  else { st.hoja = null; dibujar(); }
}
addEventListener("popstate", (e) => {
  if (st.ayuda) st.ayuda = "";
  else if (st.hoja) st.hoja = null;
  else if (st.festejo) st.festejo = null;
  else {
    let p = e.state?.p || "inicio";
    // Una pantalla de otra categoría (o de antes de recargar): a la lista. El historial no se toca: «‹» igual va a la de arriba (volver).
    if (DE_CATEGORIA.includes(p) && e.state?.cat !== catActual()) p = "categorias";
    st.pantalla = pantallaValida(p);
  }
  st.confirmar = "";
  dibujar();
});
history.replaceState({ p: "inicio" }, "");

/* ---------- dibujar ---------- */
function dibujar() {
  respaldoAlDia();
  const letra = window.__miguitaLetra?.();
  document.body.className = st.cfg.tema + (st.cfg.movimiento ? " motion" : "") + (letra ? " letra-" + letra : "");
  document.querySelector('meta[name="theme-color"]').content = st.cfg.tema === "dark" ? "#33211A" : "#E2C9A0";
  const P = {
    ...V,
    plan: VP.plan,
    form: VP.formulario,
    grupos: VG.lista,
    grupo: VG.unGrupo,
    juntada: VG.juntada,
    historial: VG.historial,
    tuMes: tuMesVista,
    gform: VG.formulario,
    compartir: VG.compartir,
    unido: VG.unido,
    quien: VG.quien,
    whatsapp: VG.whatsapp,
    notif: VA.notif,
    seguridad: VA.seguridad,
    dolar: VA.dolar,
    copias: VA.copias,
    dispositivos: VA.dispositivos,
    comentario: VA.comentario,
    privacidad: VA.privacidad,
    personalizacion: V.personalizacion,
    plata: V.cargarPlata,
    platas: VPL.platas,
    plataEd: VPL.plataEd,
    instalar: VI.instalar,
    yaInstalada: VI.yaInstalada,
    grabar: VV.grabar,
    revisar: VV.revisar,
    tutorial: VI.tutorial,
    importar: importarVista,
    mudanza: mudanza.pantalla,
  };
  if (st.pantalla !== "compartir" && apagarCamara) cerrarCamara();
  if (st.pantalla !== "grabar") cortarGrabacion();
  avanzarGuia();
  vigilar();
  const tab = TAB_DE[st.pantalla] || st.pantalla;
  const foco = document.activeElement?.dataset?.act;
  const enCampo = foco && /^(buscar|nombre|catNombre|catClaves|detalle|campo|gcampo|gPersona|gPeso|gPP|nombreNuevo|aliasQuien|miAlias|platCampo|platCosa)$/.test(foco) ? { act: foco, k: document.activeElement.dataset.k, i: document.activeElement.dataset.i, pos: document.activeElement.selectionStart } : null;
  // Se cambia solo lo que cambió: lo que se está escribiendo, el foco y el lugar donde estabas siguen ahí (ver parche.js).
  parchar(raiz, `<main class="scr" id="pantalla">` +
    (st.versionNueva ? `<div class="snack pp nueva" role="status"><span>Hay una versión nueva de MiGuita</span><button class="btnmini" data-act="actualizarApp">Actualizar</button></div>` : "") +
    `${P[st.pantalla]()}</main>` +
    (SIN_BARRA.includes(st.pantalla) || (st.pantalla === "instalar" && st.desdePrimera) ? "" : `<nav class="nav" aria-label="Secciones">` + PESTANAS.map(([k, t]) =>
      `<button data-act="ir" data-v="${k}"${k === tab ? ' aria-current="page"' : ""}>${k === "mas" ? RUEDITA : Art.navIcon(k)}${t}</button>`).join("") + "</nav>") +
    (st.hoja ? V.hoja() : "") +
    (st.ayuda === "noEncuentro" ? V.ayudaHoja(VI.noEncuentro()) : st.ayuda === "ia" ? V.ayudaHoja(hojaIA()) : st.ayuda ? V.ayuda(st.ayuda) : "") +
    (guiaVisible() ? V.guia() : "") +
    (st.festejo ? V.festejo(st.festejo) : "") +
    (st.metaOk ? VP.metaLograda(st.metaOk) : "") +
    (st.aviso && !st.hoja && !st.ayuda && !SIN_BARRA.includes(st.pantalla) ? `<div class="snack pp" role="status"><span>${esc(st.aviso.texto)}</span>${st.aviso.deshacer ? `<button class="btnmini" data-act="deshacer">Deshacer</button>` : ""}</div>` : ""));
  raiz.querySelectorAll(".pp").forEach((e) => { if (!e.style.getPropertyValue("--dl")) e.style.setProperty("--dl", (-Math.random() * 2.5).toFixed(2) + "s"); });
  ponerGuia();
  if (st.quedaEscrito && st.pantalla === "inicio") { const r = raiz.querySelector("#rapido"); if (r && !r.value) r.value = st.quedaEscrito; st.quedaEscrito = ""; }
  // La cámara sigue andando aunque se redibuje la pantalla.
  if (videoCamara) { const v = raiz.querySelector("video.cam"); if (v && v !== videoCamara) v.replaceWith(videoCamara); }
  if (enCampo && document.activeElement?.dataset?.act !== enCampo.act) {
    const el = raiz.querySelector(`[data-act="${enCampo.act}"]${enCampo.k ? `[data-k="${CSS.escape(enCampo.k)}"]` : ""}${enCampo.i ? `[data-i="${enCampo.i}"]` : ""}`);
    if (el) { el.focus(); try { el.setSelectionRange(enCampo.pos, enCampo.pos); } catch { /* fecha */ } }
  }
  ponerSiguiente();
}

// Teclado del celu: "Siguiente" pasa al próximo campo de la pantalla y en el último dice "Listo" y lo cierra.
// (Los formularios con botón propio, como Anotar o el PIN, se mandan con Enter como siempre.)
function camposDeTexto() {
  return [...raiz.querySelectorAll("input, textarea")].filter((el) => !el.disabled && !el.readOnly && !el.closest("form") &&
    !["hidden", "file", "checkbox", "radio", "date", "range"].includes(el.type) && el.offsetParent !== null);
}
function ponerSiguiente() {
  const cs = camposDeTexto();
  cs.forEach((el, i) => { if (el.tagName === "INPUT") el.enterKeyHint = i < cs.length - 1 ? "next" : "done"; });
}
raiz.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.tagName !== "INPUT" || e.target.closest("form") || e.isComposing) return;
  const cs = camposDeTexto(), i = cs.indexOf(e.target);
  if (i < 0) return;
  e.preventDefault();
  if (cs[i + 1]) cs[i + 1].focus(); else e.target.blur();
});

/* ---------- eventos ---------- */
raiz.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (e.target.dataset.form === "pinClave") {
    await terminarPin(raiz.querySelector("#pinClave").value);
    return dibujar();
  }
  const campo = raiz.querySelector("#rapido"), txt = campo.value.trim();
  if (!txt) return abrirHoja();
  campo.value = ""; campo.blur();
  const aprendidas = st.cfg.aprendidas || {}, p = leerTexto(txt, st.cfg.categorias, aprendidas);
  st.error = ""; st.dudaMonto = null; st.dudaCat = null;
  const cambio = leerCambioYResto(txt);
  if (cambio) { abrirCambio(cambio); return dibujar(); }
  let varios = leerVarios(txt, st.cfg.categorias, aprendidas), uno = p;
  const enUsd = (varios.length > 1 ? varios : uno ? [uno] : []).filter((x) => x.moneda === "USD");
  if (enUsd.length) await esperarDolar(enUsd);
  // Lo escrito en otra moneda («20 euros cena») se pasa a pesos antes de seguir. Si no se puede traer su valor, no se anota nada.
  if ((varios.length > 1 ? varios : uno ? [uno] : []).some((x) => esDivisa(x.moneda))) {
    const r = await sinOtrasMonedas(varios.length > 1 ? varios : [uno]);
    if (r.falta) { st.error = "No pude traer el valor del " + nombreDivisa(r.falta) + ". Probá de nuevo con internet, o escribilo en pesos."; st.quedaEscrito = txt; return dibujar(); }
    if (varios.length > 1) varios = r; else uno = r[0];
  }
  if (varios.length > 1) { st.varios = { items: varios, texto: txt, voz: false, editando: null, error: "" }; abrir("revisar"); return dibujar(); }
  // Sin monto: se abre la hoja con lo que escribió, para que solo ponga cuánto fue.
  if (!uno) return abrirHoja(leerSinMonto(txt, st.cfg.categorias, aprendidas));
  if (uno.opciones) { st.dudaMonto = { p: uno, texto: txt }; return dibujar(); }
  anotarRapido(uno);
  dibujar();
});

// Lo que se escribió o se dijo en otra moneda (euros, reales, pesos chilenos o uruguayos) pasa a pesos con la cotización del día, y lo
// original queda entre paréntesis en el detalle: «Cena (€ 20)». La cuenta está en logic/divisas.js. Devuelve la lista con todo en pesos
// o en dólares, o { falta: "EUR" } si no hay con qué hacer la cuenta (sin internet y sin un valor guardado).
// Cada uno lleva además lo original (div: { m: "EUR", n }): si la persona tiene una plata en esa moneda, sale de ahí y no de sus pesos
// (logic/respaldo.js). Ahí los pesos son solo para Resumen, así que si no llega la cotización alcanza con el último precio de esa plata.
async function sinOtrasMonedas(items) {
  const otras = [...new Set(items.filter((x) => esDivisa(x.moneda)).map((x) => x.moneda))];
  if (!otras.length) return items;
  if (otras.some((m) => tocaBuscar(st.cfg.divisas, m)) && navigator.onLine !== false) {
    // Puede tardar unos segundos: que se vea que está haciendo algo.
    mostrarAviso("Busco a cuánto está el " + nombreDivisa(otras[0]) + "…"); dibujar();
    const d = await buscarDivisas();
    if (d) ponerConfig("divisas", d);
    st.aviso = null;
  }
  const out = [];
  for (const x of items) {
    if (!esDivisa(x.moneda)) { out.push(x); continue; }
    const suya = plataDe(st.cfg.platas, x.moneda), enSuPlata = suya ? plataEnPesos({ ...suya, monto: x.monto }, dolarHoy(), st.cfg.precios) : null;
    const pesos = divisaEnPesos(x.monto, x.moneda, st.cfg.divisas, dolarHoy()) ?? (enSuPlata > 0 ? Math.max(100, Math.round(enSuPlata / 100) * 100) : null);
    if (pesos === null) return { falta: x.moneda };
    const { moneda, opciones, ...resto } = x;
    // (Comprar o guardar esa moneda, «compré 100 euros», no es gastarla: sin div, así no sale de la plata en euros.)
    out.push({ ...resto, monto: pesos, detalle: ((x.detalle || "") + " (" + enDivisa(x.monto, x.moneda) + ")").trim(), ...(!x.deLaMoneda && { div: { m: x.moneda, n: x.monto } }) });
  }
  return out;
}

/* ---------- la guía de la primera vez ---------- */
const guiaVisible = () => st.guiaPaso !== null && st.pantalla === "inicio" && !st.hoja && !st.dudaMonto && !st.dudaCat && !st.ayuda;
function terminarGuia() { st.guiaPaso = null; ponerConfig("guiaHecha", true); }
// El paso 1 arranca solo cuando quedó anotado el primer gasto, de la forma que sea.
function avanzarGuia() { if (st.guiaPaso === 0 && st.pantalla === "inicio" && !st.hoja && st.movs.length > st.guiaBase) st.guiaPaso = 1; }
// Ilumina lo que se está explicando y pone el globo donde no lo tape. Con el teclado abierto, el globo sube.
function ponerGuia() {
  if (!guiaVisible()) return;
  const objetivo = st.guiaPaso === 0 ? raiz.querySelector("[data-form=rapido]") : st.guiaPaso === 1 ? raiz.querySelector("[data-guia=mov]")?.closest(".card") : raiz.querySelector(".nav");
  const globo = raiz.querySelector(".guia-globo");
  if (!objetivo || !globo) return;
  objetivo.classList.add("luz");
  const acomodar = () => {
    const conTeclado = st.guiaPaso === 0 && document.activeElement?.id === "rapido";
    globo.classList.toggle("sin-dibujo", conTeclado);
    // Con la letra agrandada, lo que se mide viene en píxeles de pantalla y lo que se escribe, en píxeles de la app.
    const z = raiz.currentCSSZoom || 1, r = objetivo.getBoundingClientRect(), alto = globo.getBoundingClientRect().height, visible = visualViewport?.height || innerHeight;
    const debajo = r.bottom + 16, arriba = r.top - alto - 16;
    globo.style.top = Math.max(8, st.guiaPaso === 2 || conTeclado || debajo + alto > visible ? arriba : debajo) / z + "px";
  };
  acomodar();
  guiaAcomodar = acomodar;
  const campo = raiz.querySelector("#rapido");
  if (campo && !guiaEscucha.has(campo)) {
    guiaEscucha.add(campo);
    campo.addEventListener("focus", () => setTimeout(() => guiaAcomodar(), 250));
    campo.addEventListener("blur", () => setTimeout(() => guiaAcomodar(), 100));
  }
  visualViewport?.addEventListener("resize", acomodar, { once: true });
}
const guiaEscucha = new WeakSet();
let guiaAcomodar = () => {};

/* ---------- preguntarle a una IA ---------- */
function textoIA() {
  const d = st.cfg.dolar;
  return resumenParaIA({ movs: V.movsGasto(), fijos: st.fijos, compras: st.compras, hoy, dolar: dolarElegido(d, hoy, st.cotizaciones)?.valor || 0, nombreCat: V.nombreCat, nombreMes: V.mesTexto, formatear });
}
const hojaIA = () => `<b class="ayuda-t">Preguntale a una IA</b><span class="ayuda-x">Se copia un resumen de tus gastos por categoría, sin el detalle de cada uno. Vos elegís dónde pegarlo. Desde acá no se manda nada.</span>` +
  `<div class="vista-ia">${esc(textoIA())}</div><button class="btn pp w grande" data-act="copiarIA">Copiar</button><button class="link chico" data-act="cerrarAyuda">Ahora no</button>`;

/* ---------- hablar en vez de escribir ---------- */
// Al pasar de gasto a ingreso (o al revés) la categoría también cambia de lista.
const leerSinMontoCat = (detalle, tipo) => adivinarCategoria(detalle, paraAdivinar(st.cfg.categorias, tipo));
// Anota todo lo de la lista junto, con un solo deshacer.
function anotarVarios() {
  const r = st.varios;
  if (r.editando) { r.error = "Tocá «Listo» en el que estás cambiando."; return false; }
  if (r.items.some((x) => x.moneda === "USD" && !dolarPara(x.en))) { r.error = faltaDolar(); return false; }
  const antes = infoRacha(st.movs, st.dias, hoy), ahora = Date.now();
  const olvidar = r.items.filter((x) => x.ensenar).map((x) => aprender(x.detalle, x.categoria));
  // en: si se dijo «usdt» o «usdc» (queda en usd.en: de eso depende de qué plata sale; ver logic/respaldo.js).
  // deLaMoneda: es comprar o guardar esa moneda, no gastarla (queda como sinPlata: no sale de la plata de esa moneda).
  const movs = r.items.map(({ moneda, revisar, ensenar, en, deLaMoneda, ...p }, i) => {
    const mov = { id: nuevoId(), ...p, medio: p.medio || "", fecha: hoy, ts: ahora + i, mod: ahora, ...(deLaMoneda && { sinPlata: true }) };
    if (moneda === "USD") { const dolar = dolarPara(en); mov.usd = { monto: p.monto, valor: dolar.valor, fecha: dolar.fecha, tipo: dolar.tipo, fuente: dolar.fuente, estimado: dolar.estimado, ...(en && { en }) }; mov.monto = aPesos(p.monto, dolar.valor); }
    return mov;
  });
  movs.forEach(guardarMov);
  preguntarSaldo(movs);
  st.mes = hoy.slice(0, 7);
  st.varios = null;
  const soloGastos = movs.every((m) => m.tipo === "gasto");
  // Si algo entró o salió de otra plata (lo anotado en su moneda, o lo que faltó en pesos), se dice de cuál.
  const dePlatas = [...new Set(movs.map(deLaPlata).filter(Boolean))].slice(0, 2).join(". ");
  mostrarAviso(unir(movs.length === 1 ? "Anotado" : "Anoté " + movs.length + (soloGastos ? " gastos" : " movimientos"), dePlatas), () => { movs.forEach((m) => quitarMov(m.id)); olvidar.forEach((f) => f()); });
  revisarFestejo(antes);
  avisarPresupuesto();
  return true;
}

// Guarda lo escrito en Inicio. Si no se supo la categoría, pregunta y la próxima vez ya la sabe.
function anotarRapido({ opciones, moneda, en, deLaMoneda, ...p }) {
  const mov = { id: nuevoId(), ...p, medio: p.medio || "", fecha: hoy, ts: Date.now(), mod: Date.now(), ...(deLaMoneda && { sinPlata: true }) };
  if (moneda === "USD") {
    const c = dolarPara(en);
    if (!c) return abrirHoja({ ...p, en, sinPlata: deLaMoneda, expr: enTeclado(p.monto), moneda: "USD", error: sinDolar() });
    mov.usd = { monto: p.monto, valor: c.valor, fecha: c.fecha, tipo: c.tipo, fuente: c.fuente, estimado: c.estimado, ...(en && { en }) };
    mov.monto = aPesos(p.monto, c.valor);
  }
  anotar(mov);
  if (quedoSinCategoria(p)) st.dudaCat = { id: mov.id, detalle: p.detalle, tipo: p.tipo };
}
// Lo que la persona enseña al corregir. Devuelve cómo desaprenderlo, para que «Deshacer» deshaga todo.
// Lo olvidado queda como "" (no se borra): así otro dispositivo no lo vuelve a traer.
function ponerAprendida(k, categoria) {
  const todas = Object.entries({ ...(st.cfg.aprendidas || {}), [k]: categoria });
  ponerConfig("aprendidas", Object.fromEntries(todas.length > 500 ? [...todas.filter(([, c]) => c), ...todas.filter(([, c]) => !c)].slice(0, 500) : todas));
}
function aprender(detalle, categoria) {
  const k = claveDe(detalle);
  if (!k) return () => {};
  const antes = (st.cfg.aprendidas || {})[k];
  ponerAprendida(k, categoria);
  return () => ponerAprendida(k, antes || "");
}
// En la hoja de anotar, al escribir el detalle se elige sola la categoría (con lo que la persona enseñó), salvo que ya la haya tocado.
function sugerirCategoria() {
  const h = st.hoja;
  if (!h || h.modo !== "nuevo" || h.catTocada || h.desdeFijo || h.desdeTarjeta) return false;
  h.catBase ??= h.categoria;
  const d = h.detalle.trim();
  const cat = d ? categoriaPara(d, st.cfg.categorias, h.tipo, st.cfg.aprendidas || {}) : RESPALDO[h.tipo];
  const nueva = cat === RESPALDO[h.tipo] ? h.catBase : cat;
  if (nueva === h.categoria) return false;
  h.categoria = nueva;
  return true;
}

function itemCat() {
  const { tipo, id } = st.editCat;
  return tipo === "medios" ? st.cfg.medios.find((m) => m.id === id) : st.cfg.categorias[tipo].find((c) => c.id === id);
}
// La billetera elegida cambia el nombre del medio «mp»: también lleva su hora.
const billeteraConHora = (medios) => medios.map((m) => (m.id === "mp" ? { ...m, mod: Date.now() } : m));
// Cada categoría o medio editado lleva su hora (mod): entre dos dispositivos se juntan uno por uno y gana el cambio más nuevo.
function guardarCats() {
  const k = st.editCat.tipo === "medios" ? "medios" : "categorias", c = itemCat();
  if (c) c.mod = Date.now();
  ponerConfig(k, st.cfg[k]);
}
// Cambia el ícono de una categoría (icono: id de la lista; dibujo: el de la persona; undefined: se quita) y devuelve cómo deshacerlo.
// Se busca la categoría de nuevo al deshacer: mientras tanto pudo haber llegado otra versión de las categorías.
function cambiarIcono(c, nuevo) {
  const tipo = st.editCat.tipo, id = c.id, antes = { icono: c.icono, dibujo: c.dibujo };
  const poner = (x, valores) => { for (const [k, val] of Object.entries(valores)) { if (val === undefined) delete x[k]; else x[k] = val; } x.mod = Date.now(); };
  poner(c, nuevo);
  ponerConfig("categorias", st.cfg.categorias);
  return () => {
    const x = st.cfg.categorias[tipo]?.find((y) => y.id === id);
    if (!x) return;
    poner(x, antes);
    ponerConfig("categorias", st.cfg.categorias);
  };
}

raiz.addEventListener("click", (e) => {
  if (e.target.type === "date") { try { e.target.showPicker(); } catch { /* el navegador lo abre solo */ } return; }
  const b = e.target.closest("[data-act]");
  if (!b || b.tagName === "INPUT" || b.tagName === "SELECT") return;
  const act = b.dataset.act, v = b.dataset.v;
  const s = st.hoja;
  if (!["borrarMov", "borrarTodo", "borrarPlan", "borrarG", "plataBorrar", "quitarPin", "aplicarCopia", "desconectarGrupo", "desconectarVinculo", "apagarAvisos", "olvidarTodo"].includes(act)) st.confirmar = "";
  switch (act) {
    case "ir": history.replaceState({ p: v }, ""); st.pantalla = v; st.error = ""; scrollTo(0, 0); break;
    case "abrir": if (v === "tutorial") { st.tutorialPaso = 0; st.tutorialDesde = ""; } if (v === "plata") prepararPlata(); abrir(v); if (v === "dispositivos") prepararVinculo(); break;
    case "volver": return volver();
    case "mes": st.mes = cambiarMes(st.mes, +v); break;
    case "ocultar": ponerConfig("ocultar", !st.cfg.ocultar); break;
    case "tema": ponerConfig("tema", v); break;
    case "letra": window.__miguitaLetra?.(v); break;
    case "movimiento": ponerConfig("movimiento", !st.cfg.movimiento); break;
    case "deshacer": { const a = st.aviso; sinTocarLaPlata(() => a?.deshacer?.()); if (a?.foto?.tocado) volverALaFoto(a.foto); st.aviso = null; clearTimeout(timerAviso); break; }
    case "nuevo": return abrirHoja();
    case "luego": st.avisoLuego = Date.now() + 3600e3; break;
    case "regaloListo": st.regaloRacha = false; break;
    case "noGaste": {
      const antes = infoRacha(st.movs, st.dias, hoy);
      ponerDia({ fecha: hoy, sinGasto: true });
      mostrarAviso("Listo: hoy cuenta para tu racha.");
      revisarFestejo(antes);
      break;
    }
    case "cerrarFestejo": st.festejo = null; st.metaOk = null; break;
    case "editar": {
      const x = st.movs.find((m) => m.id === v);
      if (!x) break;
      // Una cuota se cambia desde su compra, así todas quedan parejas.
      if (x.cuota && st.compras.some((c) => c.id === x.cuota.compra)) { abrirForm("compra", x.cuota.compra); break; }
      const m = x.usd ? x.usd.monto : x.monto;
      return abrirHoja({ modo: "editar", id: x.id, tipo: x.tipo, moneda: x.usd ? "USD" : "ARS", en: x.usd?.en, sinPlata: x.sinPlata, expr: enTeclado(m), tocada: false, centavos: m, categoria: x.categoria, medio: x.medio, fecha: x.fecha, detalle: x.detalle });
    }
    case "filtro": st.filtro.tipo = v; break;
    case "quitarEjemplo":
      st.movs.filter((x) => x.id.startsWith("ej_")).forEach((x) => quitarMov(x.id));
      PLAN.forEach((l) => st[l].filter((x) => x.id.startsWith("ej_")).forEach((x) => quitarItem(l, x.id)));
      st.movs.filter((x) => /^(gx|gp|fx)_ej_/.test(x.id)).forEach((x) => quitarMov(x.id)); // así se llamaba antes lo que salía del ejemplo
      st.grupos.filter((x) => x.id.startsWith("ej_")).forEach((x) => quitarItem("grupos", x.id));
      mostrarAviso("Listo, quedó vacío para que empieces con lo tuyo."); break;
    case "ponerEjemplo": cargarEjemplo(); st.mes = hoy.slice(0, 7); break;
    case "borrarTodo":
      if (st.confirmar !== "todo") { st.confirmar = "todo"; break; }
      st.confirmar = "";
      if (st.cfg.vinculo) { cortarEscucha(); ponerConfig("vinculo", null); }
      if (st.cfg.avisos) apagarAvisos();
      [...st.movs].forEach((x) => quitarMov(x.id));
      [...st.dias].forEach((d) => base.quitar("dias", d.fecha));
      st.dias = [];
      PLAN.forEach((l) => [...st[l]].forEach((x) => quitarItem(l, x.id)));
      [...st.grupos].forEach((x) => quitarItem("grupos", x.id));
      // También la plata cargada, las otras platas y lo aprendido. Se quitan (no se guardan vacías con la hora de ahora):
      // así, si este dispositivo se vuelve a conectar, no les gana a los demás y no les vacía nada.
      ["saldo", "platas", "aprendidas", "metasOrden", "vistaPlata", "plataTocada", "precios", "siempreCerrado", "mesVisto", "avisados", "vistos", "ultimoFestejo"].forEach(quitarConfig);
      st.dudaSaldo = st.dudaPlata = st.dudaCat = st.dudaMonto = null; st.plataTexto = "";
      mostrarAviso("Se borró todo lo anotado en este celu."); break;
    /* Grupos */
    case "abrirGrupo": st.grupoId = v; st.grupoTab = "gastos"; abrir("grupo"); break;
    case "grupoTab": st.grupoTab = v; break;
    case "nuevoGrupo":
      abrirGForm("grupoNuevo", null, { nombre: "", moneda: "ARS", miembros: [{ nombre: st.cfg.nombre || "", alias: st.cfg.alias || "" }, { nombre: "", alias: "" }] }); break;
    case "sumarFila": if (st.gform.vals.miembros.length < 50) st.gform.vals.miembros.push({ nombre: "", alias: "" }); break;
    case "quitarFila": st.gform.vals.miembros.splice(+v, 1); break;
    case "editarGrupo": { const g = grupoActual(); abrirGForm("grupoEditar", g.id, { nombre: g.nombre, moneda: g.moneda }); break; }
    case "sumarGastoG": abrirGForm("gasto", null, formGasto()); break;
    case "nuevaJuntada": {
      const g = grupoActual();
      abrirGForm("juntada", null, { nombre: "", f: hoy, gente: g.miembros.filter((m) => !m.x).map((m) => m.id), otro: "" }); break;
    }
    case "editarJuntada": {
      const ju = grupoActual().juntadas.find((x) => x.id === st.juntadaId);
      abrirGForm("juntada", ju.id, { nombre: ju.nombre, f: ju.f || hoy, gente: [...ju.gente], otro: "" }); break;
    }
    case "abrirJuntada":
      st.juntadaId = v; st.vistoAntes = st.cfg.vistos?.[grupoActual().id + "|" + v] || 0;
      marcarVisto(); abrir("juntada"); break;
    case "gGente": { const x = st.gform.vals.gente; st.gform.vals.gente = x.includes(v) ? x.filter((i) => i !== v) : [...x, v]; st.gform.error = ""; break; }
    case "gSumarOtro": {
      const g = grupoActual(), nombre = (st.gform.vals.otro || "").trim().slice(0, 40);
      if (!nombre) break;
      if (g.miembros.filter((m) => !m.x).length >= 50) { st.gform.error = "Un grupo puede tener hasta 50 personas."; break; }
      const m = { id: nuevoId(), nombre, alias: "", ts: Date.now(), x: false };
      guardarGrupo({ ...g, miembros: [...g.miembros, m] });
      st.gform.vals.gente = [...st.gform.vals.gente, m.id]; st.gform.vals.otro = "";
      mostrarAviso(nombre + " se sumó al grupo."); break;
    }
    case "gPaga": { const x = st.gform.vals.pagan; st.gform.vals.pagan = x.includes(v) ? x.filter((i) => i !== v) : [...x, v]; st.gform.error = ""; break; }
    case "celda": case "columna": {
      const g = grupoActual(), [gid, pid] = v.split("|"), x = g.gastos.find((y) => y.id === gid);
      if (!x) break;
      let a;
      if (act === "celda") a = x.a.includes(pid) ? x.a.filter((i) => i !== pid) : [...x.a, pid];
      else {
        const ju = (g.juntadas || []).find((y) => y.id === x.j), gente = g.miembros.filter((m) => !m.x && (!ju || ju.gente.includes(m.id))).map((m) => m.id);
        a = gente.every((i) => x.a.includes(i)) ? [] : gente;
      }
      guardarGrupo({ ...g, gastos: g.gastos.map((y) => (y.id === gid ? { ...y, a, ts: Date.now() } : y)) });
      marcarVisto(); break;
    }
    case "yaPague": {
      const g = grupoActual(), antes = copiaGrupo(g), [de, a, m] = v.split("|");
      const nombre = (i) => (i === g.yo ? "Vos" : g.miembros.find((y) => y.id === i)?.nombre || "?");
      const p = { id: nuevoId(), de, a, m: +m / 100, f: hoy, ts: Date.now(), x: false, ...(st.juntadaId && { j: st.juntadaId }) };
      const queda0 = teQueda(), puestos = guardarGrupo({ ...g, pagos: [...g.pagos, p] });
      marcarVisto();
      mostrarAviso(unir("Anotado: " + nombre(de) + (de === g.yo ? " le pasaste " : " le pasó ") + V.plata(+m, { moneda: g.moneda === "USD" ? "US$ " : "$" }) + " a " + (a === g.yo ? "vos" : nombre(a)), efectoGrupo(g, queda0, puestos, de === g.yo || a === g.yo)), () => restaurarGrupo(antes)); break;
    }
    case "tocarMiguita": {
      // Easter egg: cada toque, un chiste; tocándola muchas veces seguidas salen los especiales.
      clearTimeout(chisteTimer); clearTimeout(toquesTimer);
      toques++;
      let texto = ESPECIALES[toques];
      // En un mes difícil, Miguita acompaña en vez de hacer chistes sobre la plata.
      const lista = V.estadoDelMes(st.mes, resumenMes(V.movsGasto(), referencia(st.mes, hoy))) === "bad" ? CHISTES_MES_DIFICIL : CHISTES;
      if (!texto) { let i; do i = Math.floor(Math.random() * lista.length); while (lista.length > 1 && lista[i] === st.chiste?.texto); texto = lista[i]; }
      st.chiste = { n: toques, texto, giro: !!ESPECIALES[toques] };
      chisteTimer = setTimeout(() => { st.chiste = null; if (st.pantalla === "inicio") dibujar(); }, 4500);
      toquesTimer = setTimeout(() => { toques = 0; }, 20000);
      break;
    }
    case "crearVinculo": crearVinculo(); return;
    case "unirVinculo": unirVinculo(); return;
    case "verCodigoVinculo": st.vinc.verCodigo = !st.vinc.verCodigo; break;
    case "copiarCodigoVinculo": copiar(st.cfg.vinculo.codigo); mostrarAviso("Código copiado. Pegalo solo en tus dispositivos."); break;
    case "cambiarVinculo":
      // Ya estaba conectado con otro código: se pasa al nuevo, con todo lo de este dispositivo.
      cortarEscucha();
      ponerConfig("vinculo", null);
      unirVinculo(); return;
    case "sincronizarAhora":
      st.vinc.trabajando = true; dibujar();
      sincronizarVinculo().then(() => { st.vinc.trabajando = false; mostrarAviso(st.cfg.vinculo?.error ? "No se pudo: revisá internet." : "Listo, está todo al día."); dibujar(); });
      return;
    case "desconectarVinculo": {
      if (st.confirmar !== "vinculo") { st.confirmar = "vinculo"; break; }
      st.confirmar = "";
      cortarEscucha();
      ponerConfig("vinculo", null);
      mostrarAviso("Listo: este dispositivo ya no se actualiza con los otros. Tus datos quedan acá.");
      break;
    }
    case "copiarAlias": copiar(v); mostrarAviso(nombreDeCuenta(v) === "alias" ? "Alias copiado. Pegalo en tu billetera o banco." : nombreDeCuenta(v) + " copiado. Pegalo en tu billetera o banco."); break;
    case "abrirTuMes": abrirTuMes(v); break;
    case "tuMesMontos": if (st.tuMes.montos !== (v === "si")) { st.tuMes.montos = v === "si"; prepararTuMes(); } break;
    case "compartirTuMes": navigator.share({ files: [st.tuMes.archivo], title: "Mi mes en MiGuita", text: "Mi mes en MiGuita: " + location.origin + location.pathname }).catch(() => {}); return;
    case "descartarTuMes": ponerConfig("mesVisto", v); break;
    case "verHistorial": st.histJ = v === undefined ? null : v; abrir("historial"); break;
    case "whatsJuntada": st.whatsJ = st.juntadaId ?? ""; abrir("whatsapp"); break;
    case "editarGastoG": abrirGForm("gasto", v, formGasto(grupoActual().gastos.find((x) => x.id === v))); break;
    case "gEntre": { const a = st.gform.vals.a; st.gform.vals.a = a.includes(v) ? a.filter((i) => i !== v) : [...a, v]; st.gform.error = ""; break; }
    case "gSel": st.gform.vals[b.dataset.k] = v; st.gform.error = ""; break;
    case "registrarPagoG": {
      const g = grupoActual(), vivos = g.miembros.filter((m) => !m.x);
      const [de, a, m] = v ? v.split("|") : [g.yo || vivos[0]?.id, (vivos.find((x) => x.id !== (g.yo || vivos[0]?.id)) || {}).id, ""];
      abrirGForm("pago", null, { de, a, m: m ? montoEnCampo(+m, g.moneda === "USD") : "", f: hoy }); break;
    }
    case "editarPagoG": { const p = grupoActual().pagos.find((x) => x.id === v); abrirGForm("pago", v, { de: p.de, a: p.a, m: montoEnCampo(centavos(p.m), grupoActual().moneda === "USD"), f: p.f || hoy }); break; }
    case "editarPersona": { const g = grupoActual(), m = g.miembros.find((x) => x.id === v); abrirGForm("persona", v, { nombre: m.nombre, alias: m.alias || "", soyYo: g.yo === v, pj: m.pj ?? null, cam: m.cam || 0 }); break; }
    case "nuevaPersona": abrirGForm("persona", null, { nombre: "", alias: "", soyYo: false, pj: null, cam: 0 }); break;
    case "gCam": st.gform.vals.cam = +v; break;
    case "gPj": {
      // Al cambiar de personaje se mantiene el detalle elegido (gorro, anteojos o moño).
      const pj = st.gform.vals.pj, det = !Number.isInteger(pj) ? 0 : pj < 0 ? -1 - pj : Math.floor(pj / 16);
      st.gform.vals.pj = v === "" ? null : +v < 0 ? -1 - det : +v + 16 * det; break;
    }
    case "gPjDetalle": { const pj = st.gform.vals.pj; if (Number.isInteger(pj)) st.gform.vals.pj = pj < 0 ? -1 - +v : (pj % 16) + 16 * +v; break; }
    case "gSoyYo": st.gform.vals.soyYo = !st.gform.vals.soyYo; break;
    case "grupoLoc": {
      const g = grupoActual(), queda0 = teQueda(), antes = st.movs.length;
      const puestos = guardarGrupo({ ...g, loc: mueveMiPlata(g) ? false : locPrendido(g.moneda) });
      const cuantos = Math.abs(st.movs.length - antes);
      mostrarAviso(unir(mueveMiPlata(g) ? "Listo: este grupo ya no toca tu plata" + (cuantos ? " y salieron de tus movimientos los " + cuantos + " que había" : "") :
        "Listo: lo que pagás y te devuelven en este grupo mueve tu plata" + (cuantos ? ". Pasaron a tus movimientos " + cuantos + " de antes" : ""), efecto(queda0, puestos)));
      break;
    }
    case "guardarG": {
      const error = guardarGForm();
      if (!error || error === "listo") marcarVisto();
      if (error === "listo") break;
      if (error) { st.gform.error = error; break; }
      return volver();
    }
    case "borrarG":
      if (st.confirmar !== "g") { st.confirmar = "g"; break; }
      st.confirmar = "";
      return borrarGForm();
    case "abrirCompartir":
      st.compartir = { codigo: "", svg: "", pegado: "", error: "", escaneando: false };
      abrir("compartir"); prepararCompartir(); break;
    case "unirme":
      st.grupoId = null;
      st.compartir = { codigo: "", svg: "", pegado: "", error: "", escaneando: false };
      abrir("compartir"); break;
    case "copiarCodigo": if (st.compartir.codigo) { copiar(st.compartir.codigo); mostrarAviso(st.compartir.link ? "Código copiado." : "Código copiado. Pegalo en WhatsApp."); } break;
    case "copiarLink": if (st.compartir.link) { copiar(invitacion()); mostrarAviso("Invitación copiada. Pegala en WhatsApp."); } break;
    case "conectarGrupo": conectarGrupo(); return;
    case "desconectarGrupo": {
      if (st.confirmar !== "desconectar") { st.confirmar = "desconectar"; break; }
      st.confirmar = "";
      const { sync, ...resto } = grupoActual();
      guardarGrupo(resto, false);
      mostrarAviso("Listo: este celu ya no se actualiza con el grupo.");
      prepararCompartir(); break;
    }
    case "compartirCodigo":
      if (st.compartir.link) navigator.share({ text: invitacion() }).catch(() => {});
      else if (st.compartir.codigo) navigator.share({ text: "Sumate al grupo «" + grupoActual().nombre + "» en MiGuita. Pegá este código en Grupos, Unirme con un código:\n\n" + st.compartir.codigo }).catch(() => {});
      return;
    case "unirCodigo": cerrarCamara(); unirCodigo(st.compartir.pegado); return;
    case "escanear":
      if (st.compartir.escaneando) { cerrarCamara(); break; }
      st.compartir.escaneando = true; st.compartir.error = "";
      dibujar();
      videoCamara = raiz.querySelector("video.cam");
      escanear(videoCamara, (texto) => { cerrarCamara(); unirCodigo(texto); })
        .then((f) => { if (st.compartir?.escaneando) apagarCamara = f; else f(); })
        .catch(() => { cerrarCamara(); st.compartir.error = "No pude abrir la cámara. Revisá el permiso o pegá el código."; dibujar(); });
      return;
    case "abrirWhatsApp": st.whatsJ = undefined; abrir("whatsapp"); break;
    case "copiarResumen": {
      const t = raiz.querySelector(".wa")?.textContent || "";
      copiar(t); mostrarAviso("Resumen copiado"); break;
    }
    case "monedaHoja":
      if (v === s.moneda) break;
      s.moneda = v;
      // En pesos no hay coma en el teclado: los centavos se van, y si vuelve a dólares sin haber escrito nada, vuelven.
      if (v === "ARS") { s.enUsd = { expr: s.expr, centavos: s.centavos }; s.expr = s.expr.replace(/,\d*/g, ""); s.centavos = Math.round(s.centavos / 100) * 100; s.enUsd.quedo = s.expr; }
      else if (s.enUsd?.quedo === s.expr) { s.expr = s.enUsd.expr; s.centavos = s.enUsd.centavos; }
      if (v === "USD" && !cotizar(hoy)) faltaDolar(); // se busca ya, así está cuando toque guardar
      break;
    /* avisos */
    case "notifCant": st.cfg.notif.cantidad = +v; ponerConfig("notif", st.cfg.notif); programarAvisos(); break;
    case "notifForma": st.cfg.notif.forma = v; ponerConfig("notif", st.cfg.notif); programarAvisos(); break;
    case "notifTipo": st.cfg.notif.tipos[v] = !st.cfg.notif.tipos[v]; ponerConfig("notif", st.cfg.notif); programarAvisos(); break;
    case "notifNM": st.cfg.notif.noMolestar.activo = !st.cfg.notif.noMolestar.activo; ponerConfig("notif", st.cfg.notif); programarAvisos(); break;
    case "activarAvisos": activarAvisos(); return;
    case "apagarAvisos":
      if (st.confirmar !== "avisos") { st.confirmar = "avisos"; break; }
      st.confirmar = "";
      apagarAvisos().then(() => { mostrarAviso("Listo: se apagaron y se borró lo que había en el servidor."); dibujar(); });
      return;
    case "probarAvisoServidor":
      enviarAvisos().then(() => pedirAvisos("POST", "/probar")).then((r) => r.json()).then((j) => {
        mostrarAviso(j.estado >= 200 && j.estado < 300 ? "Mandado. Te tiene que llegar en unos segundos." : "No se pudo mandar. Apagá y volvé a activar los avisos.");
      }).catch(() => mostrarAviso("No se pudo mandar. Revisá internet.")).then(dibujar);
      return;
    case "probarAviso":
      if (!("Notification" in globalThis)) { mostrarAviso("Este navegador no permite avisos."); break; }
      Notification.requestPermission().then(async (p) => {
        if (p !== "granted") { mostrarAviso("Sin permiso para avisar. Mirá abajo cómo activarlo."); return dibujar(); }
        const reg = await navigator.serviceWorker?.ready;
        if (!reg) { new Notification("MiGuita", { body: "¿Anotaste tus gastos de hoy?" }); return; }
        reg.showNotification("MiGuita", { body: "¿Anotaste tus gastos de hoy?", tag: "prueba", silent: st.cfg.notif.forma === "silencio", data: { url: "./#anotar" },
          actions: [{ action: "anotar", title: "Anotar" }, { action: "luego", title: "Más tarde" }] });
        dibujar();
      });
      return;
    /* seguridad */
    case "ponerPin":
      st.pinFlujo = { modo: v, paso: 1, primero: "", actual: "", error: "" }; st.segMsg = "";
      if (st.pantalla !== "seguridad") abrir("seguridad");
      break;
    case "cancelarPin": st.pinFlujo = null; break;
    case "pinNuevo": {
      const f = st.pinFlujo;
      if (v === "OK") { terminarPin(f.actual).then(dibujar); return; }
      if (v === "⌫") f.actual = f.actual.slice(0, -1); else if (f.actual.length < 6) f.actual += v;
      f.error = ""; break;
    }
    case "quitarPin":
      if (st.confirmar !== "pin") { st.confirmar = "pin"; break; }
      st.confirmar = "";
      base.quitarSeguridad().then(() => { st.seguridad = null; st.segMsg = "Se quitó el PIN: los datos ya no están cifrados."; dibujar(); });
      return;
    case "huella":
      if (st.seguridad.huella) { base.ajustarSeguridad({ huella: null }).then(dibujar); return; }
      registrarHuella().then((h) => base.guardarHuella(h.credencial, h.sal, h.secreto)).then(() => { st.segMsg = "Listo: podés abrir con la huella o la cara."; dibujar(); })
        .catch((e) => { st.segMsg = /PRF/.test(e.message) ? "Tu celu no permite abrir los datos cifrados con la huella. Seguís usando el PIN." : "No se pudo activar la huella."; dibujar(); });
      return;
    case "bloqueo": base.ajustarSeguridad({ bloqueo: v }).then(dibujar); return;
    case "borrar10": base.ajustarSeguridad({ borrarTras10: !st.seguridad.borrarTras10 }).then(dibujar); return;
    case "tapar": ponerConfig("tapar", !st.cfg.tapar); break;
    /* dólar */
    case "actualizarDolar": actualizarDolar(false); return;
    case "confirmarDolar": guardarCotizacion(st.dolarPendiente, st.dolarPendiente.tipo); st.dolarPendiente = null; break;
    case "descartarDolar": st.dolarPendiente = null; break;
    case "dolarTipo": {
      if (v === tipoBase(st.cfg.dolar.tipo)) break;
      const antes = st.cfg.dolar.tipo, valor = dolarHoy();
      // «Fijo» arranca en el precio de ahora: así nunca queda sin valor mientras la persona escribe el suyo.
      if (v === "fijo" && !st.cfg.dolar.manual) st.cfg.dolar.manual = valor;
      st.cfg.dolar.tipo = v; st.dolarPendiente = null; st.dolarError = ""; ponerConfig("dolar", st.cfg.dolar);
      if (tocaActualizar(st.cfg.dolar, st.cotizaciones, hoy, "23:59")) { actualizarDolar(false, antes); return; }
      break;
    }
    case "dolarFuente": st.cfg.dolar.fuente = v; ponerConfig("dolar", st.cfg.dolar); if (v !== "manual") { actualizarDolar(false); return; } break;
    case "dolarConv": st.cfg.dolar.conversion = v; ponerConfig("dolar", st.cfg.dolar); break;
    /* copias */
    case "copiaAuto": ponerConfig("copias", { ...st.cfg.copias, auto: !st.cfg.copias.auto }); break;
    case "copiaCada": ponerConfig("copias", { ...st.cfg.copias, cada: v }); break;
    case "posponerCopia": ponerConfig("copias", { ...st.cfg.copias, pospuesta: new Date().toISOString() }); break;
    /* importar el resumen de una billetera o banco */
    case "impSolo": st.imp.soloGastos = v === "si"; break;
    case "impTransf": st.imp.sinTransf = v === "sacar"; break;
    case "impMedio": st.imp.medio = v; st.imp.movs.forEach((m) => (m.medio = v)); break;
    case "impElegir": if (st.imp.elegidos.has(v)) st.imp.elegidos.delete(v); else st.imp.elegidos.add(v); break;
    case "impOtro": st.imp = { ...st.imp, movs: [], elegidos: new Set(), error: "" }; break;
    case "impAnotar": {
      const lista = st.imp.movs.filter((m) => st.imp.elegidos.has(m.id) && (!st.imp.soloGastos || m.tipo === "gasto") && (!st.imp.sinTransf || !m.transferencia));
      const queda0 = teQueda();
      lista.forEach((m) => guardarMov({ ...m, medio: st.imp.medio }));
      mostrarAviso(unir("Anotaste " + lista.length + (lista.length === 1 ? " movimiento" : " movimientos") + " del resumen", efecto(queda0, lista)), () => lista.forEach((m) => quitarMov(m.id)));
      st.imp = { ...st.imp, movs: [], elegidos: new Set(), error: "" };
      if (lista.length) st.mes = lista[0].fecha.slice(0, 7);
      return volver();
    }
    case "exportarExcel": {
      const nombre = "MiGuita-movimientos-" + hoy + ".csv";
      const archivo = new File([movimientosCSV(st.movs, V.nombreCat, V.nombreMedio)], nombre, { type: "text/csv" });
      st.exportado = { nombre, archivo, url: URL.createObjectURL(archivo), compartible: !!navigator.canShare?.({ files: [archivo] }) };
      break;
    }
    case "compartirExcel": navigator.share({ files: [st.exportado.archivo], title: "Mis movimientos de MiGuita" }).catch(() => {}); return;
    case "hacerCopia": st.copiaFlujo = { paso: "crear", c1: "", c2: "", error: "" }; break;
    case "crearCopia": crearCopia().then(dibujar); return;
    case "compartirCopia": navigator.share({ files: [st.copiaFlujo.archivo], title: "Copia de MiGuita" }).catch(() => {}); return;
    case "restaurarCopia": st.copiaFlujo = { paso: "restaurar", c1: "", texto: "", error: "" }; break;
    case "abrirCopia": leerCopia().then(dibujar); return;
    case "aplicarCopia":
      if (st.confirmar !== "copia") { st.confirmar = "copia"; break; }
      restaurarCopia(st.copiaFlujo.datos);
      return;
    case "cancelarCopia": if (st.copiaFlujo?.url) URL.revokeObjectURL(st.copiaFlujo.url); st.copiaFlujo = null; break;
    /* primera vez */
    case "yaUsoMiguita":
      // Dispositivo nuevo de alguien que ya usa la app: directo a poner el código.
      ponerConfig("primeraVez", hoy); terminarGuia();
      irA("inicio"); st.vinc = { pegado: st.vinc?.pegado || "", error: "", trabajando: false, verCodigo: false }; abrir("dispositivos"); break;
    case "tutorialPaso": st.tutorialPaso = +v; break;
    case "saltarTutorial":
      ponerConfig("tutorialVisto", true);
      if (st.tutorialDesde) { irA(st.tutorialDesde); st.tutorialDesde = ""; break; }
      return volver();
    case "actualizarApp": base.terminar().then(() => st.versionNueva.postMessage({ tipo: "actualizar" })); return;
    case "instalarYa":
      if (!pedidoInstalar) break;
      {
        // Chrome deja usar este pedido una sola vez: un segundo toque daría error.
        const pedido = pedidoInstalar;
        pedidoInstalar = null; window.__miguitaPedido = null; st.puedeInstalar = false;
        try { pedido.prompt()?.catch?.(() => {}); } catch { /* ya usado */ }
        pedido.userChoice.then((r) => { if (r.outcome === "accepted") irA("yaInstalada"); else ponerConfig("instalarVisto", hoy); dibujar(); }).catch(() => dibujar());
      }
      return;
    case "instalarLuego": ponerConfig("instalarVisto", hoy); break; // se vuelve a ofrecer a la semana
    case "verPasos": st.pasosVistos = true; scrollTo(0, 0); break;
    case "yaLaAgregue": irA("yaInstalada"); break;
    case "seguirSinInstalar":
      st.ayuda = "";
      if (st.desdePrimera || st.pantalla === "yaInstalada") { st.desdePrimera = false; ponerConfig("primeraVez", hoy); irA("inicio"); break; }
      return volver();
    case "noEncuentro": history.pushState({ p: st.pantalla, hoja: 1 }, ""); st.ayuda = "noEncuentro"; break;
    case "reinstalar": st.ayuda = ""; st.desdePrimera = true; irA("instalar"); break;
    case "copiarDireccion": copiar("https://" + DIRECCION).then(() => mostrarAviso("Link copiado. Pegalo en Safari.")); break;
    /* la guía */
    case "guiaSig": st.guiaPaso++; if (st.guiaPaso > 2) terminarGuia(); scrollTo(0, 0); break;
    case "repetirGuia": st.guiaPaso = 0; st.guiaBase = st.movs.length; ponerConfig("guiaHecha", false); irA("inicio"); break;
    /* el signo de pregunta */
    case "ayuda": history.pushState({ p: st.pantalla, hoja: 1 }, ""); st.ayuda = v; break;
    case "cerrarAyuda": st.ayuda = ""; if (history.state?.hoja) { history.back(); return; } break;
    case "nada": return;
    /* hablar */
    case "hablar": if (!st.cfg.vozAviso) { st.voz = { paso: "aviso" }; abrir("grabar"); break; } grabarVoz(); return;
    case "vozDale": ponerConfig("vozAviso", true); grabarVoz(); return;
    case "vozListo": pararGrabacion(); return;
    case "vozCancelar": cortarGrabacion(); st.voz = null; st.vozPara = ""; return volver();
    case "comHablar": st.vozPara = "comentario"; if (!st.cfg.vozAviso) { st.voz = { paso: "aviso" }; abrir("grabar"); break; } grabarVoz(); return;
    case "invitar": {
      const texto = textoInvitacion();
      if (navigator.share) navigator.share({ text: texto }).catch(() => {});
      else window.open("https://wa.me/?text=" + encodeURIComponent(texto), "_blank", "noopener");
      return;
    }
    case "contarUso": ponerConfig("sinContar", !st.cfg.sinContar); break;
    case "llevarDatos": mudanza.llevarDatos(); return;
    case "mudarLuego": irA("inicio"); break;
    case "copiarCodigoMudanza": copiar(st.cfg.mudada.codigo).then(() => mostrarAviso("Código copiado.")); return;
    /* revisar varios gastos */
    case "varioEditar": { const x = st.varios.items[+v]; st.varios.editando = { i: +v, tipo: x.tipo, detalle: x.detalle, monto: montoEnCampo(x.monto, x.moneda === "USD"), categoria: x.categoria, error: "" }; break; }
    case "varioListo": {
      const e = st.varios.editando, x = st.varios.items[e.i], c = leerMonto(e.monto, x.moneda === "USD");
      if (!c) { e.error = "Revisá el monto: escribilo con números, por ejemplo 15.000."; break; }
      // Lo que corrige acá se aprende recién al anotar (si cancela, no quedó nada enseñado).
      st.varios.items[e.i] = { ...x, tipo: e.tipo, detalle: e.detalle.trim(), monto: c, categoria: e.categoria, revisar: false, ensenar: x.ensenar || (e.categoria !== x.categoria && !!e.detalle.trim()) };
      st.varios.editando = null; break;
    }
    case "varioTipo": { const e = st.varios.editando; if (e.tipo !== v) { e.tipo = v; e.categoria = leerSinMontoCat(e.detalle, v); } break; }
    case "varioQuitar": st.varios.items.splice(+v, 1); st.varios.editando = null; if (!st.varios.items.length) { st.varios = null; return volver(); } break;
    case "variosAnotar": if (anotarVarios()) return volver(); break;
    case "variosCancelar": { const voz = st.varios?.voz; st.varios = null; if (voz) { grabarVoz(); return; } return volver(); }
    case "verGrupo": st.grupoTab = "gastos"; irA("grupo"); break;
    case "elegirYo":
      st.yoElegido = v; st.errorQuien = "";
      st.nombreNuevo = v === "_otra" ? st.cfg.nombre || "" : st.pendiente.miembros.find((m) => m.id === v)?.nombre || "";
      break;
    case "listoQuien": {
      let g = structuredClone(st.pendiente);
      if (!st.yoElegido) { st.errorQuien = "Elegí quién sos."; break; }
      const al = validarAlias(st.aliasQuien);
      if (!al.ok) { st.errorQuien = al.error; break; }
      // El alias que pone acá queda como "Mi alias para cobrar" si todavía no tenía uno.
      if (al.alias && !st.cfg.alias) ponerConfig("alias", al.alias);
      if (st.yoElegido === "_otra") {
        const nombre = st.nombreNuevo.trim();
        if (!nombre) { st.errorQuien = "Poné tu nombre."; break; }
        const m = { id: nuevoId(), nombre: nombre.slice(0, 40), alias: al.alias, ts: Date.now(), x: false };
        g.miembros.push(m); g.yo = m.id;
      } else {
        g.yo = st.yoElegido; g = conMiAlias(g, al.alias);
        // Si corrigió su nombre, queda el que puso él.
        const nombre = st.nombreNuevo.trim().slice(0, 40);
        if (nombre && nombre !== g.miembros.find((m) => m.id === g.yo)?.nombre)
          g = { ...g, miembros: g.miembros.map((m) => (m.id === g.yo ? { ...m, nombre, ts: Date.now() } : m)) };
      }
      g.loc = locPrendido(g.moneda); // lo que pague o le paguen en el grupo mueve su plata; se apaga en el grupo
      g = conHistorial(st.pendiente, g);
      if (!st.cfg.nombre && st.nombreNuevo.trim()) ponerConfig("nombre", st.nombreNuevo.trim().slice(0, 30));
      const queda0 = teQueda(), puestos = guardarGrupo(g);
      st.pendiente = null; st.grupoId = g.id; st.grupoTab = "gastos";
      mostrarAviso(unir("Te sumaste a " + g.nombre, puestos.length ? efecto(queda0, puestos) : ""));
      irA("grupo"); break;
    }
    /* Plan */
    case "planTab": st.planTab = v; break;
    case "anVer": { const [g, n] = v.split("|"); st.anVer = st.anVer?.g === g && st.anVer.i === +n ? null : { g, i: +n }; break; }
    case "anCat": st.anCat = v; st.anVer = null; break;
    case "abrirIA": history.pushState({ p: st.pantalla, hoja: 1 }, ""); st.ayuda = "ia"; break;
    case "copiarIA": copiar(textoIA()).then(() => mostrarAviso("Copiado. Pegalo en la IA que quieras.")); st.ayuda = ""; if (history.state?.hoja) history.back(); return;
    case "verPlan": st.planTab = v; history.replaceState({ p: "plan" }, ""); st.pantalla = "plan"; scrollTo(0, 0); break;
    case "nuevoPlan": abrirForm(v); break;
    case "editarPlan": abrirForm(FORM_DE_TAB[st.planTab], v); break;
    case "sumarAhorro": abrirForm("ahorro", v); break;
    case "sacarAhorro": abrirForm("retiro", v); break;
    case "metaOrden": { const [id, delta] = v.split("|"), ids = moverMeta(st.metas, st.cfg.metasOrden?.ids, id, +delta); if (ids) ponerConfig("metasOrden", { ids, mod: Date.now() }); break; }
    case "pagarDeuda": abrirForm("pago", v); break;
    case "verSaldadas": st.verSaldadas = !st.verSaldadas; break;
    case "dudaMontoSel": { const { p } = st.dudaMonto; st.dudaMonto = null; anotarRapido({ ...p, monto: +v }); break; }
    case "dudaMontoOtro": { const { p } = st.dudaMonto; st.dudaMonto = null; return abrirHoja({ tipo: p.tipo, detalle: p.detalle, categoria: p.categoria, moneda: p.moneda || "ARS", en: p.en, sinPlata: p.deLaMoneda }); }
    case "dudaMontoNo": st.dudaMonto = null; break;
    case "dudaCatSel": {
      const m = st.movs.find((x) => x.id === st.dudaCat.id);
      if (m && v) { guardarMov({ ...m, categoria: v, mod: Date.now() }); const olvidar = aprender(st.dudaCat.detalle, v); mostrarAviso("Listo. La próxima vez ya lo sé.", () => { if (st.movs.some((x) => x.id === m.id)) guardarMov(m); olvidar(); }); }
      st.dudaCat = null; break;
    }
    case "plataGuardar": {
      const c = leerMonto(st.plataTexto || "");
      if (c === null || c < 0) { st.plataError = "Escribilo con números, por ejemplo 30.000."; break; }
      // La primera vez puede haber cosas ya anotadas: el orden no tiene que importar, así que se pregunta si ese número ya las tiene en cuenta.
      const antes = st.cfg.saldo ? null : anotadoAntes(st.movs, hoy.slice(0, 7));
      if (antes?.lista.length) { st.dudaPlata = { monto: c, ...antes }; st.plataError = ""; break; }
      const r = plataNueva(st.cfg.saldo, c, st.movs, hoy);
      return fijarPlata(r.saldo, r.previos);
    }
    case "plataYaEstaba": { const r = plataNueva(st.cfg.saldo, st.dudaPlata.monto, st.movs, hoy); return fijarPlata(r.saldo, r.previos); }
    case "plataFaltaba": return fijarPlata(saldoDesde(st.dudaPlata.monto, st.dudaPlata.lista));
    case "plataFijo":
      abrirForm("fijo", v);
      // Lo que se cobra todos los meses no siempre es igual: por defecto, que pregunte cuánto fue.
      if (!v) Object.assign(st.form.vals, { tipo: "ingreso", modo: "recordar", categoria: "sueldo", medio: "" });
      st.form.desdePlata = true;
      break;
    case "corregirPlata":
      if (st.pantalla !== "plata") { prepararPlata(st.pantalla); abrir("plata"); }
      st.plataCorregir = true; st.dudaPlata = null;
      dibujar();
      raiz.querySelector('[data-act="plataMonto"]')?.focus();
      return;
    case "saldoYa":
      for (const id of st.dudaSaldo.ids) { const m = st.movs.find((x) => x.id === id); if (m) guardarMov({ ...m, previo: true, mod: Date.now() }); }
      st.dudaSaldo = null; mostrarAviso("Listo, no te lo resto."); break;
    case "saldoNo": if (st.cfg.saldo?.fecha === hoy) ponerSaldo({ ...st.cfg.saldo, listo: true }); st.dudaSaldo = null; break;
    case "tarjetaElegir": {
      // «Sí, ya las anoté»: la persona elige cuáles de sus gastos eran compras con esa tarjeta. Las que ya decían «crédito»
      // (de antes de esta versión) vienen marcadas. No se adivina nada: lo que elija pasa a ser compra con crédito y el pago la cubre.
      const pago = st.movs.find((x) => x.id === v);
      if (!pago) break;
      const lista = comprasPosibles(st.movs, idsDeTarjeta(st.cfg.categorias), pago);
      st.elegirTarjeta = { pago: pago.id, marcadas: new Set(lista.filter((m) => m.medio === "credito").map((m) => m.id)) };
      abrir("comprasTarjeta");
      break;
    }
    case "tarjetaMarcar": {
      const s = st.elegirTarjeta?.marcadas;
      if (s) { if (s.has(v)) s.delete(v); else s.add(v); }
      break;
    }
    case "tarjetaListo": {
      const e = st.elegirTarjeta, ids = idsDeTarjeta(st.cfg.categorias), pago = e && st.movs.find((x) => x.id === e.pago);
      st.elegirTarjeta = null;
      // Se vuelve a mirar: si mientras tanto el pago se borró, dejó de ser un pago de la tarjeta o ya quedó cubierto, no se toca nada.
      const sigue = pago && esPagoDeTarjeta(pago, ids) && sinCubrir(st.movs, ids, pago) > 0;
      const elegidas = sigue ? comprasPosibles(st.movs, ids, pago).filter((m) => e.marcadas.has(m.id)) : [];
      // Sin nada elegido, lo que dice la pantalla: el pago es un gasto nuevo (igual que «No, es un gasto nuevo»).
      if (!elegidas.length) {
        if (sigue) { guardarMov({ ...pago, sinElegir: sinCubrir(st.movs, ids, pago), mod: Date.now() }); mostrarAviso("Dale, lo cuento como un gasto nuevo.", () => guardarMov(pago)); }
        else mostrarAviso("Listo, no cambié nada.");
        volver();
        return;
      }
      // Lo que el pago no cubra con estas compras (intereses, impuestos) es un gasto nuevo: el pago queda «sin elegir» y no se pregunta más.
      const resto = restoSiEligen(st.movs, ids, pago, new Set(elegidas.map((m) => m.id)));
      const queda0 = teQueda(), ahora = Date.now(), nuevas = elegidas.map((m) => ({ ...m, medio: "credito", enTarjeta: true, mod: ahora }));
      const antes = resto > 0 ? [...elegidas, pago] : elegidas;
      [...nuevas, ...(resto > 0 ? [{ ...pago, sinElegir: resto, mod: ahora }] : [])].forEach(guardarMov);
      // Deshacer deja todo como estaba, y la pregunta de Inicio vuelve sola (sale de los datos).
      mostrarAviso(unir(unir("Listo: " + (nuevas.length === 1 ? "esa compra quedó" : "esas " + nuevas.length + " compras quedaron") + " con la tarjeta",
        resto > 0 ? "Los " + V.plata(resto) + " que no cubren las cuento como un gasto nuevo" : ""), efecto(queda0)),
        () => antes.forEach(guardarMov));
      volver();
      return;
    }
    case "tarjetaNueva": {
      // «No, es un gasto nuevo» o «Intereses o impuestos»: lo que el pago no cubre queda como gasto nuevo y no se pregunta más. Se puede deshacer.
      const pago = st.movs.find((x) => x.id === v);
      if (!pago) break;
      guardarMov({ ...pago, sinElegir: Math.max(0, sinCubrir(st.movs, idsDeTarjeta(st.cfg.categorias), pago)), mod: Date.now() });
      mostrarAviso("Dale, lo cuento como un gasto nuevo.", () => guardarMov(pago));
      break;
    }
    case "pagarTarjeta": {
      // Se abre la hoja con lo que falta pagar: si paga otro monto (el mínimo, una parte), lo cambia ahí.
      const ids = idsDeTarjeta(st.cfg.categorias), debe = porPagar(st.movs, ids);
      const categoria = [...ids].find((id) => st.cfg.categorias.gasto.some((c) => c.id === id && !c.oculta)) || "tarjeta";
      return abrirHoja({ tipo: "gasto", expr: enTeclado(debe), tocada: false, centavos: debe, categoria, detalle: "Pago de tarjeta", desdeTarjeta: true });
    }
    case "tarjetaSaldada": {
      // «Ya la pagué toda»: con el último pago la tarjeta quedó en cero aunque los montos no coincidan (el dólar, una bonificación, un redondeo).
      // Solo si después de ese pago no se compró nada con crédito (pagoParaSaldar): si no, lo que se debe es de esas compras.
      const ids = idsDeTarjeta(st.cfg.categorias), ultimo = pagoParaSaldar(st.movs, ids);
      if (!ultimo) break;
      guardarMov({ ...ultimo, salda: true, mod: Date.now() });
      const queda = porPagar(st.movs, ids);
      mostrarAviso(queda ? "Listo. Todavía hay " + V.plata(queda) + " por pagar de la tarjeta." : "Listo: la tarjeta quedó en cero.", () => guardarMov(ultimo));
      break;
    }
    case "repetir": {
      // «Lo de siempre»: se anota igual que la última vez, con fecha de hoy. Pasa por anotar(): deshacer, racha y cartelito como siempre.
      const x = st.repetidos?.[Number(v)];
      if (!x) break;
      const ahora = Date.now();
      anotar({ id: nuevoId(), tipo: "gasto", monto: x.monto, detalle: x.detalle, categoria: x.categoria, medio: x.medio, fecha: hoy, ts: ahora, mod: ahora });
      break;
    }
    // La pestañita de «Lo de siempre»: abre o cierra. Queda así en este dispositivo (no viaja a los otros).
    case "verSiempre": ponerConfig("siempreCerrado", !st.cfg.siempreCerrado); break;
    case "ahorroAdentro": case "ahorroAparte": {
      ponerSaldo(responderAhorro(st.cfg.saldo, st.metas, act === "ahorroAparte"));
      break;
    }
    /* mis platas */
    case "plataSig":
      ponerConfig("vistaPlata", siguienteVista(st.vistasPlata, st.cfg.vistaPlata));
      if (!st.cfg.plataTocada) ponerConfig("plataTocada", true);
      break;
    case "plataNueva": {
      const [tipo, nombre, moneda] = TIPOS_PLATA.find((t) => t[0] === v);
      // La app de cripto que ya usa para el dólar es la más probable.
      st.plataEd = { id: null, tipo, nombre: tipo === "otra" ? "" : tipo === "cripto" ? "Cripto" : tipo === "div" ? MONEDAS_DIV[0][1] : nombre, moneda, monto: "", error: "", donde: appDe(st.cfg.dolar.tipo), mercado: "us", cosas: [{ t: "", n: "" }], mueve: "", pesos: "" };
      abrir("plataEd"); break;
    }
    case "plataEditar": {
      editarPlata(v); break;
    }
    case "plataMoneda": {
      // En «Euros u otra moneda» el nombre acompaña a la moneda mientras la persona no le haya puesto uno propio.
      const f = st.plataEd, nombres = MONEDAS_DIV.map((m) => m[1]);
      if (f.tipo === "div" && (!f.nombre.trim() || nombres.includes(f.nombre.trim()))) f.nombre = MONEDAS_DIV.find((m) => m[0] === v)?.[1] || f.nombre;
      f.moneda = v; f.error = ""; break;
    }
    case "actualizarPrecios": actualizarPrecios(true); return;
    case "platMercado": st.plataEd.mercado = v; st.plataEd.error = ""; break;
    case "platSumarCosa": st.plataEd.cosas.push({ t: "", n: "" }); dibujar(); raiz.querySelector(`[data-act=platCosa][data-k=t][data-i="${st.plataEd.cosas.length - 1}"]`)?.focus(); return;
    case "platQuitarCosa": st.plataEd.cosas.splice(+v, 1); st.plataEd.error = ""; break;
    case "plataSumar": case "plataAPesos": {
      const f = st.plataEd, p = limpiarPlatas(st.cfg.platas), x = p.items.find((y) => y.id === f.id), c = leerMonto(f.mueve, !!x && enOtraMoneda(x));
      if (!x || x.cosas) break;
      // «Sumar» lo hace la persona a mano: queda marcado (mano) para que al juntar con otro dispositivo no lo pise la cuenta del otro.
      const $ = (n) => formatear(n, { moneda: etiquetaDe(x), oculto: st.cfg.ocultar }), conMonto = (n) => ponerPlatas({ ...p, items: p.items.map((y) => (y.id === x.id ? { ...y, monto: n, fecha: hoy, ...(act === "plataSumar" && { mano: Date.now() }) } : y)) });
      if (!c || c < 0) { f.errorMueve = "Poné cuánto, por ejemplo 100."; break; }
      if (act === "plataSumar") {
        conMonto(x.monto + c);
        mostrarAviso("Sumaste " + $(c) + " a " + x.nombre + ". Ahora tenés " + $(x.monto + c), () => ponerPlatas(p));
        return volver();
      }
      if (c > x.monto) { f.errorMueve = "Es más de lo que tenés (" + $(x.monto) + ")."; break; }
      const escrito = (f.pesos || "").trim(), vale = plataEnPesos({ ...x, monto: c }, dolarHoy(), st.cfg.precios);
      const pesos = escrito ? leerMonto(escrito) : enOtraMoneda(x) ? vale && Math.round(vale / 100) * 100 : c;
      if (!pesos || pesos < 0) { f.errorMueve = "Poné cuántos pesos te dieron."; break; }
      // Pasar a pesos no es un ingreso: esa plata ya era de la persona. Baja de acá y sube lo que le queda (sumarPesos, saldo.js).
      const saldoAntes = st.cfg.saldo, r = sumarPesos(st.cfg.saldo, st.movs, st.metas, pesos, hoy);
      conMonto(x.monto - c);
      r.previos.forEach((m) => guardarMov({ ...m, previo: true, mod: Date.now() }));
      ponerSaldo(r.saldo);
      const q = teQueda();
      mostrarAviso("Pasaste " + $(c) + " a pesos: " + V.plata(pesos) + ". " + (q < 0 ? "Estás abajo " : "Te queda ") + V.plata(Math.abs(q)), () => {
        ponerPlatas(p); r.previos.forEach(guardarMov);
        if (saldoAntes) ponerSaldo(saldoAntes); else quitarConfig("saldo");
      });
      return volver();
    }
    // De cuál sale lo que se gasta cuando los pesos no alcanzan (ver logic/respaldo.js). La pregunta de Inicio y el interruptor de cada plata.
    case "respaldoSi": case "respaldoNo": {
      const p = st.cfg.platas, x = act === "respaldoSi" ? limpiarPlatas(p).items.find((y) => y.id === v) : null;
      ponerPlatas(elegir(p, x ? x.id : "", st.metas));
      mostrarAviso(x ? "Listo: cuando no te alcancen los pesos, lo que falta sale de " + V.deTus(x) + "." : "Dale, siguen aparte. Lo cambiás cuando quieras en Mis platas.", () => ponerPlatas(p));
      break;
    }
    case "plataRespaldo": {
      const p = st.cfg.platas, id = st.plataEd?.id;
      if (id) ponerPlatas(elegir(p, limpiarPlatas(p).respaldo === id ? "" : id, st.metas));
      break;
    }
    case "metasUsdAdentro": case "metasUsdAparte": {
      const p = st.cfg.platas, queda0 = teQueda();
      ponerPlatas(responderMetas(p, act === "metasUsdAdentro", hoy));
      mostrarAviso(unir("Listo", efecto(queda0)), () => ponerPlatas(p));
      break;
    }
    case "plataMover": { const [id, delta] = v.split("|"); ponerPlatas(moverVista(st.cfg.platas, id, +delta)); break; }
    case "plataVer": ponerPlatas(alternarVista(st.cfg.platas, v)); break;
    case "plataEdGuardar": guardarPlataEd(); return;
    case "plataBorrar": {
      if (st.confirmar !== "plata") { st.confirmar = "plata"; break; }
      st.confirmar = "";
      const p = limpiarPlatas(st.cfg.platas);
      st.plataEd.borrada = true; // si todavía se estaba buscando su precio, no vuelve
      ponerPlatas({ ...p, items: p.items.filter((x) => x.id !== st.plataEd.id) });
      mostrarAviso("Borrada", () => ponerPlatas(p));
      return volver();
    }
    case "cargarIngreso": return abrirHoja({ tipo: "ingreso", categoria: st.cfg.categorias.ingreso.find((c) => !c.oculta)?.id || RESPALDO.ingreso, medio: "transferencia", detalle: "" });
    case "cerrarCartel": ponerConfig(v, true); break;
    case "tengoCopia":
      ponerConfig("primeraVez", hoy); terminarGuia();
      irA("inicio"); st.copiaFlujo = { paso: "restaurar", c1: "", texto: "", error: "" }; abrir("copias"); break;
    case "comTipo": st.com.tipo = v; break;
    case "abrirComentario": st.com = { tipo: "idea", texto: "", nombre: st.cfg.nombre || "", error: "", enviando: false, listo: false }; abrir("comentario"); break;
    case "mandarComentario": {
      const c = st.com;
      if (c.texto.trim().length < 3) { c.error = "Contanos un poco más."; break; }
      // Sin nombre no hay a quién darle el premio: se avisa una vez, y si insiste, se manda igual.
      if (!c.nombre.trim() && !c.pedirNombre) { c.pedirNombre = true; break; }
      c.pedirNombre = false; c.enviando = true; c.error = ""; dibujar();
      if (c.nombre.trim()) ponerConfig("nombreComentario", c.nombre.trim());
      mandarComentario({ ...c, version: "datos " + VERSION, ua: navigator.userAgent }).then(() => {
        ponerConfig("comentarios", (st.cfg.comentarios || 0) + 1);
        st.com = { ...c, texto: "", enviando: false, listo: true };
      }).catch((e) => { c.enviando = false; c.error = e.message === "muchos" ? "Mandaste varios seguidos. Probá en un minuto." : "No se pudo mandar. Revisá internet: tu texto sigue acá."; }).then(dibujar);
      return;
    }
    case "verTerminadas": st.verTerminadas = !st.verTerminadas; break;
    case "editarTarjeta": abrirForm("tarjeta", v); break;
    case "enCuotas":
      s.enCuotas = !s.enCuotas; s.error = "";
      if (s.enCuotas) { s.medio = "credito"; if (!s.tarjeta && st.tarjetas.length === 1) s.tarjeta = st.tarjetas[0].id; }
      break;
    case "hojaCuotas": s.nCuotas = +v; s.error = ""; break;
    case "hojaTarjeta": s.tarjeta = v; s.tarjetaNueva = ""; s.error = ""; break;
    case "hojaPrimera": s.primera = v; break;
    case "billetera": ponerConfig("medios", billeteraConHora(ponerBilletera(st.cfg.medios, st.cfg.medios.find((m) => m.id === "mp")?.nombre === v ? "" : v))); break;
    case "fijoActivo": {
      const f = st.fijos.find((x) => x.id === v);
      ponerItem("fijos", { ...f, activo: !f.activo, desde: f.activo ? f.desde : mesDeInicio(f.dia, hoy) });
      revisarFijos();
      break;
    }
    case "formSel":
      st.form.vals[b.dataset.k] = v; st.form.error = "";
      // Al pasar de gasto a ingreso, la categoría tiene que ser del tipo correcto.
      if (st.form.tipo === "fijo" && b.dataset.k === "tipo") st.form.vals.categoria = v === "ingreso" ? "sueldo" : "servicios";
      break;
    case "confirmarFijo": {
      const f = st.fijos.find((x) => x.id === v), mes = f && mesPendiente(f, hoy);
      if (!mes) break;
      // Con qué fecha va y si hay que preguntar algo lo decide fechaAlConfirmar (plan.js): la hora es la de ahora, porque lo dice ahora.
      const queda0 = teQueda(), { fecha, duda } = fechaAlConfirmar(f, mes, hoy, st.cfg.saldo);
      const mov = movimientoDeFijo(f, mes, (dia) => dolarPara("", dia), { fecha, ts: Date.now() });
      if (!mov) { mostrarAviso(faltaDolar()); break; }
      if (!st.dias.some((d) => d.fecha === mov.fecha)) ponerDia({ fecha: mov.fecha, anoto: true });
      if (!st.movs.some((x) => x.id === mov.id)) guardarMov(mov);
      ponerItem("fijos", conMesCerrado(f, mes));
      // Si entró o salió de otra plata (está en su moneda), no tocó los pesos: no hay nada que preguntar sobre ellos.
      if (mov.aPlata || mov.dePlata) st.dudaSaldo = null; else if (duda && st.guiaPaso === null) st.dudaSaldo = { ids: [mov.id] }; else preguntarSaldo([mov]);
      mostrarAviso(unir(unir((f.tipo === "ingreso" ? "Anotado: cobraste " : "Anotado: pagaste ") + f.nombre + " " + V.plata(mov.monto), teQueda() !== queda0 ? "" : efecto(queda0, [mov])), deLaPlata(mov)), () => { quitarMov(mov.id); ponerItem("fijos", f); st.dudaSaldo = null; });
      break;
    }
    case "posponerFijo": {
      // Se atrasó: no se marca como hecho y se vuelve a preguntar en unos días, también si en el medio cambia el mes.
      const f = st.fijos.find((x) => x.id === v);
      if (!f) break;
      ponerItem("fijos", posponer(f, hoy));
      mostrarAviso("Dale, te pregunto en " + DIAS_PARA_VOLVER_A_PREGUNTAR + " días.", () => ponerItem("fijos", f));
      break;
    }
    case "saltearFijo": {
      // «Este mes no»: no se anota nada y no se pregunta más por ese mes. El mes que viene vuelve a preguntar.
      const f = st.fijos.find((x) => x.id === v), mes = f && mesPendiente(f, hoy);
      if (!mes) break;
      ponerItem("fijos", conMesCerrado(f, mes));
      mostrarAviso("Listo, por " + V.mesTexto(mes).toLowerCase() + " no te pregunto más. No anoté nada.", () => ponerItem("fijos", f));
      break;
    }
    case "cambiarFijo": {
      // Confirmar con otro monto: se abre la hoja de anotar con los datos del fijo. Recién al guardar queda hecho ese mes.
      const f = st.fijos.find((x) => x.id === v), mes = f && mesPendiente(f, hoy);
      if (!mes) break;
      const { fecha, duda } = fechaAlConfirmar(f, mes, hoy, st.cfg.saldo);
      return abrirHoja({ tipo: f.tipo || "gasto", moneda: f.moneda === "USD" ? "USD" : "ARS", expr: enTeclado(f.monto), tocada: false, centavos: f.monto, categoria: f.categoria, medio: f.medio || "", fecha, detalle: f.nombre, desdeFijo: f.id, desdeFijoMes: mes, desdeFijoDuda: duda });
    }
    case "formSwitch": st.form.vals[v] = !st.form.vals[v]; break;
    case "guardarPlan": {
      const error = guardarForm();
      if (error) { st.form.error = error; break; }
      return volver();
    }
    case "borrarPlan":
      if (st.confirmar !== "plan") { st.confirmar = "plan"; break; }
      st.confirmar = "";
      borrarForm();
      return volver();
    /* categorías y medios */
    case "catTab": st.catTab = v; break;
    case "editarCat": st.editCat = { tipo: st.catTab, id: v }; abrir("editarCat"); break;
    case "agregarCat": {
      const id = "c_" + nuevoId().slice(0, 8);
      if (st.catTab === "medios") { st.cfg.medios.push({ id, nombre: "Nuevo medio", oculto: false, mod: Date.now() }); ponerConfig("medios", st.cfg.medios); }
      else {
        const lista = st.cfg.categorias[st.catTab];
        lista.splice(lista.findIndex((c) => c.id === RESPALDO[st.catTab]), 0, { id, nombre: "Nueva categoría", claves: [], oculta: false, mod: Date.now() });
        ponerConfig("categorias", st.cfg.categorias);
      }
      st.editCat = { tipo: st.catTab, id };
      abrir("editarCat");
      dibujar();
      raiz.querySelector('[data-act="catNombre"]')?.select();
      return;
    }
    /* el ícono de una categoría */
    case "elegirIcono": {
      const c = itemCat();
      if (!c || st.editCat.tipo === "medios" || !Art.iconoDeLista(v)) break;
      const deshacer = cambiarIcono(c, { icono: v === c.id ? undefined : v, dibujo: undefined });
      mostrarAviso("Listo: " + c.nombre + " tiene ícono nuevo.", deshacer);
      return volver();
    }
    case "dibujarCat": {
      const c = itemCat();
      if (!c || st.editCat.tipo === "medios") break;
      st.dibujo = limpiarDibujo(c.dibujo) || { c: 0, t: [] };
      abrir("dibujoCat");
      break;
    }
    case "dibujoColor": if (st.dibujo) st.dibujo = { ...st.dibujo, c: Math.max(0, Math.min(COLORES_DIBUJO.length - 1, Math.trunc(Number(v)) || 0)) }; break;
    case "dibujoGrosor": st.trazoG = GROSORES[+v] ? +v : GROSOR_INICIAL; break;
    case "trazoDeshacer": if (st.dibujo) st.dibujo = sinUltimo(st.dibujo); break;
    case "trazoBorrar": {
      const antes = st.dibujo, id = st.editCat?.id;
      if (!antes?.t.length) break;
      st.dibujo = { c: antes.c, t: [] };
      // Deshacer solo si se sigue dibujando el de esa misma categoría.
      mostrarAviso("Borré el dibujo.", () => { if (st.pantalla === "dibujoCat" && st.editCat?.id === id) st.dibujo = antes; });
      break;
    }
    case "dibujoListo": {
      const c = itemCat(), d = limpiarDibujo(st.dibujo);
      if (!c || st.editCat.tipo === "medios") break;
      if (!d) { mostrarAviso("Primero dibujá algo con el dedo, adentro del cuadro."); break; }
      const deshacer = cambiarIcono(c, { icono: undefined, dibujo: d });
      st.dibujo = null;
      mostrarAviso("Listo: " + c.nombre + " tiene tu dibujo.", deshacer);
      // De vuelta a la categoría: se saltea la lista de íconos (son dos pantallas atrás).
      if (history.state?.p === "dibujoCat") { history.go(-2); return; }
      st.pantalla = "editarCat";
      break;
    }
    case "catOcultar": {
      const c = itemCat();
      if (st.editCat.tipo === "medios") c.oculto = !c.oculto; else c.oculta = !c.oculta;
      guardarCats(); break;
    }
    /* hoja de anotar */
    case "fondo": if (e.target !== b) return; return cerrarHoja();
    case "cerrarHoja": return cerrarHoja();
    case "tipo":
      if (s.tipo !== v) { s.tipo = v; s.categoria = st.cfg.categorias[v].find((c) => !c.oculta)?.id || RESPALDO[v]; s.catBase = s.categoria; if (!s.catTocada) sugerirCategoria(); }
      if (v === "ingreso" && !s.medio) s.medio = "transferencia";
      break;
    case "cat": s.categoria = v; s.catTocada = true; break;
    case "olvidar": ponerAprendida(v, ""); mostrarAviso("Listo, lo olvidé."); break;
    case "olvidarTodo":
      if (st.confirmar !== "olvidar") { st.confirmar = "olvidar"; break; }
      st.confirmar = "";
      ponerConfig("aprendidas", Object.fromEntries(Object.keys(st.cfg.aprendidas || {}).map((k) => [k, ""])));
      mostrarAviso("Listo, olvidé todo lo que me habías enseñado."); return volver();
    case "medio": s.medio = s.medio === v ? "" : v; break;
    case "fecha": s.fecha = v; break;
    case "tecla": {
      // Al editar, un número reemplaza el monto anterior; + o − siguen desde él.
      let x = s.tocada || !/^\d$|^000$/.test(v) ? s.expr : "";
      const parte = x.replace(/.*[+−]/, "");
      if (v === ",") x = !s.tocada ? "0," : parte.includes(",") ? x : x + (parte ? "," : "0,"); // los centavos: «12,50»
      else if (/^\d/.test(v) && (/,\d\d$/.test(parte) || (v === "000" && parte.includes(",")))) { /* después de la coma van dos números y nada más */ }
      else if (v === "⌫") x = x.slice(0, -1);
      else if (v === "+" || v === "−") { if (x && !/[+−]$/.test(x)) x += v; }
      else if (parte.length < 10) x = (x + v).replace(/(^|[+−])0+(\d)/g, "$1$2");
      s.expr = x; s.tocada = true; s.error = ""; break;
    }
    case "guardar": {
      const total = s.tocada ? evaluar(s.expr) : s.centavos;
      if (total <= 0) { s.error = "Poné un monto mayor a cero."; break; }
      if (s.enCuotas && s.tipo === "gasto" && s.modo !== "editar") {
        if (!s.nCuotas) { s.error = "Elegí en cuántas cuotas."; break; }
        if (total < s.nCuotas) { s.error = "El monto es muy chico para tantas cuotas."; break; }
        if (s.moneda === "USD" && !cotizar(hoy)) { s.error = faltaDolar(); break; }
        const tarjeta = tarjetaElegida(s.tarjeta, s.tarjetaNueva);
        if (!tarjeta) { s.error = "Elegí la tarjeta o escribí una nueva."; break; }
        const mesCompra = s.fecha.slice(0, 7), segun = primeraCuota(s.fecha, st.tarjetas.find((t) => t.id === tarjeta));
        const c = { id: nuevoId(), tarjeta, detalle: (s.detalle.trim() || V.nombreCat(s.categoria)).slice(0, 60), categoria: s.categoria, moneda: s.moneda, total, cuotas: s.nCuotas,
          desde: segun?.desde || (s.primera === "sig" ? cambiarMes(mesCompra, 1) : mesCompra), dia: segun?.dia || Number(s.fecha.slice(8, 10)), previas: 0, hechas: 0, ts: Date.now(), mod: Date.now() };
        const antes = infoRacha(st.movs, st.dias, hoy);
        // Anotar la compra sí cuenta para la racha (las cuotas que se anotan solas, no).
        if (!st.dias.some((d) => d.fecha === hoy)) ponerDia({ fecha: hoy, anoto: true });
        const quitar = guardarCompra(c, null);
        const $ = (n) => V.plata(n, s.moneda === "USD" ? { moneda: "US$ " } : {});
        mostrarAviso(c.detalle + ": " + c.cuotas + " cuotas de " + $(Math.floor(total / c.cuotas)) + ".", quitar);
        revisarFestejo(antes);
        cerrarHoja();
        break;
      }
      const anterior = s.modo === "editar" ? st.movs.find((x) => x.id === s.id) : null;
      const mov = { id: s.id || nuevoId(), tipo: s.tipo, monto: total, detalle: s.detalle.trim(), categoria: s.categoria, medio: s.medio, fecha: s.fecha, ts: anterior?.ts || Date.now(), mod: Date.now(), ...(s.sinPlata && { sinPlata: true }) };
      if (s.moneda === "USD") {
        // Se guarda el monto en dólares, la cotización usada (fecha y fuente) y el monto en pesos.
        // Al corregir otra cosa (la categoría, el detalle), los pesos quedan como se anotaron: con el dólar de ese momento.
        const igual = anterior?.usd?.monto === total && anterior.fecha === s.fecha;
        const d = st.cfg.dolar, c = igual ? anterior.usd : dolarPara(s.en, d.conversion === "hoy" ? hoy : s.fecha);
        if (!c) { s.error = faltaDolar(); break; }
        mov.monto = igual ? anterior.monto : aPesos(total, c.valor);
        mov.usd = igual ? anterior.usd : { monto: total, valor: c.valor, fecha: c.fecha, tipo: c.tipo, fuente: c.fuente, estimado: c.estimado, ...((s.en === "usdt" || s.en === "usdc") && { en: s.en }) };
      }
      // Si corrige la categoría de algo, o la elige a mano al anotar, la próxima vez ya la sabe.
      const enseno = mov.detalle && (anterior ? anterior.categoria !== mov.categoria : s.catTocada);
      const olvidar = enseno ? aprender(mov.detalle, mov.categoria) : null;
      if (anterior?.id.startsWith("imp_") && anterior.categoria !== mov.categoria && mov.detalle)
        ponerConfig("aprendidas", Object.fromEntries(Object.entries({ ...(st.cfg.aprendidas || {}), [claveComercio(mov.detalle)]: mov.categoria }).slice(-500)));
      anotar(mov, anterior);
      if (enseno) { const deshacerMov = st.aviso.deshacer; mostrarAviso(unir(st.aviso.texto, "La próxima vez ya va a " + V.nombreCat(mov.categoria).split("/")[0]), () => { deshacerMov(); olvidar(); }); }
      const fijo = s.desdeFijo && st.fijos.find((x) => x.id === s.desdeFijo);
      if (fijo) {
        // Lo que se cobra varía: la próxima vez se propone el último monto.
        const mismoMonto = fijo.tipo === "ingreso" && s.moneda === (fijo.moneda === "USD" ? "USD" : "ARS");
        const deshacerMov = st.aviso.deshacer;
        ponerItem("fijos", { ...conMesCerrado(fijo, s.desdeFijoMes || hoy.slice(0, 7)), ...(mismoMonto && { monto: total }) });
        // (Si entró o salió de otra plata no tocó los pesos: no hay nada que preguntar sobre ellos.)
        if (s.desdeFijoDuda && st.guiaPaso === null && !st.dudaSaldo && !mov.aPlata && !mov.dePlata) st.dudaSaldo = { ids: [mov.id] };
        mostrarAviso(st.aviso.texto, () => { deshacerMov(); ponerItem("fijos", fijo); st.dudaSaldo = null; });
      }
      // Desde «Mi plata», al guardar se vuelve atrás para ver cómo cambió el número.
      if (st.pantalla === "plata" && history.state?.hoja) { st.hoja = null; history.go(-2); return; }
      cerrarHoja();
      break;
    }
    case "borrarMov": {
      if (st.confirmar !== "mov") { st.confirmar = "mov"; break; }
      st.confirmar = "";
      const x = st.movs.find((m) => m.id === s.id);
      quitarMov(s.id);
      mostrarAviso("Borrado: " + (x.detalle || V.nombreCat(x.categoria)), () => guardarMov(x));
      cerrarHoja();
      break;
    }
    default: return;
  }
  dibujar();
  if (["tecla", "cat", "medio", "fecha", "tipo", "filtro", "catTab", "tema", "borrarMov", "borrarTodo", "planTab", "formSel", "formSwitch", "fijoActivo", "borrarPlan", "grupoTab", "gSel", "gEntre", "gPj", "gPjDetalle", "gCam", "gGente", "gPaga", "celda", "columna", "gSoyYo", "grupoLoc", "elegirYo", "borrarG", "tuMesMontos", "enCuotas", "hojaCuotas", "hojaTarjeta", "hojaPrimera", "billetera", "monedaHoja", "notifCant", "notifForma", "notifTipo", "notifNM", "pinNuevo", "tapar", "dolarTipo", "dolarFuente", "dolarConv", "copiaAuto", "copiaCada", "quitarPin", "aplicarCopia"].includes(act))
    raiz.querySelector(`[data-act="${act}"]${b.dataset.k ? `[data-k="${CSS.escape(b.dataset.k)}"]` : ""}${v ? `[data-v="${CSS.escape(v)}"]` : ""}`)?.focus();
});

// Dibujar el ícono de una categoría: cada trazo terminado se suma al dibujo (con sus topes) y recién ahí se redibuja.
prepararLienzo(raiz, (trazo) => {
  if (!st.dibujo || st.pantalla !== "dibujoCat") return;
  const listo = trazoListo(trazo), antes = st.dibujo, nuevo = conTrazo(antes, listo, st.trazoG);
  const entro = nuevo.t.length > antes.t.length ? nuevo.t[nuevo.t.length - 1].length : 0;
  st.dibujo = nuevo;
  if (entro < listo.length) mostrarAviso(entro ? "Ese trazo quedó cortado: el dibujo ya está lleno. Deshacé alguno para seguir." : "El dibujo ya está lleno. Deshacé algún trazo para seguir.");
  dibujar();
});

raiz.addEventListener("input", (e) => {
  const act = e.target.dataset.act, val = e.target.value;
  if (act === "detalle") { st.hoja.detalle = val; if (sugerirCategoria()) dibujar(); }
  else if (act === "buscar") { st.filtro.texto = val; dibujar(); }
  else if (act === "nombre") st.cfg.nombre = val;
  else if (act === "platCampo") { const k = e.target.dataset.k; st.plataEd[k] = val; st.plataEd.error = st.plataEd.errorMueve = ""; if (k === "mueve" || k === "pesos") dibujar(); }
  else if (act === "platCosa") { st.plataEd.cosas[+e.target.dataset.i][e.target.dataset.k] = val; st.plataEd.error = ""; }
  else if (act === "plataMonto") { st.plataTexto = val; st.plataError = ""; if (st.dudaPlata) { st.dudaPlata = null; const p = e.target.selectionStart; dibujar(); const c = raiz.querySelector('[data-act="plataMonto"]'); c?.focus(); c?.setSelectionRange?.(p, p); } }
  else if (act === "varioCampo") { st.varios.editando[e.target.dataset.k] = val; st.varios.editando.error = ""; }
  else if (act === "catNombre") itemCat().nombre = val;
  else if (act === "gcampo") { st.gform.vals[e.target.dataset.k] = val; st.gform.error = ""; dibujar(); }
  else if (act === "gPersona") st.gform.vals.miembros[+e.target.dataset.i][e.target.dataset.k] = val;
  else if (act === "gPeso") { st.gform.vals.w[e.target.dataset.k] = val; st.gform.error = ""; dibujar(); }
  else if (act === "gPP") { st.gform.vals.pp[e.target.dataset.k] = val; st.gform.error = ""; }
  else if (act === "pegado") { st.compartir.pegado = val; st.compartir.error = ""; }
  else if (act === "comTexto") { st.com.texto = val; st.com.error = ""; st.com.listo = false; }
  else if (act === "comNombre") st.com.nombre = val;
  else if (act === "hojaTarjetaNueva") { st.hoja.tarjetaNueva = val; if (val.trim()) st.hoja.tarjeta = ""; st.hoja.error = ""; }
  else if (act === "codigoVinculo") { st.vinc.pegado = val; st.vinc.error = ""; }
  else if (act === "nombreNuevo") st.nombreNuevo = val;
  else if (act === "aliasQuien") { st.aliasQuien = val; st.errorQuien = ""; }
  else if (act === "miAlias") { st.errorAlias = ""; }
  else if (act === "copiaC1") st.copiaFlujo.c1 = val;
  else if (act === "copiaC2") st.copiaFlujo.c2 = val;
  else if (act === "campo") { st.form.vals[e.target.dataset.k] = val; st.form.error = ""; dibujar(); }
  else if (act === "catClaves") itemCat().claves = val.split(",").map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 60);
});
raiz.addEventListener("change", (e) => {
  const act = e.target.dataset.act;
  if (act === "otra" && e.target.value) { st.hoja.fecha = e.target.value > hoy ? hoy : e.target.value; dibujar(); }
  else if (act === "platDonde") { st.plataEd.donde = appValida(e.target.value); st.plataEd.error = ""; dibujar(); }
  else if (act === "dolarApp") {
    const app = appValida(e.target.value), antes = st.cfg.dolar.tipo;
    st.cfg.dolar.tipo = app ? "cripto:" + app : "cripto"; st.dolarPendiente = null; st.dolarError = "";
    if (app && st.cfg.dolar.fuente === "manual") st.cfg.dolar.fuente = "dolarapi";
    ponerConfig("dolar", st.cfg.dolar);
    if (tocaActualizar(st.cfg.dolar, st.cotizaciones, hoy, "23:59")) actualizarDolar(false, antes); else dibujar();
  }
  else if (act === "filtroCat") { st.filtro.cat = e.target.value; dibujar(); }
  else if (act === "campoSel" || act === "campoFecha") { st.form.vals[e.target.dataset.k] = e.target.value; dibujar(); }
  else if (act === "nombre") ponerConfig("nombre", e.target.value.trim());
  else if (act === "varioCat") st.varios.editando.categoria = e.target.value;
  else if (act === "notifHora" && e.target.value) { st.cfg.notif.horas[+e.target.dataset.i] = e.target.value; ponerConfig("notif", st.cfg.notif); programarAvisos(); }
  else if ((act === "notifDesde" || act === "notifHasta") && e.target.value) { st.cfg.notif.noMolestar[act === "notifDesde" ? "desde" : "hasta"] = e.target.value; ponerConfig("notif", st.cfg.notif); programarAvisos(); }
  else if (act === "dolarHora" && e.target.value) { st.cfg.dolar.hora = e.target.value; ponerConfig("dolar", st.cfg.dolar); }
  else if (act === "dolarManual") {
    const c = leerMonto(e.target.value, true), habia = !!cotizar(hoy);
    st.cfg.dolar.manual = c && c >= 100 && c <= 1e9 ? c : 0; ponerConfig("dolar", st.cfg.dolar); loQueEsperabaElDolar(habia); dibujar();
  } else if (act === "impArchivo") {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 10e6) { st.imp.error = "Ese archivo es muy grande. Bajá el resumen de menos meses."; return dibujar(); }
    st.imp.leyendo = true; st.imp.error = ""; dibujar();
    f.arrayBuffer().then(async (buf) => {
      const u8 = new Uint8Array(buf);
      const esPDF = u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46; // "%PDF"
      const filas = esPDF ? filasDesdePDF(await textoDePDF(u8)) : u8[0] === 0x50 && u8[1] === 0x4b ? await leerXLSX(u8) : leerCSV(new TextDecoder().decode(u8));
      const movs = armarMovimientos(filas, st.cfg.categorias, st.movs, st.imp.medio, st.cfg.aprendidas || {});
      if (!movs.length && !filas.length) throw new Error("vacío");
      st.imp.movs = movs;
      st.imp.elegidos = new Set(movs.map((m) => m.id));
      if (!movs.length) st.imp.error = "No encontré movimientos nuevos en ese archivo. Si ya lo habías traído, está todo anotado.";
    }).catch(() => { st.imp.error = navigator.onLine === false ? "Para leer un PDF por primera vez hace falta internet. Probá de nuevo con conexión." : "No pude leer ese archivo. Usá el «Resumen de cuenta» en PDF, o un Excel o CSV."; })
      .finally(() => { st.imp.leyendo = false; dibujar(); });
  } else if (act === "copiaArchivo") {
    const a = e.target.files?.[0];
    if (!a) return;
    if (a.size > 20e6) { st.copiaFlujo.error = "Ese archivo es demasiado grande para ser una copia."; return dibujar(); }
    a.text().then((t) => { st.copiaFlujo.texto = t; st.copiaFlujo.error = ""; });
  }
  else if (act === "miAlias") {
    const al = validarAlias(e.target.value);
    if (!al.ok) { st.errorAlias = al.error; dibujar(); return; }
    ponerConfig("alias", al.alias);
    // Mi alias nuevo llega solo a todos mis grupos (a los conectados, también a los celus de los demás).
    if (al.alias) st.grupos.filter((g) => g.yo).forEach((g) => { const n = conMiAlias(g, al.alias); if (n !== g) guardarGrupo(n); });
    dibujar();
  }
  else if (act === "billeteraOtra") { ponerConfig("medios", billeteraConHora(ponerBilletera(st.cfg.medios, e.target.value))); dibujar(); }
  else if (act === "catNombre") {
    const c = itemCat();
    c.nombre = e.target.value.trim() || (st.editCat.tipo === "medios" ? "Medio sin nombre" : "Sin nombre");
    guardarCats(); dibujar();
  } else if (act === "catClaves") guardarCats();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && (st.hoja || st.festejo)) { if (st.hoja) cerrarHoja(); else { st.festejo = null; dibujar(); } }
});

/* ---------- arranque ---------- */
function cargarEjemplo() {
  datosDeEjemplo(hoy).forEach((x) => { if (!st.movs.some((m) => m.id === x.id)) guardarMov(x); });
  const plan = planDeEjemplo(hoy);
  PLAN.forEach((l) => plan[l].forEach((x) => { if (!st[l].some((i) => i.id === x.id)) ponerItem(l, x); }));
  if (!st.grupos.some((g) => g.id === "ej_g1")) guardarGrupo(grupoDeEjemplo(hoy));
}
// En la dirección vieja: quien no tiene nada se va solo a la nueva; quien tiene datos, se los lleva.
const enLaVieja = enDireccionVieja(globalThis.__miguitaHost || location.hostname);
if (enLaVieja && !st.cfg.mudada && !st.movs.some((m) => !m.id.startsWith("ej_")) && !st.grupos.some((g) => !g.id.startsWith("ej_"))) {
  location.replace("https://" + DIRECCION + location.hash);
  await new Promise(() => {});
}
// La primera vez: en un celu, primero qué es la app y cómo instalarla. Instalada o en una compu, directo a Inicio.
if (enLaVieja) irA("mudanza");
else if (!st.cfg.primeraVez) {
  if (instalada() || navegadorActual().so === "compu") ponerConfig("primeraVez", hoy);
  else { st.desdePrimera = true; irA("instalar"); }
}
if (!st.cfg.guiaHecha && !st.movs.length && !enLaVieja) { st.guiaPaso = 0; st.guiaBase = 0; }
// Desde cuándo lo comprado con crédito espera al pago de la tarjeta (ver marcarTarjeta). Es de cada dispositivo.
if (!st.cfg.creditoDesde) ponerConfig("creditoDesde", Date.now());
revisarFijos();
revisarCuotas();
revisarSalvavidas();
sincronizarTodos();
sincronizarVinculo();
vigilarVinculo();
programarAvisos();
// Link para conectar este dispositivo: ...#v=<código>
// Link para unirse a un grupo: ...#g=<código largo> o ...#u=<código corto>
// Se atienden al abrir la app y también si la app ya estaba abierta (el link solo cambia el final de la dirección).
function abrirLink(redibujar = true) {
  const h = location.hash;
  if (enLaVieja || !/^#[vgum]=/.test(h)) return;
  const codigo = decodeURIComponent(h.slice(3).split("&")[0]);
  history.replaceState({ p: st.pantalla }, "", location.pathname + location.search);
  if (h.startsWith("#m=")) {
    // Viene de la dirección vieja con sus datos.
    st.desdePrimera = false; ponerConfig("primeraVez", hoy); terminarGuia();
    mudanza.recibir(codigo, h.includes("&s=1"), h.includes("&p=1"));
  } else if (h.startsWith("#v=")) {
    st.vinc = { pegado: codigo, error: "", trabajando: false, verCodigo: false };
    if (!st.cfg.primeraVez || st.desdePrimera) { st.desdePrimera = false; ponerConfig("primeraVez", hoy); terminarGuia(); irA("inicio"); }
    abrir("dispositivos"); prepararVinculo();
  } else {
    st.compartir = { codigo: "", svg: "", pegado: codigo, error: "", escaneando: false };
    st.grupoId = null;
    if (!st.cfg.primeraVez || st.desdePrimera) { st.desdePrimera = false; ponerConfig("primeraVez", hoy); irA("inicio"); }
    abrir("compartir");
    unirCodigo(codigo);
  }
  if (redibujar) dibujar();
}
abrirLink(false);
addEventListener("hashchange", () => abrirLink());
// Instalar con un toque: Chrome avisa que se puede instalar (arranque.js guarda ese aviso) y la app lo usa para el botón.
// El aviso puede llegar mientras la persona escribe: dibujar() conserva lo escrito.
let pedidoInstalar = window.__miguitaPedido || null;
st.puedeInstalar = !!pedidoInstalar;
window.__miguitaInstalable = () => { pedidoInstalar = window.__miguitaPedido; st.puedeInstalar = true; if (["instalar", "inicio"].includes(st.pantalla) && !st.hoja) dibujar(); };
addEventListener("appinstalled", () => { pedidoInstalar = null; st.puedeInstalar = false; if (st.pantalla === "instalar" || st.pantalla === "inicio") irA("yaInstalada"); dibujar(); });
// Tocar el aviso abre la hoja de anotar.
const anotarDesdeAviso = () => { if (location.hash === "#anotar") { history.replaceState({ p: "inicio" }, "", location.pathname + location.search); abrirHoja(); } };
addEventListener("hashchange", anotarDesdeAviso);
// Tapa para la multitarea (se ve a Miguita en vez de los números).
document.body.insertAdjacentHTML("beforeend", `<div id="tapa" aria-hidden="true">${Art.miguita("ok")}</div>`);
// Desde que el pan es toda la plata junta, la primera vez se abre ahí (después, en la última que quedó a la vista).
if (!st.cfg.panTotal) { if (st.cfg.vistaPlata) quitarConfig("vistaPlata"); ponerConfig("panTotal", true); }
preciosAlDia();
dibujar();
window.__miguitaLista = true;
contarUso();
anotarDesdeAviso();

// Versión nueva: el modo sin internet la baja en segundo plano y la app ofrece actualizar con un toque.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    const avisar = () => { if (reg.waiting && habia) { st.versionNueva = reg.waiting; dibujar(); } };
    // La versión nueva puede haber empezado a bajarse antes de que la app llegue a escuchar: se sigue también esa.
    const seguir = (w) => w?.addEventListener("statechange", avisar);
    avisar();
    seguir(reg.installing);
    reg.addEventListener("updatefound", () => seguir(reg.installing));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}).then(avisar); });
  }).catch(() => {});
  let recargando = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (habia && !recargando) { recargando = true; location.reload(); } });
}
