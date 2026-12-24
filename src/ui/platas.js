// Mis platas: dólares, cripto, inversiones y lo demás, qué se ve en Inicio y en qué orden.
import { Art } from "../art/art.js";
import { formatear, leerMonto, montoEnCampo } from "../logic/dinero.js";
import { limpiar, TIPOS_PLATA, MONEDAS_DIV, CON_APP, CON_COSAS, MAX_COSAS, PUEDE_RESPALDAR, etiquetaDe, enOtraMoneda, enPesos, cambioDe, detalleDe, sinPrecio, nombreMercado } from "../logic/platas.js";
import { plataDe } from "../logic/respaldo.js";
import { pluralDivisa } from "../logic/divisas.js";
import { APPS, MERCADOS, nombreApp, textoCantidad } from "../logic/precios.js";
import { dolarElegido, dolarDicho } from "../logic/dolar.js";
import { podesUsar, saldoEfectivo, apartado } from "../logic/saldo.js";
import { esc } from "./pantallas.js";

export function crearVistasPlatas(st, hoy, V) {
  const { back, hdr, lbl, crd, interruptor, chips } = V.ayudas;
  const { plata } = V;
  const dolar = () => dolarElegido(st.cfg.dolar, hoy, st.cotizaciones)?.valor || 0;
  const precios = () => st.cfg.precios || {};
  const monto = (x) => formatear(x.monto, { moneda: etiquetaDe(x), oculto: st.cfg.ocultar });

  function fila(p, id, i) {
    const x = p.items.find((y) => y.id === id), d = dolar();
    const nombre = id === "total" ? "Te queda" : id === "pesos" ? "Pesos" : esc(x.nombre);
    const v = x ? enPesos(x, d, precios()) : null, cambio = x ? V.cambioTexto(cambioDe(x, d, precios())) : "";
    const donde = x?.donde ? " · en " + esc(nombreApp(x.donde)) : x?.tipo === "acc" ? " · " + nombreMercado(x.mercado) : "";
    // Con varias monedas o acciones: el total arriba y cada una con su cantidad y lo que vale.
    const cosas = x?.cosas ? detalleDe(x, d, precios()).map((c) => `<small class="cosa"><span>${st.cfg.ocultar ? "•••••" : textoCantidad(c.n)} ${esc(c.t)}</span><span>${c.pesos === null ? "sin precio" : plata(V.entero(c.pesos))}</span></small>`).join("") : "";
    // Los pesos, con el mismo número que en Inicio. Tocarlos lleva a corregirlos, como cualquier otra plata.
    const saldo = saldoEfectivo(st.cfg.saldo, st.movs), pesos = id === "pesos" ? podesUsar(saldo, st.movs, st.metas) : null;
    const sub = id === "total" ? "Todo junto: la suma de las que están prendidas" : id === "pesos" ? (pesos === null ? "Tocá para poner cuántos tenés" : plata(pesos) + (apartado(saldo, st.metas) ? ", sin lo de tus metas" : "") + " · baja y sube con lo que anotás") :
      (x.cosas ? (v === null ? "Falta traer el precio" : plata(V.entero(v)) + (sinPrecio(x, d, precios()).length ? " · falta sumar " + sinPrecio(x, d, precios()).join(", ") : "")) : monto(x) + (enOtraMoneda(x) && v !== null ? " · ≈ " + plata(V.entero(v)) : "")) + donde +
      (p.respaldo === id ? " · de acá sale lo que gastás cuando no alcanzan los pesos" : "");
    const dato = `<b>${nombre}</b><small>${sub}</small>${cosas}${cambio ? `<small>${cambio[0].toUpperCase() + cambio.slice(1)}</small>` : ""}`;
    const clase = id === "total" ? "pd-total" : id === "pesos" ? "pd-pesos" : "pd-" + x.color;
    const flecha = (delta, t, que) => `<button class="pp ord" data-act="plataMover" data-v="${esc(id)}|${delta}" aria-label="${que} ${nombre}">${t}</button>`;
    return `<div class="plata-row${i ? "" : " f"}"><i class="pd ${clase}" aria-hidden="true"></i>` +
      (x ? `<button class="plata-nombre rowb" data-act="plataEditar" data-v="${esc(id)}">${dato}</button>` : id === "pesos" ? `<button class="plata-nombre rowb" data-act="corregirPlata">${dato}</button>` : `<span class="plata-nombre">${dato}</span>`) +
      `<div class="plata-ctrl">${i ? flecha(-1, "↑", "Subir") : ""}${i < p.orden.length - 1 ? flecha(1, "↓", "Bajar") : ""}${interruptor("plataVer", !p.ocultas.includes(id), "Mostrar " + nombre + " en Inicio", id)}</div></div>`;
  }

  function platas() {
    const p = limpiar(st.cfg.platas), d = dolar();
    const sumar = `<div class="chips" role="group" aria-label="Sumar una plata">` + TIPOS_PLATA.map(([t, n]) => `<button class="pp" data-act="plataNueva" data-v="${t}">+ ${n}</button>`).join("") + "</div>";
    const otraMoneda = p.items.some((x) => x.tipo === "div");
    const usaDolar = otraMoneda || p.items.some((x) => x.mercado === "us" || (x.moneda === "USD" && !CON_APP.includes(x.tipo) && !x.cosas));
    const conPrecio = otraMoneda || p.items.some((x) => CON_APP.includes(x.tipo) || x.cosas);
    const hora = Math.max(0, ...Object.values(precios()).map((y) => y.t || 0));
    return back("Inicio") + hdr("Tu plata", "Mis platas", "", "platas") +
      (p.items.length ? crd(lbl("En Inicio, en este orden") + p.orden.map((id, i) => fila(p, id, i)).join("")) +
        `<div class="hint">Tocá una para corregir cuánto tenés. Con las flechitas elegís el orden y con el interruptor, cuáles se ven. En Inicio, tocando el número pasás de una a otra.</div>` :
        crd(`<div class="empty vacio-m">${Art.platasTodo().replace("<svg", '<svg style="width:150px;margin:0 auto"')}<b>¿Tenés plata en otro lado?</b><span>USDT, dólares, cripto, acciones… Poné cuánto tenés y la app te dice cuánto vale en pesos cada día.</span></div>`)) +
      (conPrecio ? `<div class="chips precios-fila"><button class="pp" data-act="actualizarPrecios">${st.preciosCargando ? "Buscando precios…" : "Actualizar precios"}</button>${hora ? `<span class="sub">Los últimos son del ${new Date(hora).toLocaleString("es-AR", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", " a las")}</span>` : ""}</div>` +
        (st.preciosError ? `<div class="msg" role="alert">${esc(st.preciosError)}</div>` : "") : "") +
      lbl("Sumar") + sumar +
      (usaDolar ? `<div class="hint">${d ? "Lo que está en dólares" + (otraMoneda ? " o en otra moneda" : "") + " se pasa a pesos con el " + esc(dolarDicho(st.cfg.dolar.tipo)) + " (" + V.dolarUsado() + "). Lo cambiás en Ajustes › Dólar." : "Para sumarlas falta el valor del dólar: cargalo en Ajustes › Dólar."}</div>` : "");
  }

  // Dónde está: con eso la app sabe a qué precio pasarlo a pesos.
  const selectorApp = (f) => lbl("¿En qué app la tenés?") + `<select class="sel" data-act="platDonde" aria-label="¿En qué app la tenés?"><option value="">Otra, o no sé</option>` +
    APPS.map(([id, n]) => `<option value="${id}"${id === f.donde ? " selected" : ""}>${esc(n)}</option>`).join("") + `</select>` +
    `<div class="hint">${f.donde ? `Usa lo que te da ${esc(nombreApp(f.donde))} si lo pasás a pesos hoy.` : "Usa el precio del medio entre todas las apps."} Se linkea el precio, no tu cuenta: nunca te pedimos la clave.</div>`;
  const campo = (k, v, ph, etiqueta, max = 16) => `<div class="quick"><div class="pp"><input class="field" data-act="platCampo" data-k="${k}" value="${esc(v)}" placeholder="${esc(ph)}" inputmode="${k === "nombre" ? "text" : "decimal"}" aria-label="${esc(etiqueta)}" maxlength="${max}" autocomplete="off"></div></div>`;

  // Varias monedas o acciones, cada una con su código y cuántas tiene.
  function cosasEd(f) {
    const acc = f.tipo === "acc";
    return (acc ? lbl("¿De qué mercado?") + chips("platMercado", MERCADOS, f.mercado, "Mercado") : selectorApp(f)) +
      lbl(acc ? "¿Qué acciones tenés?" : "¿Qué monedas tenés?") +
      f.cosas.map((c, i) => `<div class="quick cosa-ed"><div class="pp"><input class="field" data-act="platCosa" data-k="t" data-i="${i}" value="${esc(c.t)}" placeholder="${acc ? "AAPL o Apple" : "BTC o Bitcoin"}" aria-label="${acc ? "Acción" : "Moneda"} ${i + 1}" maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false"></div>` +
        `<div class="pp"><input class="field" data-act="platCosa" data-k="n" data-i="${i}" value="${esc(c.n)}" placeholder="cuántas" inputmode="decimal" aria-label="Cuántas tenés" maxlength="20" autocomplete="off"></div>` +
        (f.cosas.length > 1 ? `<button class="pp ord" data-act="platQuitarCosa" data-v="${i}" aria-label="Quitar ${esc(c.t) || "esta"}">×</button>` : "") + `</div>`).join("") +
      (f.cosas.length < MAX_COSAS ? `<div class="chips"><button class="pp" data-act="platSumarCosa">+ ${acc ? "Otra acción" : "Otra moneda"}</button></div>` : "") +
      `<div class="hint">Poné el código como sale en tu app y cuántas tenés; puede ser una parte, como 0,015.${acc ? " El precio es el del mercado y puede tener un rato de atraso. Sirve igual si las tenés en Nexo, en un banco o en otro lado." : ""}</div>`;
  }

  // Lo que entra y sale de una plata ya cargada: la app hace la cuenta. Pasar a pesos baja de acá y sube lo que te queda.
  function moverEd(f) {
    const x = limpiar(st.cfg.platas).items.find((y) => y.id === f.id);
    if (!x || x.cosas) return "";
    const usd = enOtraMoneda(x), c = leerMonto(f.mueve, usd), v = c ? enPesos({ ...x, monto: c }, dolar(), precios()) : null; // usd: no está en pesos
    return crd(lbl("Sumar o pasar a pesos") + `<div class="sub">Tenés ${monto(x)}. Poné cuánto y la app hace la cuenta.</div>` +
      campo("mueve", f.mueve, usd ? "por ejemplo 100" : "por ejemplo 50.000", "Cuánto sumás o pasás a pesos") +
      (c && usd ? `<div class="sub">Si lo pasás a pesos, ¿cuántos te dieron?</div>` + campo("pesos", f.pesos, v ? "≈ " + montoEnCampo(V.entero(v)) : "los pesos que te dieron", "Cuántos pesos te dieron") +
        (v ? `<div class="hint">Si lo dejás vacío, uso ≈ ${plata(V.entero(v))}.</div>` : "") : "") +
      (f.errorMueve ? `<div class="msg" role="alert">${esc(f.errorMueve)}</div>` : "") +
      `<div class="btnrow"><button class="btn pp alt" data-act="plataSumar">Sumar</button><button class="btn pp" data-act="plataAPesos">Pasar a pesos</button></div>`);
  }

  // Lo que se anota aclarando la moneda entra o sale de la plata de esa moneda (logic/respaldo.js). Acá se le cuenta a la persona, con un
  // ejemplo, solo en la plata a la que de verdad iría: [cómo se dice, ejemplo], o null.
  function seAnotaAca(f) {
    const que = f.tipo === "div" ? f.moneda : PUEDE_RESPALDAR.includes(f.tipo) ? f.tipo : "";
    if (!que) return null;
    // Con la plata como quedaría al guardar: una nueva todavía no está en la lista, y a una que ya está se le puede haber cambiado la moneda.
    const p = limpiar(st.cfg.platas), id = f.id || "(nueva)", asi = { id, tipo: f.tipo, nombre: "", moneda: f.tipo === "div" ? f.moneda : "USD", monto: 0, color: 0 };
    const con = { ...p, items: f.id ? p.items.map((x) => (x.id === id ? { ...x, moneda: asi.moneda } : x)) : [...p.items, asi] };
    if (plataDe(con, que)?.id !== id) return null;
    const EJEMPLOS = { usd: ["dólares", "cena 15 dólares"], usdt: ["USDT", "cena 15 usdt"], usdc: ["USDC", "cena 15 usdc"], EUR: ["euros", "cena 20 euros"], BRL: ["reales", "cena 100 reales"], CLP: ["pesos chilenos", "cena 20000 pesos chilenos"], UYU: ["pesos uruguayos", "cena 800 pesos uruguayos"] };
    return EJEMPLOS[que] || null;
  }

  function plataEd() {
    const f = st.plataEd;
    if (!f) return back("Mis platas");
    const elige = f.tipo === "inv" || f.tipo === "otra", cosas = CON_COSAS.includes(f.tipo), esRespaldo = !!f.id && limpiar(st.cfg.platas).respaldo === f.id, div = f.tipo === "div";
    const aca = cosas ? null : seAnotaAca(f), solo = CON_APP.includes(f.tipo) || cosas || div; // solo: su valor en pesos se actualiza solo
    return back("Mis platas") + hdr("Mis platas", f.id ? "Cambiar plata" : "Sumar plata") + (f.id ? moverEd(f) : "") +
      lbl("Nombre") + campo("nombre", f.nombre, f.tipo === "acc" ? "por ejemplo: Mis acciones" : div ? "por ejemplo: Euros" : "por ejemplo: acciones", "Nombre", 24) +
      (cosas ? cosasEd(f) : (CON_APP.includes(f.tipo) ? selectorApp(f) : "") +
        (elige ? lbl("¿En qué moneda?") + chips("plataMoneda", [["ARS", "Pesos"], ["USD", "Dólares"]], f.moneda, "Moneda") : "") +
        (div ? lbl("¿Qué moneda?") + chips("plataMoneda", MONEDAS_DIV, f.moneda, "Moneda") : "") +
        lbl(f.id ? "Corregir cuánto tenés" : f.tipo === "usdt" || f.tipo === "usdc" ? "¿Cuántos " + f.tipo.toUpperCase() + " tenés?" : div ? "¿Cuántos " + pluralDivisa(f.moneda) + " tenés?" : f.moneda === "USD" ? "¿Cuánto tenés, en dólares?" : "¿Cuánto tenés, en pesos?") +
        campo("monto", f.monto, "por ejemplo 1.200", "Cuánto tenés")) +
      `<div class="hint">${esRespaldo ? "Su valor en pesos se actualiza solo. Cuánto tenés lo lleva la app con lo que anotás; si no coincide con lo que tenés de verdad, corregilo acá, sin contar lo que guardaste en metas." :
        aca ? (solo ? "Su valor en pesos se actualiza solo. " : "") + `Lo que anotes en ${aca[0]} («${aca[1]}») entra o sale de acá, sin tocar tus pesos. Si no coincide con lo que tenés de verdad, corregilo acá.` :
        (solo ? "Su valor en pesos se actualiza solo. Cuánto tenés lo cambiás vos." : "Esto lo actualizás vos cuando cambie.") + " No toca tus pesos ni lo que anotás."}</div>` +
      (f.id && PUEDE_RESPALDAR.includes(f.tipo) ? crd(`<div class="srow f"><span class="rt"><b>Gastar de acá</b><small>Lo que anotás sin aclarar la moneda sale de tus pesos y, cuando no alcanzan, lo que falta sale solo de acá, al precio del día. Lo que anotás en dólares entra o sale de acá directo.</small></span>${interruptor("plataRespaldo", esRespaldo, "Gastar de acá cuando no alcanzan los pesos")}</div>`) : "") +
      (f.error ? `<div class="msg" role="alert">${esc(f.error)}</div>` : "") +
      `<button class="btn pp w" data-act="plataEdGuardar">${f.buscando ? "Buscando el precio…" : "Guardar"}</button>` +
      (f.id ? `<button class="btn pp w alt del" data-act="plataBorrar">${st.confirmar === "plata" ? "Tocá de nuevo para borrar" : "Borrar"}</button>` : "");
  }

  return { platas, plataEd };
}
