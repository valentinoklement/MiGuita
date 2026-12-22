// De dónde sale la plata cuando los pesos no alcanzan.
// Quien tiene su plata en dólares o USDT y la va vendiendo de a poco no anota cada venta: elige una de sus platas (cfg.platas.respaldo)
// y la app hace esa cuenta sola. La regla: se gasta primero de los pesos; lo que falta sale de esa plata, al precio de ese momento.
//   · cubrir: si lo que queda en pesos está abajo de cero, pasa de la plata a los pesos justo lo que falta. Es un «Pasar a pesos» que se
//     hace solo: baja la plata, sube saldo.monto, y la suma de las dos (con la plata al precio de hoy) no cambia.
//   · El gasto que lo provocó se lleva anotado cuánto se pasó por él: mov.cub = { id, n, p, t } (de cuál, cuánto de esa plata, cuántos pesos
//     y cuándo). Si ese gasto se borra, se achica o deja de contar, eso vuelve (devolver).
//   · Lo que se cobra en dólares entra a esa plata y no a los pesos: mov.aPlata = { id, n, t }, y el movimiento queda previo (no mueve los
//     pesos; ver cuenta() en saldo.js). Si se borra o se cambia, sale lo que había entrado (salir).
//   · Guardar en una meta en dólares saca de esa plata, y sacar de la meta vuelve a ponerlo (porMeta).
// Nada de acá decide si un movimiento cuenta en los pesos: eso sigue siendo cuenta(), en saldo.js.
// Los montos de la plata van en sus centavos (1 USDT = 100) y pueden tener decimales: así lo que sale vale justo lo que faltaba.
import { limpiar, enPesos, PUEDE_RESPALDAR } from "./platas.js";
import { cuenta, podesUsar, saldoEfectivo, sumarPesos, enMetas, despuesDeCargar } from "./saldo.js";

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
const conMonto = (q, id, monto, hoy) => ({ ...q, items: q.items.map((x) => (x.id === id ? { ...x, monto, fecha: hoy } : x)) });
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
export function responderMetas(platas, adentro, hoy) {
  const { porPreguntar = 0, ...q } = limpiar(platas), x = respaldoDe(q);
  return adentro && x ? conMonto(q, x.id, Math.max(0, x.monto - porPreguntar), hoy) : q;
}
// Cambió lo guardado en una meta en dólares sin decir de dónde salió (meta nueva con algo ya guardado, o el número corregido a mano):
// si subió, se pregunta por esa parte; si bajó, hay menos por preguntar.
export function metaCorregida(platas, delta) {
  const { porPreguntar = 0, ...q } = limpiar(platas), n = Math.max(0, porPreguntar + delta);
  return !respaldoDe(q) || n === porPreguntar ? null : { ...q, ...(n > 0 && { porPreguntar: n }) };
}
// Guardar en una meta en dólares (delta < 0) o sacar de ella (delta > 0) mueve la plata de respaldo. null si no corresponde.
export function porMeta(platas, meta, delta, hoy) {
  const q = limpiar(platas), x = respaldoDe(q);
  if (!x || meta.moneda !== "USD" || meta.id.startsWith("ej_") || !delta) return null;
  return conMonto(q, x.id, Math.max(0, x.monto + delta), hoy);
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

// ¿Este movimiento nuevo es plata en dólares que entra a la plata de respaldo? Lo de un grupo y lo de ejemplo, no.
export function entraAPlata(platas, mov) {
  return !!respaldoDe(platas) && mov.tipo === "ingreso" && !!mov.usd && !mov.previo && !mov.aPlata && mov.medio !== "credito" && !/^(ej_|gx_|gp_)/.test(mov.id);
}
// Entra: { platas, aPlata }.
export function entrar(platas, monto, hoy, ahora = Date.now()) {
  const q = limpiar(platas), x = respaldoDe(q);
  return { platas: conMonto(q, x.id, x.monto + monto, hoy), aPlata: { id: x.id, n: monto, t: ahora } };
}
// Lo que había entrado cambia (delta) o sale del todo (delta = −aPlata.n). Devuelve las platas, o null si ya no se puede deshacer.
export function ajustarEntrada(platas, aPlata, delta, hoy) {
  const q = limpiar(platas), x = q.items.find((y) => y.id === aPlata?.id);
  return vale(x, aPlata) && delta ? conMonto(q, x.id, Math.max(0, x.monto + delta), hoy) : null;
}

// Todo lo que hay que acomodar cuando un movimiento se guarda (antes = null), cambia (antes → mov) o se borra (mov = null). Se llama antes
// de tocar la lista. No se llama al deshacer ni al corregir los pesos a mano: ahí la app repone todo junto como estaba (ver app.js). e: { saldo, platas, movs (la lista todavía sin el cambio), metas, dolar, precios, hoy }. Lo que el movimiento lleva
// anotado (cub, aPlata, previo) se pone en el propio mov. Devuelve { saldo, platas, salio }: los mismos objetos si no cambiaron, y lo que
// salió de la plata por este cambio ({ id, n, p }, o null).
export function acomodar(e, antes, mov, ahora = Date.now()) {
  let { saldo, platas } = e, salio = null;
  // 1. Plata en dólares que entra a la plata (o que había entrado y ahora cambia o se va).
  const tenia = antes?.aPlata;
  if (tenia) {
    const sigue = !!mov && mov.tipo === "ingreso" && !!mov.usd;
    platas = ajustarEntrada(platas, tenia, (sigue ? mov.usd.monto : 0) - tenia.n, e.hoy) || platas;
    if (sigue) { mov.aPlata = { ...tenia, n: mov.usd.monto }; mov.previo = true; } else if (mov) { delete mov.aPlata; delete mov.previo; }
  } else if (mov && !antes && entraAPlata(platas, mov)) {
    const r = entrar(platas, mov.usd.monto, e.hoy, ahora);
    platas = r.platas; mov.aPlata = r.aPlata; mov.previo = true;
  }
  // 2. Lo que se había pasado por este gasto vuelve, si ahora resta menos. Uno que vuelve después de borrarse trae lo suyo anotado.
  let cub = antes ? antes.cub : mov?.cub;
  if (cub && !vigente(saldo, cub)) cub = null; // de antes de que la persona corrigiera sus pesos: ya no dice nada
  const ef = saldoEfectivo(saldo, e.movs), libre = efectoEnPesos(ef, mov) - efectoEnPesos(ef, antes);
  if (cub && libre > 0) { const r = devolver({ saldo, platas }, cub, libre, e.hoy); if (r) ({ saldo, platas, cub } = r); }
  if (mov) { if (cub) mov.cub = cub; else delete mov.cub; }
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
