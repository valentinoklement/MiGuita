// De qué plata sale lo que se gasta. Dos reglas (pedido del usuario, 2026-12-22):
//   A. Lo que se anota aclarando la moneda sale de la plata que la persona tiene en esa moneda, aunque tenga pesos: «15 usdt cena» baja
//      los USDT, «cena 20 euros» baja los euros. Lo que entra, igual: «cobré 500 dólares» sube los dólares. Los pesos no se tocan.
//      Ver «Lo anotado en una moneda» más abajo (plataDe, plataDelMov).
//   B. Lo que se anota sin aclarar sale de los pesos y, cuando no alcanzan, de la plata de respaldo. Es lo que sigue acá:
// De dónde sale la plata cuando los pesos no alcanzan.
// Quien tiene su plata en dólares o USDT y la va vendiendo de a poco no anota cada venta: elige una de sus platas (cfg.platas.respaldo)
// y la app hace esa cuenta sola. La regla: se gasta primero de los pesos; lo que falta sale de esa plata, al precio de ese momento.
//   · cubrir: si lo que queda en pesos está abajo de cero, pasa de la plata a los pesos justo lo que falta. Es un «Pasar a pesos» que se
//     hace solo: baja la plata, sube saldo.monto, y la suma de las dos (con la plata al precio de hoy) no cambia.
//   · El gasto que lo provocó se lleva anotado cuánto se pasó por él: mov.cub = { id, n, p, t } (de cuál, cuánto de esa plata, cuántos pesos
//     y cuándo). Si ese gasto se borra, se achica o deja de contar, eso vuelve (devolver).
//   · Lo que se cobra en dólares entra a esa plata y no a los pesos: mov.aPlata = { id, n, t }, y el movimiento queda previo (no mueve los
//     pesos; ver cuenta() en saldo.js). Si se borra o se cambia, sale lo que había entrado. Lo que se gasta en dólares sale de ella:
//     mov.dePlata = { id, n, t }, también previo (regla A).
//   · Guardar en una meta en dólares saca de esa plata, y sacar de la meta vuelve a ponerlo (porMeta).
// Nada de acá decide si un movimiento cuenta en los pesos: eso sigue siendo cuenta(), en saldo.js.
// Los montos de la plata van en sus centavos (1 USDT = 100) y pueden tener decimales: así lo que sale vale justo lo que faltaba.
import { limpiar, enPesos, PUEDE_RESPALDAR } from "./platas.js";
import { cuenta, podesUsar, saldoEfectivo, sumarPesos, enMetas, despuesDeCargar } from "./saldo.js";
import { esDivisa } from "./divisas.js";

// Las platas de las que puede salir: un solo número en dólares.
export const candidatas = (p) => limpiar(p).items.filter((x) => PUEDE_RESPALDAR.includes(x.tipo) && !x.cosas);
// La elegida, o null.
export function respaldoDe(p) {
  const q = limpiar(p);
  return (q.respaldo && q.items.find((x) => x.id === q.respaldo)) || null;
}
// Falta preguntar de cuál: hay de dónde y la persona todavía no dijo ni que sí ni que no.
export const faltaElegir = (p) => limpiar(p).respaldo === undefined && candidatas(p).length > 0;

// Cuántos centavos de peso vale hoy un centavo de esa plata (0 si todavía no hay precio). Es la misma cuenta que se ve en Inicio.
export function precioDe(x, dolar, precios) {
  const v = enPesos({ ...x, monto: 1e6 }, dolar, precios);
  return v > 0 ? v / 1e6 : 0;
}
// mano: cuándo fue, si lo hizo la persona a mano (guardar o sacar de una meta en dólares). Lo mira vinculo.js al juntar dos dispositivos:
// lo que alguien tocó a mano no se pisa con la cuenta del otro.
const conMonto = (q, id, monto, hoy, mano = 0) => ({ ...q, items: q.items.map((x) => (x.id === id ? { ...x, monto, fecha: hoy, ...(mano && { mano }) } : x)) });
// Lo que la app movió sola en una plata se puede deshacer mientras la persona no haya escrito después, a mano, cuánto hay.
const vale = (x, sello) => !!x && !x.cosas && (sello?.t || 0) > (x.desde || 0);
// Lo mismo con los pesos: si después de pasar plata la persona cargó o corrigió «Mi plata», ese número ya lo tiene en cuenta.
const vigente = (saldo, cub) => despuesDeCargar(saldo, cub?.t);

// Cuánto mueve un movimiento los pesos: positivo si suma, negativo si resta, cero si no cuenta (o si no hay movimiento).
export const efectoEnPesos = (saldo, m) => (!m || !cuenta(saldo, m) ? 0 : m.tipo === "ingreso" ? m.monto : -m.monto);

// La persona eligió de cuál sale (id) o que de ninguna (""). Lo que ya tiene guardado en metas en dólares queda por preguntar:
// puede estar dentro del número que cargó en esa plata, o aparte.
// Eso se pregunta la primera vez que se elige: si después se apaga y se vuelve a prender, lo guardado ya está resuelto.
export function elegir(platas, id, metas = []) {
  const { porPreguntar = 0, ...q } = limpiar(platas), pedir = id ? (q.metasVistas ? porPreguntar : enMetas(metas, "USD")) : 0;
  return { ...q, respaldo: id, ...(id && { metasVistas: true }), ...(pedir > 0 && { porPreguntar: pedir }) };
}
// «Sí, están adentro»: eso no se puede usar, así que sale de la plata (hasta donde alcance). «No, los tengo aparte»: no cambia nada.
export function responderMetas(platas, adentro, hoy, ahora = Date.now()) {
  const { porPreguntar = 0, ...q } = limpiar(platas), x = respaldoDe(q);
  return adentro && x ? conMonto(q, x.id, Math.max(0, x.monto - porPreguntar), hoy, ahora) : q;
}
// Cambió lo guardado en una meta en dólares sin decir de dónde salió (meta nueva con algo ya guardado, o el número corregido a mano):
// si subió, se pregunta por esa parte; si bajó, hay menos por preguntar.
export function metaCorregida(platas, delta) {
  const { porPreguntar = 0, ...q } = limpiar(platas), n = Math.max(0, porPreguntar + delta);
  return !respaldoDe(q) || n === porPreguntar ? null : { ...q, ...(n > 0 && { porPreguntar: n }) };
}
// Guardar en una meta en dólares (delta < 0) o sacar de ella (delta > 0) mueve la plata de respaldo. null si no corresponde.
export function porMeta(platas, meta, delta, hoy, ahora = Date.now()) {
  const q = limpiar(platas), x = respaldoDe(q);
  if (!x || meta.moneda !== "USD" || meta.id.startsWith("ej_") || !delta) return null;
  return conMonto(q, x.id, Math.max(0, x.monto + delta), hoy, ahora);
}

// Si lo que queda en pesos está abajo de cero, lo que falta sale de la plata de respaldo. Devuelve null si no hay nada que hacer (o no se
// puede: sin plata cargada en pesos, sin precio, o sin nada en esa plata). Si no: { saldo, platas, id, n, p }, con lo que salió (n, en
// centavos de esa plata) y los pesos que entraron (p). Si no alcanza, sale todo lo que hay y los pesos siguen abajo por el resto.
export function cubrir({ saldo, platas, movs, metas, dolar, precios, hoy }) {
  const q = limpiar(platas), x = respaldoDe(q);
  if (!saldo || saldo.implicito || !x || !(x.monto > 0)) return null;
  const falta = -podesUsar(saldo, movs, metas), precio = precioDe(x, dolar, precios);
  if (!(falta > 0) || !precio) return null;
  const todo = falta / precio >= x.monto;
  const n = todo ? x.monto : falta / precio, p = todo ? Math.min(falta, enPesos(x, dolar, precios)) : falta;
  if (!(p > 0)) return null;
  return { saldo: sumarPesos(saldo, movs, metas, p, hoy).saldo, platas: conMonto(q, x.id, todo ? 0 : x.monto - n, hoy), id: x.id, n, p };
}
// Lo que se pasó por un gasto se anota en él (se suma a lo que ya tuviera). pesos: hasta cuánto se le puede anotar (lo que ese gasto resta).
export function conSello(mov, r, ahora = Date.now()) {
  const antes = mov.cub?.id === r.id ? mov.cub : null, lugar = mov.monto - (antes?.p || 0);
  if ((mov.cub && !antes) || !(lugar > 0)) return mov.cub || null;
  const p = Math.min(r.p, lugar), n = r.n * p / r.p;
  return { id: r.id, n: (antes?.n || 0) + n, p: (antes?.p || 0) + p, t: ahora };
}

// Un gasto por el que se había pasado plata ahora resta menos (se borró, se achicó, pasó a ser «de antes»): eso vuelve. libre: cuántos pesos
// dejó de restar. Los pesos bajan por lo que se había pasado y la plata lo recupera, salvo que después la persona haya escrito a mano
// cuánto tiene ahí. Devuelve null si no hay nada que devolver; si no { saldo, platas, cub }, con lo que sigue anotado en el gasto (o null).
export function devolver({ saldo, platas }, cub, libre, hoy) {
  if (!vigente(saldo, cub) || !(cub?.p > 0) || !(libre > 0)) return null;
  const q = limpiar(platas), x = q.items.find((y) => y.id === cub.id), p = Math.min(libre, cub.p), n = cub.n * p / cub.p;
  return { saldo: { ...saldo, monto: saldo.monto - p, sumado: Math.max(0, (saldo.sumado || 0) - p) }, platas: vale(x, cub) ? conMonto(q, x.id, x.monto + n, hoy) : q,
    cub: p < cub.p ? { ...cub, n: cub.n - n, p: cub.p - p } : null };
}

/* ---------- lo anotado en una moneda: entra o sale de la plata de esa moneda ---------- */
// En qué moneda está anotado un movimiento: "usd" (dólares, sin más), "usdt" o "usdc" (si se dijo así: mov.usd.en), "EUR", "BRL"…
// (mov.div = { m, n }: lo que se anotó en otra moneda; ver divisas.js), o "" si está en pesos.
export const monedaDe = (mov) => (mov?.usd ? (mov.usd.en === "usdt" || mov.usd.en === "usdc" ? mov.usd.en : "usd") : esDivisa(mov?.div?.m) ? mov.div.m : "");
// Cuánto es en esa moneda, en sus centavos (0 si no es un número que sirva).
const enSuMoneda = (mov) => { const n = mov?.usd ? mov.usd.monto : mov?.div?.n; return Number.isFinite(n) && n > 0 ? n : 0; };

// La plata que la persona tiene en esa moneda, o null. Solo las que son un número (no las que tienen varias monedas o acciones adentro).
//   · «usd» (dólares, sin decir cuáles): la de respaldo, que es de donde la persona dijo que gasta; si no eligió ninguna, la que cargó como
//     «Dólares». Nunca sus USDT o USDC si no los eligió: «netflix 10 dólares» puede ser un precio en dólares pagado en pesos.
//   · «usdt» o «usdc»: una de ese tipo; si no tiene ninguna, la de respaldo (quien cargó su Belo como «Dólares» y gasta de ahí).
//   · «EUR», «BRL»…: la que cargó en esa moneda.
// Si hay más de una, primero la de respaldo, después las que se ven en Inicio en su orden, y al final las que están apagadas.
export function plataDe(platas, que) {
  const q = limpiar(platas), solas = q.items.filter((x) => !x.cosas), resp = solas.find((x) => x.id === q.respaldo);
  let lista;
  if (esDivisa(que)) lista = solas.filter((x) => x.tipo === "div" && x.moneda === que);
  else if (que === "usd") lista = resp ? [resp] : solas.filter((x) => x.tipo === "usd");
  else if (que === "usdt" || que === "usdc") { lista = solas.filter((x) => x.tipo === que); if (!lista.length && resp) lista = [resp]; }
  else return null;
  const lugar = (x) => (x === resp ? -1 : q.ocultas.includes(x.id) ? q.orden.length : 0) + q.orden.indexOf(x.id) / (q.orden.length + 1);
  return [...lista].sort((a, b) => lugar(a) - lugar(b))[0] || null;
}

// ¿Este movimiento nuevo entra o sale de una de las platas? Devuelve esa plata, o null. No vale para lo que ya está contado (previo), lo
// comprado con crédito (sale cuando se paga la tarjeta), lo de un grupo ni lo de ejemplo.
// solo: se anotó solo (un fijo, una cuota). Ahí nadie aclaró nada en ese momento, así que queda como siempre: lo que se cobra en dólares
// entra a la plata de respaldo y lo que se paga sale de los pesos (y de ahí, si no alcanzan, de la de respaldo: regla B).
// Tampoco para lo que es comprar o guardar esa moneda («compré 100 dólares», «ahorré 50 usdt»: mov.sinPlata, lo marca anotar.js): ahí la
// moneda es lo que se compró, no con qué se pagó, y restarla de su plata sería hacer la cuenta al revés.
export function plataDelMov(platas, mov, solo = false) {
  if (!mov || mov.previo || mov.aPlata || mov.dePlata || mov.sinPlata || mov.medio === "credito" || /^(ej_|gx_|gp_)/.test(mov.id) || !enSuMoneda(mov)) return null;
  if (solo) return mov.tipo === "ingreso" && mov.usd ? respaldoDe(platas) : null;
  return plataDe(platas, monedaDe(mov));
}
// ¿Es plata que entra a una de las platas (y no a los pesos)?
export const entraAPlata = (platas, mov, solo = false) => mov.tipo === "ingreso" && !!plataDelMov(platas, mov, solo);
// Entra: { platas, aPlata }. id: a cuál (si no se dice, a la de respaldo).
export function entrar(platas, monto, hoy, ahora = Date.now(), id = "") {
  const q = limpiar(platas), x = (id && q.items.find((y) => y.id === id)) || respaldoDe(q);
  return { platas: conMonto(q, x.id, x.monto + monto, hoy), aPlata: { id: x.id, n: monto, t: ahora } };
}
// Sale: { platas, dePlata }. Si en la plata hay menos, sale lo que hay y queda en cero: la persona dijo que lo pagó con eso, así que el
// número que tenía cargado estaba viejo (los pesos no se tocan). En dePlata.n queda lo que de verdad salió, que es lo que vuelve si se borra.
export function salir(platas, id, monto, hoy, ahora = Date.now()) {
  const q = limpiar(platas), x = q.items.find((y) => y.id === id), n = Math.min(Math.max(0, x.monto), monto);
  return { platas: n > 0 ? conMonto(q, x.id, x.monto - n, hoy) : platas, dePlata: { id: x.id, n, t: ahora } };
}
// Lo que había salido cambia: de dePlata.n a pedido (0 = vuelve todo). Devuelve { platas, n }: cómo queda la plata y cuánto queda anotado
// en el movimiento. Si ya no se puede deshacer (esa plata no está, o la persona escribió después a mano cuánto hay), la plata no se toca.
export function ajustarSalida(platas, dePlata, pedido, hoy) {
  const q = limpiar(platas), x = q.items.find((y) => y.id === dePlata?.id);
  if (!vale(x, dePlata)) return { platas, n: pedido };
  const habia = cuanto(dePlata.n), hay = Math.max(0, x.monto + habia), n = Math.min(hay, cuanto(pedido));
  return { platas: n === habia ? platas : conMonto(q, x.id, hay - n, hoy), n };
}
// Lo que vale en pesos lo que entró o salió de una plata es lo que vale ahí: el precio de esa plata, el mismo con el que se ve en Inicio
// (los USDT, a lo que da su app al venderlos). Así lo anotado («Cena $25.500») es justo lo que cambia el «Te queda», y no un número
// parecido hecho con otro dólar. En dólares queda también como la cotización del movimiento (usd.valor). pedido: cuánto fue en esa
// moneda, aunque en la plata hubiera menos. Sin precio de esa plata, el movimiento queda con los pesos que traía.
// Los dólares en billete no tienen otro precio que el dólar de Ajustes, y con ese ya llegan cotizados (el de hoy o el del día del gasto,
// como haya elegido la persona): no se tocan.
function conSuPrecio(mov, platas, id, pedido, e) {
  const x = limpiar(platas).items.find((y) => y.id === id), precio = x && x.tipo !== "usd" ? precioDe(x, e.dolar, e.precios) : 0;
  if (!(precio > 0) || !(pedido > 0)) return;
  if (mov.usd) { const valor = Math.round(precio * 100); mov.usd = { ...mov.usd, valor, fecha: e.hoy }; mov.monto = Math.round(mov.usd.monto * valor / 100); }
  else mov.monto = Math.max(100, Math.round(pedido * precio / 100) * 100); // en otra moneda, en pesos enteros (como divisaEnPesos)
}
// Lo que había entrado cambia (delta) o sale del todo (delta = −aPlata.n). Devuelve las platas, o null si ya no se puede deshacer.
export function ajustarEntrada(platas, aPlata, delta, hoy) {
  const q = limpiar(platas), x = q.items.find((y) => y.id === aPlata?.id);
  return vale(x, aPlata) && delta && Number.isFinite(delta) ? conMonto(q, x.id, Math.max(0, x.monto + delta), hoy) : null;
}

// Un sello que llega roto (de una copia armada, de otro dispositivo) no puede romper la plata ni inventar plata: cuánto es siempre un
// número, de cero a lo que fue el movimiento.
const cuanto = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
const selloSano = (sello, mov) => ({ ...sello, n: Math.min(cuanto(sello.n), enSuMoneda(mov) || 1e15) });

// Qué le toca a un movimiento por su moneda (regla A). Es la única decisión: la usan acomodar, la hoja (para avisar antes de guardar)
// y app.js (para saber si hay algo que acomodar). antes: cómo estaba (null si es nuevo). Devuelve:
//   { sigue: true }   ya entraba o salía de una plata y lo sigue haciendo (mismo lado, misma moneda, sin crédito);
//   { plata: x }      tiene que entrar o salir de x: es nuevo, dejó de ser de la suya, o al corregirlo cambió algo que lo decide
//                     (la moneda: «cena 15» que eran 15 USDT; el lado: era un ingreso; o ya no es con crédito);
//   { adentro: x }    sería de x, pero se anotó antes de que la persona escribiera a mano cuánto hay ahí: ese número ya lo tiene en
//                     cuenta, así que no mueve nada (queda como «ya contado»). Solo al corregir: lo nuevo siempre mueve;
//   {}                nada: no está en una moneda con plata, o al corregirlo no cambió nada de eso (uno en dólares que se anotó solo, o
//                     antes de cargar esa plata, no empieza a salir de ella porque le cambien la categoría).
export function porSuMoneda(platas, antes, mov, solo = false) {
  if (!mov) return {};
  const sello = antes?.aPlata || antes?.dePlata;
  if (sello && mov.tipo === antes.tipo && mov.medio !== "credito" && (antes.usd ? !!mov.usd : !mov.usd)) return { sigue: true };
  const mirar = !antes || !!sello || monedaDe(antes) !== monedaDe(mov) || antes.tipo !== mov.tipo || (antes.medio === "credito" && mov.medio !== "credito");
  if (!mirar) return {};
  // El previo que venía con el sello se va con él; el de uno que ya estaba contado por otra razón, queda (y plataDelMov no lo toma).
  const x = plataDelMov(platas, { ...mov, aPlata: undefined, dePlata: undefined, previo: sello ? false : mov.previo }, solo);
  if (!x) return {};
  return antes && x.desde && (mov.ts || 0) <= x.desde ? { adentro: x } : { plata: x };
}

// Todo lo que hay que acomodar cuando un movimiento se guarda (antes = null), cambia (antes → mov) o se borra (mov = null). Se llama antes
// de tocar la lista. No se llama al deshacer ni al corregir los pesos a mano: ahí la app repone todo junto como estaba (ver app.js).
// e: { saldo, platas, movs (la lista todavía sin el cambio), metas, dolar, precios, hoy, solo? (se anotó solo: un fijo, una cuota) }. Lo que
// el movimiento lleva anotado (cub, aPlata, dePlata, previo) se pone en el propio mov. Devuelve { saldo, platas, salio }: los mismos objetos
// si no cambiaron, y lo que salió de la plata de respaldo por este cambio porque no alcanzaban los pesos ({ id, n, p }, o null).
export function acomodar(e, antes, mov, ahora = Date.now()) {
  let { saldo, platas } = e, salio = null;
  // 1. Regla A: lo anotado en una moneda que la persona tiene cargada entra o sale de esa plata (porSuMoneda decide).
  const d = porSuMoneda(platas, antes, mov, e.solo === true);
  const entro = antes?.aPlata ? selloSano(antes.aPlata, antes) : null, saco = !entro && antes?.dePlata ? selloSano(antes.dePlata, antes) : null, sello = entro || saco;
  if (sello) {
    // Ya entraba o salía de una. Si sigue, cambia solo la diferencia; si no, vuelve todo.
    // Cuánto: lo que dice el movimiento si se le corrigió el monto; si no, lo que de verdad se había movido (pudo ser menos de lo que se
    // dijo, si en la plata no alcanzaba: corregirle la categoría no vuelve a intentar sacar el resto). En otra moneda no se puede
    // corregir desde la hoja, así que queda lo que se dijo al anotarlo.
    const cambioMonto = !!d.sigue && !!mov.usd && !!antes.usd && cuanto(mov.usd.monto) !== cuanto(antes.usd.monto);
    const pedido = !d.sigue ? 0 : cambioMonto ? cuanto(mov.usd.monto) : sello.n;
    if (entro) platas = ajustarEntrada(platas, entro, pedido - entro.n, e.hoy) || platas;
    const r = saco ? ajustarSalida(platas, saco, pedido, e.hoy) : null;
    if (r) platas = r.platas;
    if (d.sigue) {
      if (entro) mov.aPlata = { ...entro, n: pedido }; else mov.dePlata = { ...saco, n: r.n };
      mov.previo = true; if (antes.div && !mov.div) mov.div = antes.div;
      // Si se volvió a cotizar (cambió cuánto fue, o la fecha), vale el precio de la plata; si solo se corrigió otra cosa, queda como estaba.
      if (mov.usd && antes.usd && (cambioMonto || mov.usd.valor !== antes.usd.valor)) conSuPrecio(mov, platas, sello.id, cuanto(mov.usd.monto), e);
    } else if (mov) { delete mov.aPlata; delete mov.dePlata; delete mov.previo; }
  }
  // Si ahora le toca una plata, deja de mover los pesos. Se marca antes del paso 2: así lo que se había pasado a pesos por él vuelve
  // primero a la plata, y recién después (paso 2 bis) sale lo suyo. Si no, «alquiler 150000» corregido a US$ 200 sacaba de una plata
  // a la que todavía le faltaba lo que iba a volver.
  if (d.plata || d.adentro) mov.previo = true;
  // 2. Lo que se había pasado por este gasto vuelve, si ahora resta menos. Uno que vuelve después de borrarse trae lo suyo anotado.
  let cub = antes ? antes.cub : mov?.cub;
  if (cub && !vigente(saldo, cub)) cub = null; // de antes de que la persona corrigiera sus pesos: ya no dice nada
  const ef = saldoEfectivo(saldo, e.movs), libre = efectoEnPesos(ef, mov) - efectoEnPesos(ef, antes);
  if (cub && libre > 0) { const r = devolver({ saldo, platas }, cub, libre, e.hoy); if (r) ({ saldo, platas, cub } = r); }
  if (mov) { if (cub) mov.cub = cub; else delete mov.cub; }
  // 2 bis. Ahora sí: entra o sale de su plata, y queda anotado al precio de esa plata. («adentro»: no mueve nada.)
  if (d.plata) {
    const n = enSuMoneda(mov), r = mov.tipo === "ingreso" ? entrar(platas, n, e.hoy, ahora, d.plata.id) : salir(platas, d.plata.id, n, e.hoy, ahora);
    platas = r.platas;
    if (r.aPlata) mov.aPlata = r.aPlata; else mov.dePlata = r.dePlata;
    conSuPrecio(mov, platas, d.plata.id, n, e);
  }
  // 3. Con el cambio hecho, si los pesos quedaron abajo, lo que falta sale de la plata y el gasto se lo lleva anotado.
  const lista = e.movs.filter((x) => x.id !== (antes || mov).id).concat(mov ? [mov] : []);
  const r = cubrir({ ...e, saldo, platas, movs: lista });
  if (r) {
    ({ saldo, platas } = r); salio = { id: r.id, n: r.n, p: r.p };
    if (mov && efectoEnPesos(saldo, mov) < 0) { const c = conSello(mov, r, ahora); if (c) mov.cub = c; }
  }
  return { saldo, platas, salio };
}

// El punto de partida en pesos que hace falta para que la cuenta ande: si la persona nunca cargó sus pesos, el número de ahora (el que
// sale de sus ingresos, o cero) pasa a serlo. Devuelve lo mismo que sumarPesos: { saldo, previos }.
export const partida = (movs, metas, hoy, ahora = Date.now()) => sumarPesos(null, movs, metas, 0, hoy, ahora);
