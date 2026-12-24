// Recorridos completos en un Chrome de verdad: lo que hace una persona en la app, de punta a punta.
// Uso: npm run recorridos   Hace falta tener Chrome instalado. No usa internet: lo de afuera queda bloqueado.
// Además de cada recorrido, comprueba siempre que no haya errores y que la pantalla sea exactamente la que se quería dibujar.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { codificar } from "../src/logic/grupos.js";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
// Para tardar menos se pueden correr por partes, todas a la vez, cada una con su Chrome: PARTE=1/4, PARTE=2/4… Entre todas son todos.
const [PARTE, PARTES] = (process.env.PARTE || "1/1").split("/").map(Number);
const PUERTO = 8130 + PARTE, BASE = `http://localhost:${PUERTO}/`;
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const IPHONE = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Mobile/15E148 Safari/604.1`;
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const j = JSON.stringify;

const RUTA = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
let servidor, chrome, perfil, ws, n = 0;
const pendientes = new Map(), oyentes = new Map();

function enviar(method, params = {}, sessionId) {
  const id = ++n;
  ws.send(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }));
  // Con límite: una vez Chrome dejó de contestar y la corrida quedó colgada 45 minutos sin decir nada (2026-12-24).
  return new Promise((ok, mal) => {
    const reloj = setTimeout(() => { pendientes.delete(id); mal(new Error("Chrome no contestó en 60 s: " + method + " " + JSON.stringify(params).slice(0, 200))); }, 60000);
    pendientes.set(id, { ok: (r) => { clearTimeout(reloj); ok(r); }, mal: (e) => { clearTimeout(reloj); mal(e); }, method });
  });
}

before(async () => {
  if (!RUTA) return;
  servidor = createServer(async (q, r) => {
    try {
      const p = decodeURIComponent(new URL(q.url, BASE).pathname);
      // Un servidor de grupos de mentira, con las mismas reglas que el de verdad: guarda la caja cifrada de cada grupo con su versión.
      const caja = /^\/falso\/g\/([0-9a-f]{32})$/.exec(p);
      if (caja) {
        const cuerpo = await new Promise((ok) => { let t = ""; q.on("data", (d) => (t += d)); q.on("end", () => ok(t)); });
        const json = (estado, c) => { r.writeHead(estado, { "Content-Type": "application/json", "Cache-Control": "no-store" }); r.end(JSON.stringify(c)); };
        const c = cajas.get(caja[1]), token = String(q.headers.authorization || "").slice(7);
        if (c && c.token !== token) return json(403, {});
        if (q.method === "GET") return c ? json(200, { v: c.v, datos: c.datos }) : json(404, {});
        const b = JSON.parse(cuerpo), actual = c ? c.v : 0;
        if (b.v !== actual) return json(409, { v: actual, datos: c?.datos ?? null });
        cajas.set(caja[1], { token, v: actual + 1, datos: b.datos });
        return json(200, { v: actual + 1 });
      }
      const archivo = normalize(join(RAIZ, p.endsWith("/") ? p + "index.html" : p));
      r.writeHead(200, { "Content-Type": TIPOS[extname(archivo)] || "application/octet-stream", "Cache-Control": "no-store" });
      r.end(await readFile(archivo));
    } catch { r.writeHead(404); r.end(); }
  }).listen(PUERTO);
  perfil = await mkdtemp(join(tmpdir(), "miguita-recorridos-"));
  chrome = spawn(RUTA, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", "--user-data-dir=" + perfil, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, mal) => {
    let t = "";
    chrome.stderr.on("data", (d) => { t += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(t); if (m) ok(m[1]); });
    setTimeout(() => mal(new Error("Chrome no arrancó")), 20000);
  });
  ws = new WebSocket(url);
  await new Promise((ok) => ws.addEventListener("open", ok, { once: true }));
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = pendientes.get(m.id);
      if (!p) return; // contestó después del límite
      pendientes.delete(m.id);
      if (m.error) p.mal(new Error(p.method + ": " + m.error.message)); else p.ok(m.result);
    } else oyentes.get(m.sessionId + m.method)?.(m.params);
  });
});

after(async () => {
  if (!RUTA) return;
  try { await enviar("Browser.close"); } catch { /* ya cerrado */ }
  servidor.close();
  await esperar(500);
  chrome.kill();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
});

// Un celu nuevo, sin nada guardado.
// precios: con una internet de mentira que contesta a cuánto están las cripto y las acciones (sin eso, todo lo de afuera está bloqueado).
// Con eso, lo que la app le pide al servidor de grupos va al de mentira (ver arriba), y así dos celus se ven entre sí.
const cajas = new Map();
const GRUPOS = `(() => { const real = window.fetch; window.fetch = (u, o) => (String(u).startsWith("https://miguita-grupos.valentinoklement.workers.dev/g/") ? real("/falso" + new URL(u).pathname, o) : real(u, o)); })();`;
// Lo que un iPhone no tiene. Safari no deja recorrer un flujo con «for await»; y los iPhone con iOS 15 tampoco traen compresor.
const COMO_IPHONE = `delete ReadableStream.prototype[Symbol.asyncIterator]; delete ReadableStream.prototype.values;`;
const COMO_IPHONE_VIEJO = COMO_IPHONE + `window.CompressionStream = undefined; window.DecompressionStream = undefined;`;
const PRECIOS = `(() => { const real = window.fetch, hora = Math.floor(Date.now() / 1000), x = (c, v) => ({ totalAsk: v, totalBid: c, ask: v, bid: c, time: hora });
  const R = { "criptoya.com/api/usdt/ars/100": { belo: x(1700, 1750), binancep2p: x(1720, 1740), nexo: x(1710, 1745) }, "criptoya.com/api/btc/ars/0.01": { belo: x(80000000, 82000000) }, "data912.com/live/usa_stocks": [{ symbol: "AAPL", c: 200 }],
    "dolarapi.com/v1/cotizaciones": [{ moneda: "USD", venta: 1655 }, { moneda: "EUR", venta: 1744.24 }, { moneda: "BRL", venta: 287.27 }, { moneda: "CLP", venta: 1.5989 }, { moneda: "UYU", venta: 39.19 }] };
  window.fetch = async (u, o) => { const k = Object.keys(R).find((y) => String(u).includes(y)); return k ? new Response(JSON.stringify(R[k])) : /criptoya|data912|binance|dolarapi|bluelytics/.test(String(u)) ? new Response("{}", { status: 404 }) : real(u, o); }; })();`;
// Las páginas del dólar, de mentira. window.__dolar: { ms: cuánto tardan, venta: a cuánto está (0: no contestan), solo: "blue" si no traen otro tipo }.
const DOLAR = (d) => `(() => { const real = window.fetch; window.__dolar = ${JSON.stringify(d)}; window.__dolarPedidos = 0;
  window.fetch = async (u, o) => { if (!/dolarapi\\.com\\/v1\\/dolares|bluelytics/.test(String(u))) return real(u, o);
    window.__dolarPedidos++; const { ms, venta, solo } = window.__dolar; await new Promise((r) => setTimeout(r, ms));
    if (!venta || /bluelytics/.test(String(u))) throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify((solo ? [solo] : ["blue", "oficial", "bolsa", "tarjeta", "cripto"]).map((casa) => ({ casa, compra: venta - 20, venta })))); }; })();`;
// La zona horaria en la que ahora mismo son las h (7 a 10) de la mañana: así «antes de las 10» se prueba a cualquier hora del día.
const zonaDeLas = (h) => { let mas = 7 - new Date().getUTCHours(); if (mas < -12) mas += 24; mas += h - 7; return "Etc/GMT" + (mas > 0 ? "-" + mas : mas < 0 ? "+" + -mas : ""); };
// ventanaDe: otro celu de estos; abre una ventana más en ese mismo aparato, con los mismos datos guardados.
// grupos: con el servidor de grupos de mentira. sin: lo que a ese celu le falta (COMO_IPHONE, COMO_IPHONE_VIEJO).
async function celu({ ancho = 375, alto = 812, ua = ANDROID, letra = "", precios = false, ventanaDe = null, grupos = false, sin = "", dolar = null, hora = 0 } = {}) {
  const browserContextId = ventanaDe?.contexto ?? (await enviar("Target.createBrowserContext")).browserContextId;
  const { targetId } = await enviar("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await enviar("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => enviar(m, p, sessionId);
  const errores = [], pedidos = [];
  oyentes.set(sessionId + "Runtime.exceptionThrown", (p) => errores.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));
  oyentes.set(sessionId + "Network.requestWillBeSent", (p) => pedidos.push(p.request.url));
  await s("Page.enable"); await s("Runtime.enable"); await s("Network.enable"); await s("DOM.enable");
  await s("Network.setBlockedURLs", { urls: ["*dolarapi.com*", "*bluelytics*", "*workers.dev*", "*pages.dev*", "*criptoya*", "*data912*", "*binance*"] });
  await s("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto, deviceScaleFactor: 2, mobile: true });
  await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await s("Emulation.setUserAgentOverride", { userAgent: ua });
  if (hora) await s("Emulation.setTimezoneOverride", { timezoneId: zonaDeLas(hora) });
  await s("Page.addScriptToEvaluateOnNewDocument", { source: sin + (precios ? PRECIOS : "") + (dolar ? DOLAR(dolar) : "") + (grupos ? GRUPOS : "") + `window.__miguitaVerificar = true;${letra ? `try { localStorage.setItem("miguita-letra", ${j(letra)}); } catch {}` : ""}` });
  const ev = async (x) => {
    const r = await s("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const c = {
    ev, s, errores, pedidos, ancho, contexto: browserContextId,
    // El margen es amplio a propósito: apenas se cumple, sigue; solo tarda si de verdad falla. Con 5 s, la compu cargada frenaba publicaciones sanas.
    async hasta(cond, que = cond) {
      for (const fin = Date.now() + 20000; Date.now() < fin;) { if (await ev(cond).catch(() => false)) return; await esperar(50); }
      assert.fail("Nunca pasó: " + que + "\nEn pantalla: " + await c.texto().catch(() => "?"));
    },
    async ir(hash = "") {
      await s("Page.navigate", { url: BASE + hash });
      await c.hasta("window.__miguitaLista === true", "que la app arranque");
      await esperar(80);
    },
    texto: () => ev(`document.querySelector("#app").innerText`),
    async ve(re) { await c.hasta(`${re}.test(document.querySelector("#app").innerText)`, "ver " + re); },
    async noVe(re) { assert.doesNotMatch(await c.texto(), re); },
    async clic(sel) { await ev(`(() => { const e = document.querySelector(${j(sel)}); if (!e) throw new Error("No está: " + ${j(sel)}); e.click(); })()`); await esperar(70); },
    async boton(texto) { await ev(`(() => { const e = [...document.querySelectorAll("#app button, #app a")].find((b) => b.innerText.includes(${j(texto)})); if (!e) throw new Error("No hay botón: " + ${j(texto)}); e.click(); })()`); await esperar(70); },
    async escribir(sel, v) { await ev(`(() => { const e = document.querySelector(${j(sel)}); if (!e) throw new Error("No está: " + ${j(sel)}); e.value = ${j(v)}; e.dispatchEvent(new Event("input", { bubbles: true })); })()`); await esperar(30); },
    async anotar(t) { await ev(`(() => { const e = document.querySelector("#rapido"); e.value = ${j(t)}; e.closest("form").requestSubmit(); })()`); await esperar(150); },
    async teclas(t) { for (const k of t) { await ev(`[...document.querySelectorAll("[data-act=tecla]")].find((b) => b.dataset.v === ${j(k)}).click()`); await esperar(25); } },
    // Primera vez en Android, sin la guía.
    async empezar() { await c.ir(); await c.clic("[data-act=seguirSinInstalar]"); for (let i = 0; i < 3; i++) await c.clic("[data-act=guiaSig]"); await esperar(80); },
    // La persona pasa a esta ventana: si en otra se guardó algo, se tiene que abrir de nuevo sola.
    async pasarA() { await s("Page.bringToFront"); await esperar(400); await c.hasta(`window.__miguitaLista === true || !!document.querySelector(".bloqueo")`, "que la ventana esté lista"); await esperar(80); },
    async pin(n) { for (const k of [...n, "OK"]) await c.clic(`[data-act=pinTecla][data-v="${k}"], [data-act=pinNuevo][data-v="${k}"]`); },
    guardado: (tienda) => ev(`new Promise((ok, mal) => { const r = indexedDB.open("miguita"); r.onerror = mal; r.onsuccess = () => { const q = r.result.transaction(${j(tienda)}).objectStore(${j(tienda)}).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; q.onerror = mal; }; })`),
    async numero() { return ev(`document.querySelector(".tecard .big").innerText`); },
    async frase() { return ev(`[...document.querySelectorAll(".tecard .sub")].pop().innerText`); },
    async sinProblemas() {
      assert.deepEqual(errores, [], "errores en la app");
      assert.deepEqual(await ev(`window.__miguitaDiferencias || []`), [], "la pantalla no quedó como se quería dibujar");
      assert.equal(await ev(`!!document.getElementById("fallo-chico") || !!document.getElementById("fallo")`), false, "apareció el cartel de error");
    },
    async cerrar() { await c.sinProblemas(); await enviar("Target.disposeBrowserContext", { browserContextId }); },
  };
  return c;
}

let cual = 0;
const paso = (nombre, fn) => { if (cual++ % PARTES === PARTE - 1) test(nombre, { skip: RUTA ? false : "No encontré Chrome" }, fn); };
// Un fijo creado hoy con un día que ya pasó empieza el mes que viene: para probarlo se hace de cuenta que arrancó antes.
const fijosDesdeAntes = (c) => c.ev(`new Promise((ok, mal) => { const r = indexedDB.open("miguita"); r.onerror = mal; r.onsuccess = () => { const t = r.result.transaction("fijos", "readwrite"), o = t.objectStore("fijos"); o.getAll().onsuccess = (e) => { for (const f of e.target.result) o.put({ ...f, desde: "2020-01" }); }; t.oncomplete = ok; t.onerror = mal; }; })`);

paso("instalar en Android: se usa primero y después aparece un botón", async () => {
  const c = await celu();
  await c.ir();
  await c.ve(/Empezar/);
  await c.clic("[data-act=seguirSinInstalar]");
  await c.anotar("kiosco 2500");
  await c.clic("[data-act=guiaSig]");
  await c.clic("[data-act=guiaSig]");
  await c.ev(`(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); window.__prompts = 0; e.prompt = () => { if (++window.__prompts > 1) throw new Error("usado dos veces"); return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: "dismissed" }); dispatchEvent(e); })()`);
  await c.ve(/Instalá MiGuita en tu celu/);
  await c.clic("[data-act=instalarYa]");
  await esperar(120);
  assert.equal(await c.ev("window.__prompts"), 1);
  await c.noVe(/Instalá MiGuita en tu celu/);
  await c.cerrar();
});

paso("instalar en iPhone: los pasos de cada versión", async () => {
  const c = await celu({ ua: IPHONE("26.0") });
  await c.ir();
  // Lo primero es qué es la app, como en Android. Los pasos para instalarla vienen después.
  await c.ve(/¿En qué se te va la plata\?/);
  await c.ve(/Anotá tus gastos en segundos y enterate/);
  await c.noVe(/PASOS/i);
  await entra(c, "la bienvenida en un iPhone");
  await c.boton("Empezar");
  await c.ve(/SON 4 PASOS/i);
  await c.ve(/tres puntitos/);
  await c.ve(/miguita-app\.pages\.dev/);
  await c.noVe(/github/);
  await entra(c, "los pasos en un iPhone");
  await c.boton("Ya la agregué");
  await c.ve(/Ya la tenés/);
  await c.cerrar();
  const v = await celu({ ua: IPHONE("17.5") });
  await v.ir();
  await v.boton("Empezar");
  await v.ve(/SON 3 PASOS/i);
  await v.ve(/abajo al medio/);
  await v.cerrar();
});

paso("anotar: un gasto y lo que estás escribiendo no se pierde", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("nafta 20000");
  assert.equal(await c.numero(), "$20.000");
  await c.ve(/Nafta/);
  assert.equal(await c.ev(`document.querySelector("#rapido").value`), "");
  // Empieza a escribir el siguiente y se va el cartelito de «Anotado».
  await c.ev(`(() => { const e = document.querySelector("#rapido"); e.focus(); e.value = "verduleria 8"; })()`);
  await c.hasta(`!document.querySelector(".snack")`, "que se vaya el cartelito");
  assert.equal(await c.ev(`document.querySelector("#rapido").value`), "verduleria 8");
  assert.equal(await c.ev(`document.activeElement === document.querySelector("#rapido")`), true);
  await c.cerrar();
});

paso("la plata: primero el gasto y después la plata, con las dos respuestas", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("nafta 20000");
  await c.clic("[data-act=abrir][data-v=plata]");
  await c.escribir("[data-act=plataMonto]", "100000");
  await c.clic("[data-act=plataGuardar]");
  await c.ve(/Antes anotaste Nafta por \$20\.000/);
  await c.clic("[data-act=plataFaltaba]");
  await c.ve(/Te queda/);
  assert.equal(await c.numero(), "$80.000");
  assert.equal(await c.frase(), "Gastaste $20.000 de $100.000");
  await c.clic(".tecard");
  await c.ve(/Empezaste con\s+\$100\.000/);
  await c.ve(/Te queda\s+\$80\.000/);
  await c.clic("[data-act=volver]");
  // Le entra plata: suma.
  await c.boton("Me entró plata");
  await c.clic("[data-act=cargarIngreso]");
  await c.teclas("50000");
  await c.clic("[data-act=guardar]");
  await c.hasta(`document.querySelector(".tecard .big")?.innerText === "$130.000"`, "que sume lo que entró");
  await c.cerrar();

  const d = await celu();
  await d.empezar();
  await d.anotar("nafta 20000");
  await d.clic("[data-act=abrir][data-v=plata]");
  await d.escribir("[data-act=plataMonto]", "100000");
  await d.clic("[data-act=plataGuardar]");
  await d.clic("[data-act=plataYaEstaba]");
  await d.ve(/Te queda/);
  assert.equal(await d.numero(), "$100.000");
  assert.equal(await d.frase(), "Gastaste $20.000 de $120.000");
  await d.clic(".tecard");
  await d.ve(/Empezaste con\s+\$120\.000/);
  await d.cerrar();
});

paso("sin cargar la plata, gasto e ingreso se complementan", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("nafta 20000");
  await c.anotar("cobré 100000");
  assert.equal(await c.numero(), "$80.000");
  assert.equal(await c.frase(), "Gastaste $20.000 de $100.000");
  await c.cerrar();
});

paso("corregir: cambiar un gasto, borrarlo y deshacer", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cafe 1500");
  await c.clic("[data-act=editar]");
  await c.teclas("3000");
  await c.clic("[data-act=guardar]");
  await c.hasta(`document.querySelector(".tecard .big")?.innerText === "$3.000"`, "que cambie el monto");
  await c.clic("[data-act=editar]");
  await c.clic("[data-act=borrarMov]");
  await c.clic("[data-act=borrarMov]");
  await c.hasta(`document.querySelector(".tecard .big")?.innerText === "$0"`, "que se borre");
  await c.clic("[data-act=deshacer]");
  await c.hasta(`document.querySelector(".tecard .big")?.innerText === "$3.000"`, "que vuelva con deshacer");
  await c.cerrar();
});

// Avisa cuando la app ya tiene el contenido del archivo elegido. Antes se esperaban 150 ms, y con la compu cargada no alcanzaba.
const avisaAlLeer = (c) => c.ev(`(() => { window.__leido = false; const leer = Blob.prototype.text; Blob.prototype.text = function () { const p = leer.call(this); p.then(() => setTimeout(() => { window.__leido = true; })); return p; }; })()`);
paso("copia: se hace en un celu y se restaura en otro", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("alquiler 300000");
  await c.ev(`(() => { const o = URL.createObjectURL; URL.createObjectURL = (b) => { window.__copia = b; return o.call(URL, b); }; })()`);
  await c.clic(".nav [data-v=mas]");
  await c.clic("[data-act=abrir][data-v=copias]");
  await c.clic("[data-act=hacerCopia]");
  await c.escribir("[data-act=copiaC1]", "clave-de-prueba");
  await c.escribir("[data-act=copiaC2]", "clave-de-prueba");
  await c.clic("[data-act=crearCopia]");
  await c.ve(/Copia lista/);
  const contenido = await c.ev(`window.__copia.text()`);
  await c.cerrar();

  const archivo = join(perfil, "copia.miguita");
  await writeFile(archivo, contenido);
  const d = await celu();
  await d.empezar();
  await d.clic(".nav [data-v=mas]");
  await d.clic("[data-act=abrir][data-v=copias]");
  await d.clic("[data-act=restaurarCopia]");
  const { root } = await d.s("DOM.getDocument");
  const { nodeId } = await d.s("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-act=copiaArchivo]" });
  await avisaAlLeer(d);
  await d.s("DOM.setFileInputFiles", { nodeId, files: [archivo] });
  await d.hasta("window.__leido === true", "que la app termine de leer el archivo");
  await d.escribir("[data-act=copiaC1]", "clave-de-prueba");
  await d.clic("[data-act=abrirCopia]");
  await d.ve(/Reemplazar todo/);
  await d.clic("[data-act=aplicarCopia]");
  await d.clic("[data-act=aplicarCopia]");
  await d.hasta(`window.__miguitaLista === true && /Alquiler/.test(document.querySelector("#app").innerText)`, "que vuelvan los datos");

  // Con otros dispositivos conectados: la conexión de ahora sigue, y va marcada para que lo de la copia valga en todos (ver vinculo.js).
  await d.ev(`new Promise((ok, mal) => { const r = indexedDB.open("miguita"); r.onerror = mal; r.onsuccess = () => { const t = r.result.transaction("config", "readwrite"); t.objectStore("config").put({ k: "vinculo", v: { codigo: "ABCD-EFGH-JKMN-PQRS", v: 7, base: { "movs|x": "1" } } }); t.oncomplete = () => { r.result.close(); ok(); }; }; })`);
  await d.ir();
  await d.clic(".nav [data-v=mas]");
  await d.clic("[data-act=abrir][data-v=copias]");
  await d.clic("[data-act=restaurarCopia]");
  const doc = await d.s("DOM.getDocument"), campo = await d.s("DOM.querySelector", { nodeId: doc.root.nodeId, selector: "[data-act=copiaArchivo]" });
  await avisaAlLeer(d);
  await d.s("DOM.setFileInputFiles", { nodeId: campo.nodeId, files: [archivo] });
  await d.hasta("window.__leido === true", "que la app termine de leer el archivo");
  await d.escribir("[data-act=copiaC1]", "clave-de-prueba");
  await d.clic("[data-act=abrirCopia]");
  await d.ve(/Lo de la copia vuelve en todos tus dispositivos conectados/);
  await d.ev(`window.__antes = true`);
  await d.clic("[data-act=aplicarCopia]");
  await d.clic("[data-act=aplicarCopia]");
  await d.hasta(`!window.__antes && window.__miguitaLista === true`, "que se abra de nuevo");
  const { codigo, v, base, copia } = (await d.guardado("config")).find((x) => x.k === "vinculo").v;
  assert.deepEqual({ codigo, v, base, copia }, { codigo: "ABCD-EFGH-JKMN-PQRS", v: 0, base: {}, copia: true });
  await d.cerrar();
});

/* ---------- dos ventanas en el mismo aparato (la app instalada y una pestaña) ---------- */
paso("dos ventanas: lo que se carga en una no pisa lo que se cargó en la otra", async () => {
  const a = await celu();
  await a.empezar();
  await a.clic("[data-act=abrir][data-v=plata]"); await a.escribir("[data-act=plataMonto]", "100000"); await a.clic("[data-act=plataGuardar]");
  await a.clic(".nav [data-v=inicio]"); await a.anotar("pan 1000");
  const b = await celu({ ventanaDe: a });
  await b.ir();
  const sumar = async (c, nombre) => {
    await c.clic(".nav [data-v=inicio]"); await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataNueva][data-v=inv]");
    await c.escribir("[data-act=platCampo][data-k=nombre]", nombre); await c.escribir("[data-act=platCampo][data-k=monto]", "50000");
    await c.clic("[data-act=plataEdGuardar]");
  };
  const platas = async () => (await a.guardado("config")).find((x) => x.k === "platas").v.items.map((x) => x.nombre).sort();
  await b.anotar("leche 2000"); await sumar(b, "Plazo fijo");
  await a.pasarA();
  await a.ve(/Leche/);
  await sumar(a, "Fondo común");
  assert.deepEqual(await platas(), ["Fondo común", "Plazo fijo"]);
  // Ir y venir sin tocar nada no la vuelve a abrir.
  await b.pasarA(); await b.ev(`window.__sigue = true`); await a.pasarA(); await b.pasarA();
  assert.equal(await b.ev(`window.__sigue`), true, "la ventana se abrió de nuevo sin motivo");
  await a.sinProblemas(); await b.cerrar();
});

paso("dos ventanas con PIN: ponerlo, sacarlo y anotar en las dos no borra nada", async () => {
  const a = await celu(), dice = async (c, ...res) => { await c.clic(".nav [data-v=inicio]"); for (const r of res) await c.ve(r); };
  const seguridad = async (c) => { await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=seguridad]"); };
  await a.empezar(); await a.anotar("pan 1000");
  const b = await celu({ ventanaDe: a });
  await b.ir(); await a.pasarA();
  // Se pone el PIN en la primera: la segunda lo pide y nada queda guardado sin cifrar.
  await seguridad(a); await a.clic("[data-act=ponerPin]"); await a.pin("1234"); await a.pin("1234"); await a.ve(/quedaron cifrados/);
  await b.pasarA(); await b.ve(/Poné tu PIN/); await b.pin("1234"); await b.hasta(`window.__miguitaLista === true`, "que abra");
  await b.anotar("leche 2000"); await dice(b, /Pan/, /Leche/); await esperar(500);
  assert.deepEqual(await b.guardado("movs"), []);
  // De vuelta en la primera, que tenía los datos de antes: se abre de nuevo y suma, no pisa.
  const volverConPin = async (c) => { await c.pasarA(); await c.ve(/Poné tu PIN/); await c.pin("1234"); await c.hasta(`window.__miguitaLista === true`, "que abra"); await esperar(80); };
  await volverConPin(a);
  await a.anotar("nafta 3000"); await dice(a, /Pan/, /Leche/, /Nafta/); await esperar(500);
  // La segunda queda pidiendo el PIN mientras en la primera se lo saca: escribirlo ahí borraba todo.
  await b.pasarA(); await b.ve(/Poné tu PIN/);
  await volverConPin(a); await seguridad(a); await a.clic("[data-act=quitarPin]"); await a.clic("[data-act=quitarPin]"); await a.ve(/Se quitó el PIN/);
  await b.pin("1234");
  await b.hasta(`window.__miguitaLista === true`, "que abra sin PIN"); await dice(b, /Pan/, /Leche/, /Nafta/);
  assert.equal((await b.guardado("movs")).length, 3);
  await a.sinProblemas(); await b.cerrar();
});

paso("invitado a un grupo: entiende dónde cayó y se suma", async () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const grupo = { id: "gprueba", nombre: "Asado", moneda: "ARS", ts: 1, miembros: [{ id: "a", nombre: "Juana", ts: 1 }, { id: "b", nombre: "Pedro", ts: 1 }], gastos: [{ id: "x", t: "Carne", m: 100, p: "a", a: ["a", "b"], sp: "eq", w: {}, f: hoy, ts: 1 }], pagos: [] };
  const codigo = await codificar(grupo);
  const c = await celu();
  await c.ir("#g=" + encodeURIComponent(codigo));
  await c.ve(/Te invitaron a dividir los gastos de «Asado»/);
  await c.boton("No estoy en la lista");
  await c.escribir("[data-act=nombreNuevo]", "Invitada");
  await c.clic("[data-act=listoQuien]");
  await c.ve(/Asado/);
  await c.ve(/Tenela a mano/);
  await c.cerrar();
});

// Arma un grupo conectado con Ana (quien lo arma) y Beto. Devuelve el código corto.
const armarGrupo = async (c) => {
  await c.clic(".nav [data-v=grupos]"); await c.clic("[data-act=nuevoGrupo]");
  await c.escribir("[data-act=gcampo][data-k=nombre]", "Asado");
  await c.escribir("[data-act=gPersona][data-i='0'][data-k=nombre]", "Ana");
  await c.clic("[data-act=sumarFila]"); await c.escribir("[data-act=gPersona][data-i='1'][data-k=nombre]", "Beto");
  await c.clic("[data-act=guardarG]");
  await c.hasta(`!!document.querySelector(".code.corto")`, "que el grupo quede conectado y muestre su código");
  return c.ev(`document.querySelector(".code.corto").innerText`);
};
const unirse = async (c, codigo, quien) => {
  await c.clic(".nav [data-v=grupos]"); await c.clic("[data-act=unirme]");
  await c.escribir("[data-act=pegado]", codigo); await c.clic("[data-act=unirCodigo]");
  await c.ve(/¿Quién sos en este grupo\?/);
  await c.clic(`[data-act=elegirYo][data-v="${await c.ev(`[...document.querySelectorAll("[data-act=elegirYo]")].find((x) => x.innerText.includes(${j(quien)})).dataset.v`)}"]`);
  await c.clic("[data-act=listoQuien]");
  await c.ve(/Conectado: todos ven lo mismo/);
};
// La app vuelve a juntarse con el servidor cuando vuelve internet: es lo que pasa solo al volver a la app.
const sincronizar = async (c) => { await c.ev(`dispatchEvent(new Event("online"))`); await esperar(700); };

for (const [cual, sinA, sinB] of [["en un celu común", "", ""], ["en un iPhone", COMO_IPHONE, COMO_IPHONE], ["entre un iPhone viejo, sin compresor, y un celu común", COMO_IPHONE_VIEJO, ""]])
  paso("grupo conectado " + cual + ": armarlo, invitar, unirse con el código y ver lo que anota el otro", async () => {
    const a = await celu({ grupos: true, sin: sinA }), b = await celu({ grupos: true, sin: sinB });
    await a.empezar(); await b.empezar();
    const codigo = await armarGrupo(a);
    assert.match(codigo, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    // La pantalla de invitar: el código, el QR y la invitación para mandar.
    await a.ve(/O que lo escaneen/i);
    await a.hasta(`!!document.querySelector("#app .card svg")`, "que aparezca el QR");
    await a.noVe(/No pude conectar/);
    await entra(a, "Invitar al grupo");
    await unirse(b, codigo, "Beto");
    await b.ve(/Ana/);
    // Ana anota una juntada y una compra; Beto la ve y ve cuánto le toca.
    await a.clic("[data-act=volver]"); await a.clic("[data-act=nuevaJuntada]");
    await a.escribir("[data-act=gcampo][data-k=nombre]", "Jueves"); await a.clic("[data-act=guardarG]");
    await a.clic("[data-act=sumarGastoG]");
    await a.escribir("[data-act=gcampo][data-k=t]", "Carne"); await a.escribir("[data-act=gcampo][data-k=m]", "40000"); await a.clic("[data-act=guardarG]");
    await a.ve(/Carne/);
    await esperar(1000); // la app sube el cambio un ratito después
    await sincronizar(a); await sincronizar(b);
    await b.ve(/Jueves/);
    await b.clic("[data-act=abrirJuntada]");
    await b.ve(/Carne/);
    await b.ve(/Le pasás a Ana\s+\$20\.000/);
    // Beto marca que ya le pagó; Ana lo ve.
    await b.boton("Ya le pagué");
    await esperar(1000);
    await sincronizar(b); await sincronizar(a);
    await a.hasta(`new Promise((ok) => { const r = indexedDB.open("miguita"); r.onsuccess = () => { const q = r.result.transaction("grupos").objectStore("grupos").getAll(); q.onsuccess = () => { r.result.close(); ok(q.result[0].pagos.length === 1 && q.result[0].pagos[0].m === 20000); }; }; })`, "que a Ana le llegue el pago de Beto");
    // Unirse con el link de la invitación (#u=código) anda igual que con el código escrito.
    const c = await celu({ grupos: true, sin: sinB || sinA });
    await c.ir("#u=" + codigo);
    await c.ve(/¿Quién sos en este grupo\?/);
    await c.boton("No estoy en la lista");
    await c.escribir("[data-act=nombreNuevo]", "Carla"); await c.clic("[data-act=listoQuien]");
    await c.ve(/Conectado: todos ven lo mismo/);
    await esperar(1000); await sincronizar(c); await sincronizar(a);
    await a.clic(".nav [data-v=grupos]"); await a.clic("[data-act=abrirGrupo]");
    await a.ve(/Carla/);
    await c.cerrar(); await b.cerrar(); await a.cerrar();
  });

paso("usar en otro dispositivo, entre una Mac y un iPhone (Safari): se conectan y pasan los datos", async () => {
  const mac = await celu({ grupos: true, sin: COMO_IPHONE }), iphone = await celu({ grupos: true, sin: COMO_IPHONE });
  await mac.empezar(); await iphone.empezar();
  await mac.anotar("super 12000"); await mac.anotar("cobré 500000");
  await mac.clic(".nav [data-v=mas]"); await mac.clic("[data-act=abrir][data-v=dispositivos]"); await mac.clic("[data-act=crearVinculo]");
  await mac.hasta(`!!document.querySelector(".code.corto")`, "que aparezca el código");
  const codigo = await mac.ev(`document.querySelector(".code.corto").innerText`);
  await iphone.clic(".nav [data-v=mas]"); await iphone.clic("[data-act=abrir][data-v=dispositivos]");
  await iphone.escribir("[data-act=codigoVinculo]", codigo); await iphone.clic("[data-act=unirVinculo]");
  await iphone.ve(/Conectado con tus otros/);
  await iphone.clic(".nav [data-v=inicio]");
  await iphone.ve(/Super/);
  assert.equal((await iphone.guardado("movs")).length, 2);
  await iphone.cerrar(); await mac.cerrar();
});

paso("mudanza: en la dirección vieja, con datos, ofrece llevárselos", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("nafta 20000");
  await c.s("Page.addScriptToEvaluateOnNewDocument", { source: `window.__miguitaHost = "valentinoklement.github.io";` });
  await c.ir();
  await c.ve(/MiGuita se mudó/);
  await c.boton("Llevar mis datos");
  await c.ve(/No pude conectarme/); // el servidor está bloqueado en las pruebas
  await c.boton("Más tarde");
  await c.ve(/Nafta/);
  await c.cerrar();
});

paso("mudanza: ya mudada, si no ve sus datos tiene el código a mano", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("nafta 20000");
  await c.ev(`new Promise((ok, mal) => { const r = indexedDB.open("miguita"); r.onerror = mal; r.onsuccess = () => { const t = r.result.transaction("config", "readwrite"); t.objectStore("config").put({ k: "mudada", v: { fecha: "2026-01-01", codigo: "K7QM-3XPA-9TRB-2HDW", seguir: false } }); t.oncomplete = ok; t.onerror = mal; }; })`);
  await c.s("Page.addScriptToEvaluateOnNewDocument", { source: `window.__miguitaHost = "valentinoklement.github.io";` });
  await c.ir();
  await c.ve(/casa nueva/);
  await c.ve(/¿No ves tus datos\?/);
  await c.ve(/K7QM-3XPA-9TRB-2HDW/);
  // Pasado el día de la mudanza, el botón ya no vuelve a traer los datos solo.
  assert.equal(await c.ev(`[...document.querySelectorAll("#app a")].find((a) => a.innerText.includes("Abrir MiGuita")).getAttribute("href")`), "https://miguita-app.pages.dev/");
  await c.cerrar();
});

paso("mudanza: quien tenía PIN se entera de que acá todavía no lo tiene", async () => {
  const c = await celu();
  await c.ir("#m=K7QM-3XPA-9TRB-2HDW&p=1");
  await c.ve(/No pude conectarme/);
  await c.clic(".nav [data-v=inicio]");
  await c.ve(/Volvé a ponerle PIN/);
  await c.cerrar();
});

paso("mudanza: en la dirección vieja, sin datos, se va solo a la nueva", async () => {
  const c = await celu();
  await c.s("Page.addScriptToEvaluateOnNewDocument", { source: `window.__miguitaHost = "valentinoklement.github.io";` });
  await c.s("Page.navigate", { url: BASE + "#u=ABCD" });
  await c.hasta(`true`, "");
  for (let i = 0; i < 400 && !c.pedidos.some((u) => u.startsWith("https://miguita-app.pages.dev/")); i++) await esperar(50);
  assert.ok(c.pedidos.some((u) => u.startsWith("https://miguita-app.pages.dev/")), "no fue a la dirección nueva");
});

paso("mudanza: el link de la dirección nueva avisa si no pudo traer los datos", async () => {
  const c = await celu();
  await c.ir("#m=K7QM-3XPA-9TRB-2HDW");
  await c.ve(/No pude conectarme/);
  await c.cerrar();
});

paso("guía: se saltea de a un paso y dice en cuál vas", async () => {
  const c = await celu();
  await c.ir();
  await c.clic("[data-act=seguirSinInstalar]");
  await c.ve(/Paso 1 de 3/);
  await c.boton("Saltear este paso");
  await c.ve(/Paso 2 de 3/);
  await c.ve(/Acá va lo que anotes/);
  await c.noVe(/¡Anotado!/);
  await c.boton("Saltear este paso");
  await c.ve(/Paso 3 de 3/);
  await c.noVe(/Saltear este paso/);
  await c.boton("¡A usarla!");
  await c.noVe(/Paso 3 de 3/);
  await c.cerrar();
});

paso("tutorial: desde el botoncito de Inicio, paso a paso, hasta el final", async () => {
  const c = await celu();
  await c.empezar();
  await c.boton("Ver tutorial");
  for (let i = 1; i <= 6; i++) {
    await c.ve(new RegExp("Paso " + i + " de 6"));
    // Dos personas pidieron «un lugar para ahorrar»: ya existe (las metas) y el tutorial dice dónde está.
    if (i === 3) await c.ve(/Mis cuentas › Metas/);
    if (i < 6) await c.boton("Siguiente");
  }
  await c.boton("¡Empezar!");
  await c.ve(/Escribí qué gastaste/);
  await c.cerrar();
});

paso("la tarjeta: con una sola plata es como siempre, y el detalle está pegado a ella", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cobré 100000");
  assert.equal(await c.ev(`!!document.querySelector(".tecard .ver-res") && !document.querySelector(".plata-puntos")`), true);
  assert.equal(await c.ev(`document.querySelector(".tecard").tagName`), "BUTTON");
  await c.clic(".tecard");
  await c.ve(/De dónde sale lo que te queda/i);
  await c.cerrar();
});

paso("mis platas: dólares en la tarjeta, puntitos, orden y vuelve a la última", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cobré 100000");
  await c.boton("¿Dólares o cripto?");
  await c.ve(/¿Tenés plata en otro lado\?/);
  await c.boton("+ Dólares");
  await c.escribir("[data-act=platCampo][data-k=monto]", "1200");
  await c.clic("[data-act=plataEdGuardar]");
  await c.ve(/Mis platas/);
  await c.clic("[data-act=volver]");
  await c.hasta(`document.querySelector(".tecard .big")?.innerText === "US$ 1.200"`, "que muestre los dólares");
  assert.equal(await c.ev(`document.querySelectorAll(".plata-puntos .pd").length`), 3, "todo junto, pesos y dólares");
  await c.ve(/Tocá para ver tus otras platas/);
  for (let i = 0; i < 3 && !/Te queda/.test(await c.ev(`document.querySelector(".tecard").innerText`)); i++) await c.clic("[data-act=plataSig]");
  await c.noVe(/Tocá para ver tus otras platas/);
  assert.equal(await c.numero(), "$100.000");
  // El detalle sigue a un toque.
  await c.clic(".ver-res");
  await c.ve(/De dónde sale lo que te queda/i);
  await c.clic("[data-act=volver]");
  // Abre en la última que quedó a la vista.
  await c.clic("[data-act=plataSig]");
  const antes = await c.numero();
  await esperar(200);
  await c.ir();
  assert.equal(await c.numero(), antes);
  // Apagar los dólares vuelve a un solo número, sin puntitos.
  await c.clic("[data-act=abrir][data-v=platas]");
  await c.clic('[data-act=plataVer][data-v="' + await c.ev(`document.querySelector("[data-act=plataEditar]").dataset.v`) + '"]');
  await c.clic("[data-act=volver]");
  await c.hasta(`!document.querySelector(".plata-puntos")`, "que se vayan los puntitos");
  await c.cerrar();
});

paso("platas en cripto y acciones: el total es el pan, el valor sale del precio de su app y pasar a pesos hace la cuenta", async () => {
  const c = await celu({ precios: true });
  await c.empezar();
  await c.anotar("cobré 100000");
  // El dólar de Belo queda a la vista en Inicio.
  await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=dolar]"); await c.clic("[data-act=dolarTipo][data-v=cripto]");
  await c.ev(`(() => { const e = document.querySelector("[data-act=dolarApp]"); e.value = "belo"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await c.ve(/Si vendés, te da\s+\$1\.700/);
  await c.clic(".nav [data-v=inicio]");
  await c.ve(/Dólar en Belo\s+\$1\.700\s+si comprás, \$1\.750/);
  // USDT en Belo (la app ya viene elegida): vale lo que Belo da.
  await c.clic("[data-act=abrir][data-v=platas]"); await c.boton("+ USDT");
  assert.equal(await c.ev(`document.querySelector("[data-act=platDonde]").value`), "belo");
  await c.escribir("[data-act=platCampo][data-k=monto]", "100");
  await c.clic("[data-act=plataEdGuardar]");
  await c.ve(/USDT 100 · ≈ \$170\.000 · en Belo/);
  // Acciones: una que no existe avisa; corregida, se guarda.
  await c.boton("+ Acciones");
  await c.escribir("[data-act=platCosa][data-k=t]", "AAPLE"); await c.escribir("[data-act=platCosa][data-k=n]", "2");
  await c.clic("[data-act=plataEdGuardar]");
  await c.ve(/No encontré el precio de AAPLE/);
  await c.escribir("[data-act=platCosa][data-k=t]", "apple");
  await c.clic("[data-act=plataEdGuardar]");
  await c.ve(/2 AAPL\s+\$700\.000/);
  await c.clic("[data-act=volver]");
  // «Te queda» es todo junto, con el pan. Los pesos, una parte más.
  assert.equal(await vistaPlata(c, "Te queda"), "$970.000");
  const esPan = () => c.ev(`/Pan franc/.test(document.querySelector(".tecard svg").getAttribute("aria-label") || "")`);
  assert.equal(await esPan(), true, "todo junto es el pan");
  assert.equal(await vistaPlata(c, "Pesos"), "$100.000");
  assert.equal(await esPan(), false, "los pesos ya no son el pan");
  // Pasar a pesos: baja de los USDT y suben los pesos, sin contar como ingreso. Lo que te queda casi no cambia: solo la diferencia entre
  // lo que valían (40 a $1.700 son $68.000) y lo que le dieron.
  await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataEditar]");
  await c.escribir("[data-act=platCampo][data-k=mueve]", "40");
  await c.ve(/Si lo dejás vacío, uso ≈ \$68\.000/);
  await c.escribir("[data-act=platCampo][data-k=pesos]", "67.500");
  await c.clic("[data-act=plataAPesos]");
  await c.ve(/Pasaste USDT 40 a pesos: \$67\.500\. Te queda \$969\.500/);
  await c.ve(/USDT 60 ·/);
  await c.clic("[data-act=deshacer]");
  await c.ve(/USDT 100 ·/);
  await c.clic("[data-act=volver]");
  assert.equal(await vistaPlata(c, "Pesos"), "$100.000", "deshacer devuelve las dos cosas");
  // Sumar: la app hace la cuenta.
  await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataEditar]");
  await c.escribir("[data-act=platCampo][data-k=mueve]", "25"); await c.clic("[data-act=plataSumar]");
  await c.ve(/Ahora tenés USDT 125/);
  // Escribirlo en Inicio lleva ahí con todo puesto: no es un gasto ni un ingreso.
  await c.clic(".nav [data-v=inicio]");
  await c.anotar("cambié 25 usdt a 1650");
  await c.ve(/Sumar o pasar a pesos/i);
  assert.deepEqual(await c.ev(`[...document.querySelectorAll("[data-act=platCampo][data-k=mueve], [data-act=platCampo][data-k=pesos]")].map((e) => e.value)`), ["25", "41.250"], "a 1650 cada uno");
  await c.clic("[data-act=plataAPesos]");
  await c.ve(/Pasaste USDT 25 a pesos: \$41\.250\. Te queda \$1\.011\.250/);
  // Con un gasto en la misma frase, ese queda escrito en Inicio.
  await c.anotar("cambié 10 usdt a pesos y gasté 2000 en kiosco");
  await c.ve(/Sumar o pasar a pesos/i);
  await c.clic("[data-act=volver]");
  assert.equal(await c.ev(`document.querySelector("#rapido").value`), "gasté 2000 en kiosco");
  // Un gasto en USDT se anota en dólares, no en pesos.
  await c.anotar("10 usdt spotify");
  await c.ve(/Spotify[\s\S]*US\$ 10[\s\S]*−\$17\.000/);
  // Y como se dijo «usdt», sale de los USDT que tiene cargados y no de sus pesos.
  await esperaAviso(c, /Salieron USDT 10/);
  await c.cerrar();
});

// Va pasando por las platas de la tarjeta de Inicio hasta la que se pide («Te queda», «Pesos», «USDT») y devuelve su número.
const vistaPlata = async (c, titulo) => {
  for (let i = 0; i < 6; i++) {
    if (await c.ev(`document.querySelector(".tecard .sub")?.innerText === ${j(titulo)}`)) return c.numero();
    await c.clic("[data-act=plataSig]"); await esperar(60);
  }
  assert.fail("No encontré «" + titulo + "» en la tarjeta: " + await c.ev(`document.querySelector(".tecard").innerText`));
};
// El dólar de Belo: $1.750, y $1.700 si vendés (ver PRECIOS). Con eso se anota lo que está en dólares.
const dolarDeBelo = async (c) => {
  await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=dolar]"); await c.clic("[data-act=dolarTipo][data-v=cripto]");
  await c.ev(`(() => { const e = document.querySelector("[data-act=dolarApp]"); e.value = "belo"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await c.ve(/Si vendés, te da\s+\$1\.700/);
  await c.clic(".nav [data-v=inicio]");
};
const sumarUsdt = async (c, cuantos) => {
  await c.clic("[data-act=abrir][data-v=platas]"); await c.boton("+ USDT");
  await c.escribir("[data-act=platCampo][data-k=monto]", String(cuantos));
  await c.clic("[data-act=plataEdGuardar]");
  await c.ve(new RegExp("USDT " + cuantos + " · ≈ "));
  await c.clic("[data-act=volver]");
};

paso("plata en USDT: se gasta primero de los pesos y lo que falta sale solo de los USDT, al precio del día", async () => {
  const c = await celu({ precios: true });
  await c.empezar();
  await cargarPlata(c, 100000);
  await dolarDeBelo(c);
  await sumarUsdt(c, 250);
  // Se pregunta una vez. Hasta que conteste, todo sigue como antes.
  await c.ve(/¿Lo que gastás sale de tus USDT\?/);
  await entra(c, "la pregunta de los USDT");
  await c.clic("[data-act=respaldoSi]");
  await esperaAviso(c, /cuando no te alcancen los pesos, lo que falta sale de tus USDT/);
  await c.noVe(/¿Lo que gastás sale de/);
  // Un solo «Te queda», con el pan: los pesos y los USDT juntos. Los pesos son una parte más, con su nombre.
  assert.equal(await vistaPlata(c, "Te queda"), "$525.000");
  assert.equal(await c.ev(`/Pan franc/.test(document.querySelector(".tecard svg").getAttribute("aria-label") || "")`), true, "el pan es de «Te queda»");
  assert.equal(await vistaPlata(c, "Pesos"), "$100.000");
  await c.ve(/Cuando no alcanzan, sale de tus USDT/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250");
  // Mientras hay pesos, se gastan los pesos.
  await c.anotar("super 60000");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250");
  assert.equal(await vistaPlata(c, "Pesos"), "$40.000");
  assert.equal(await vistaPlata(c, "Te queda"), "$465.000");
  // Cuando no alcanzan, lo que falta sale de los USDT: 17.000 a $1.700 son 10.
  await c.anotar("nafta 57000");
  await esperaAviso(c, /Anotado: Nafta \$57\.000\. Salieron USDT 10/);
  assert.equal(await vistaPlata(c, "Te queda"), "$408.000", "baja justo lo gastado");
  await c.ve(/Gastaste \$117\.000 de \$525\.000\s+≈\sUS\$\s233/);
  assert.equal(await vistaPlata(c, "Pesos"), "$0");
  await c.ve(/Lo que gastás sale de tus USDT/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 240");
  await entra(c, "los USDT en Inicio");
  // La pregunta del día en que se cargó la plata habla de lo que dijo la persona, no de lo que se pasó después.
  await c.ve(/cuando me dijiste que tenías \$100\.000/);
  // Deshacer deja todo como estaba: el gasto, los pesos y los USDT.
  await c.clic("[data-act=deshacer]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250");
  assert.equal(await vistaPlata(c, "Pesos"), "$40.000");
  // Agrandar un gasto saca solo la diferencia; borrarlo devuelve todo lo que había salido por él; y deshacer el borrado lo vuelve a sacar.
  await c.anotar("nafta 57000");
  await c.clic("[data-act=editar]"); await c.teclas("74000"); await c.clic("[data-act=guardar]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 230");
  assert.equal(await vistaPlata(c, "Te queda"), "$391.000");
  await c.clic("[data-act=editar]"); await c.clic("[data-act=borrarMov]"); await c.clic("[data-act=borrarMov]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250");
  assert.equal(await vistaPlata(c, "Pesos"), "$40.000");
  await c.clic("[data-act=deshacer]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 230");
  assert.equal(await vistaPlata(c, "Pesos"), "$0");
  // Lo que se cobra en dólares entra a los USDT, no a los pesos.
  await c.anotar("cobré 100 usd");
  await esperaAviso(c, /Entraron USDT 100/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 330");
  assert.equal(await vistaPlata(c, "Pesos"), "$0");
  assert.equal(await vistaPlata(c, "Te queda"), "$561.000");
  // Lo que entra en pesos queda en pesos, y es lo primero que se gasta después.
  await c.anotar("me regalaron 20000");
  assert.equal(await vistaPlata(c, "Pesos"), "$20.000");
  await c.anotar("kiosco 5000");
  assert.equal(await vistaPlata(c, "Pesos"), "$15.000");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 330");
  // «Ya lo había pagado»: un gasto que pasa a ser de antes devuelve lo que había salido por él.
  await c.anotar("farmacia 32000");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 320");
  await c.clic("[data-act=saldoYa]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 330");
  assert.equal(await vistaPlata(c, "Pesos"), "$15.000");
  // Todo queda guardado, y el detalle de Resumen da el mismo número que Inicio.
  await esperar(250);
  await c.ir();
  assert.equal(await vistaPlata(c, "Te queda"), "$576.000");
  await c.clic(".ver-res");
  await c.ve(/De dónde sale lo que te queda/i);
  await c.ve(/Te queda\s+\$576\.000\s+Pesos\s+\$15\.000\s+USDT 330\s+\$561\.000/);
  await entra(c, "Resumen con las partes");
  await c.clic("[data-act=volver]");
  await c.clic("[data-act=abrir][data-v=platas]");
  await c.ve(/de acá sale lo que gastás cuando no alcanzan los pesos/);
  await entra(c, "Mis platas");
  const movs = await c.guardado("movs"), nafta = movs.find((m) => m.detalle === "Nafta"), cobro = movs.find((m) => m.tipo === "ingreso" && m.usd);
  assert.equal(nafta.cub.p, 3400000, "el gasto lleva anotado cuánto se pasó por él");
  assert.ok(Math.abs(nafta.cub.n - 2000) < 1e-6, "y cuántos USDT fueron");
  assert.equal(cobro.previo, true); assert.equal(cobro.aPlata.n, 10000);
  await c.cerrar();
});

paso("corregir los pesos: desde Mis platas y desde la tarjeta de Inicio se llega directo al campo, y los USDT no se tocan", async () => {
  for (const [ancho, alto, letra] of [[375, 812, ""], [320, 640, "enorme"]]) {
    const c = await celu({ ancho, alto, letra, precios: true });
    await c.empezar();
    await cargarPlata(c, 800000);
    await dolarDeBelo(c);
    await entra(c, "el dólar de Belo en Inicio");
    await sumarUsdt(c, 200);
    await c.clic("[data-act=respaldoSi]");
    // El campo está arriba de todo, a la vista, con el cursor puesto.
    const campoListo = async (donde) => {
      assert.equal(await c.ev(`document.activeElement?.dataset.act`), "plataMonto", donde + ": el cursor en el campo");
      assert.ok(await c.ev(`(() => { const q = document.querySelector("[data-act=plataMonto]").getBoundingClientRect(), b = document.querySelector("[data-act=cargarIngreso]").getBoundingClientRect(), n = document.querySelector(".nav").getBoundingClientRect(); return q.top >= 0 && q.bottom <= n.top && q.top < b.top; })()`), donde + ": el campo se ve y va primero");
      await entra(c, donde);
    };
    // Desde Mis platas: se toca «Pesos», se corrige y se vuelve ahí, con el número nuevo.
    await c.clic("[data-act=abrir][data-v=platas]");
    await c.ve(/Pesos\s+\$800\.000 · baja y sube con lo que anotás/);
    await entra(c, "Mis platas");
    await c.clic(".plata-nombre[data-act=corregirPlata]");
    await campoListo("corregir desde Mis platas");
    await c.ve(/‹ Mis platas/);
    await c.escribir("[data-act=plataMonto]", "abc"); await c.clic("[data-act=plataGuardar]");
    await c.ve(/Escribilo con números/);
    await c.escribir("[data-act=plataMonto]", "700.000,50"); await c.clic("[data-act=plataGuardar]");
    await esperaAviso(c, /Listo: tenés \$700\.000,50 en pesos\. Te queda \$1\.040\.00[01]$/);
    await c.ve(/En Inicio, en este orden/i);
    await c.ve(/Pesos\s+\$700\.000,50 · baja y sube/);
    await c.ve(/USDT 200 ·/);
    await entra(c, "el cartelito en Mis platas");
    // Desde la tarjeta de Inicio, y vuelve a Inicio. Sin escribir nada, volver no cambia nada.
    await c.clic("[data-act=volver]");
    assert.equal(await vistaPlata(c, "Pesos"), "$700.000,50");
    assert.equal(await c.ev(`document.querySelector(".ver-res").innerText.split("\\n")[0]`), "Corregir mis pesos");
    await entra(c, "los pesos en Inicio");
    await c.clic(".ver-res");
    await campoListo("corregir desde Inicio");
    assert.equal(await c.ev(`document.querySelector("[data-act=plataMonto]").value`), "", "sin lo que se escribió antes");
    await c.clic("[data-act=volver]");
    assert.equal(await vistaPlata(c, "Pesos"), "$700.000,50");
    await c.clic(".ver-res");
    await c.escribir("[data-act=plataMonto]", "0"); await c.clic("[data-act=plataGuardar]");
    assert.equal(await vistaPlata(c, "Pesos"), "$0", "también se puede poner cero");
    assert.equal(await vistaPlata(c, "USDT"), "USDT 200");
    // «Me entró plata» sigue como siempre: primero lo que entró, y corregir abajo.
    await c.clic("[data-act=abrir][data-v=plata]");
    assert.equal(await c.ev(`!!document.querySelector("[data-act=plataMonto]")`), false);
    await c.ve(/¿No coincide con lo que tenés\? Corregilo/);
    await c.clic("[data-act=corregirPlata]");
    assert.ok(await c.ev(`document.querySelector("[data-act=plataMonto]").getBoundingClientRect().top > document.querySelector("[data-act=cargarIngreso]").getBoundingClientRect().top`), "el renglón de abajo abre el campo ahí mismo, sin mover nada");
    await c.clic("[data-act=volver]");
    // Queda guardado, y lo que se gasta después sale de donde corresponde.
    await c.clic("[data-act=abrir][data-v=platas]"); await c.clic(".plata-nombre[data-act=corregirPlata]");
    await c.escribir("[data-act=plataMonto]", "50000"); await c.clic("[data-act=plataGuardar]");
    await esperar(250);
    await c.ir();
    assert.equal(await vistaPlata(c, "Pesos"), "$50.000");
    await c.anotar("super 20000");
    assert.equal(await vistaPlata(c, "Pesos"), "$30.000");
    assert.equal(await vistaPlata(c, "USDT"), "USDT 200");
    // Con plata guardada en una meta: el número que se escribe la incluye, el de «Pesos» no, y cada uno lo dice. Los USDT, quietos.
    await c.clic(".nav [data-v=plan]"); await c.clic("[data-act=planTab][data-v=metas]"); await c.boton("+ Nueva meta");
    await c.escribir("[data-act=campo][data-k=nombre]", "Viaje"); await c.clic("[data-act=guardarPlan]");
    await c.boton("+ Sumar plata"); await c.escribir("[data-act=campo][data-k=monto]", "10000"); await c.clic("[data-act=guardarPlan]");
    await c.clic(".nav [data-v=inicio]");
    assert.equal(await vistaPlata(c, "Pesos"), "$20.000");
    await c.clic("[data-act=abrir][data-v=platas]");
    await c.ve(/Pesos\s+\$20\.000, sin lo de tus metas · baja y sube/);
    await c.clic(".plata-nombre[data-act=corregirPlata]");
    await c.ve(/contando lo que guardaste para tus metas/);
    await entra(c, "corregir con metas");
    await c.escribir("[data-act=plataMonto]", "90000"); await c.clic("[data-act=plataGuardar]");
    await esperaAviso(c, /Listo: tenés \$90\.000 en pesos, contando lo de tus metas\. Te queda \$420\.000$/);
    await c.ve(/Pesos\s+\$80\.000, sin lo de tus metas/);
    await entra(c, "Mis platas con metas");
    await c.clic("[data-act=volver]");
    assert.equal(await vistaPlata(c, "Pesos"), "$80.000");
    assert.equal(await vistaPlata(c, "USDT"), "USDT 200");
    await c.cerrar();
  }
});

paso("plata en USDT: quien dice que no sigue como antes, y lo prende cuando quiere desde esa plata", async () => {
  const c = await celu({ ancho: 320, alto: 640, letra: "enorme", precios: true });
  await c.empezar();
  await cargarPlata(c, 10000);
  await dolarDeBelo(c);
  await sumarUsdt(c, 100);
  await c.ve(/¿Lo que gastás sale de tus USDT\?/);
  await entra(c, "la pregunta, con letra muy grande");
  await c.clic("[data-act=respaldoNo]");
  await c.noVe(/¿Lo que gastás sale de/);
  await c.anotar("super 27000");
  assert.equal(await vistaPlata(c, "Pesos"), "−$17.000", "sin elegir la plata, los pesos quedan abajo");
  await c.ve(/Gastaste más pesos de los que tenías/);
  await entra(c, "los pesos abajo");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 100");
  assert.equal(await vistaPlata(c, "Te queda"), "$153.000");
  await entra(c, "Te queda");
  await esperar(250);
  await c.ir();
  await c.noVe(/¿Lo que gastás sale de/);
  // Desde la plata: al prenderlo, lo que faltaba sale de ahí en el momento.
  await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataEditar]");
  await c.ve(/Gastar de acá/);
  await entra(c, "la plata, con el interruptor");
  await c.clic("[data-act=plataRespaldo]");
  await c.hasta(`document.querySelector("[data-act=plataRespaldo]").getAttribute("aria-checked") === "true" || document.querySelector("[data-act=plataRespaldo]").getAttribute("aria-pressed") === "true"`, "que quede prendido");
  await c.clic(".nav [data-v=inicio]");
  assert.equal(await vistaPlata(c, "Pesos"), "$0");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 90");
  assert.equal(await vistaPlata(c, "Te queda"), "$153.000", "el total no cambia por pasar de un lado al otro");
  // Apagarlo no deshace lo que ya se pasó.
  await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataEditar]"); await c.clic("[data-act=plataRespaldo]");
  await c.clic(".nav [data-v=inicio]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 90");
  await c.noVe(/¿Lo que gastás sale de/);
  await c.cerrar();
});

paso("plata en USDT: lo guardado en metas en dólares no se cuenta, y guardar o sacar mueve los USDT", async () => {
  const c = await celu({ precios: true });
  await c.empezar();
  await cargarPlata(c, 50000);
  await dolarDeBelo(c);
  await sumarUsdt(c, 450);
  // Ya tenía US$ 200 guardados en una meta.
  await c.clic(".nav [data-v=plan]"); await c.clic("[data-act=planTab][data-v=metas]"); await c.boton("+ Nueva meta");
  await c.escribir("[data-act=campo][data-k=nombre]", "Ahorros"); await c.clic("[data-act=formSel][data-k=moneda][data-v=USD]"); await c.escribir("[data-act=campo][data-k=ahorrado]", "200");
  await c.clic("[data-act=guardarPlan]"); await c.ve(/US\$ 200 guardados/);
  await c.clic(".nav [data-v=inicio]");
  await c.clic("[data-act=respaldoSi]");
  // Se pregunta una vez si eso está dentro de los USDT que cargó.
  await c.ve(/¿Lo que guardaste en metas en dólares está dentro de tus USDT\?/);
  await c.ve(/Son US\$ 200, y cargaste que tenés USDT 450/);
  await entra(c, "la pregunta de las metas");
  await c.clic("[data-act=metasUsdAdentro]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250", "lo guardado no se puede usar");
  await c.clic("[data-act=deshacer]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 450");
  await c.clic("[data-act=metasUsdAdentro]");
  await c.noVe(/¿Lo que guardaste en metas en dólares/);
  assert.equal(await vistaPlata(c, "Te queda"), "$475.000", "50 mil en pesos y 250 USDT: lo guardado no entra");
  // Guardar más saca de los USDT; sacar lo devuelve, salvo que ya se haya gastado.
  await c.clic(".nav [data-v=plan]"); await c.clic("[data-act=planTab][data-v=metas]");
  await c.boton("+ Sumar plata"); await c.escribir("[data-act=campo][data-k=monto]", "50"); await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Sumaste US\$ 50 a Ahorros\. Ahora tenés US\$ 250\. Te queda \$390\.000/);
  await c.clic("[data-act=deshacer]"); await c.ve(/US\$ 200 guardados/);
  await c.boton("+ Sumar plata"); await c.escribir("[data-act=campo][data-k=monto]", "50"); await c.clic("[data-act=guardarPlan]");
  await c.boton("Sacar"); await c.escribir("[data-act=campo][data-k=monto]", "30"); await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Sacaste US\$ 30 de Ahorros\. Te queda \$441\.000/);
  await c.boton("Sacar"); await c.escribir("[data-act=campo][data-k=monto]", "20"); await c.clic("[data-act=formSwitch][data-v=gasto]"); await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Lo que te queda no cambia/);
  await c.clic(".nav [data-v=inicio]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 230");
  // Corregir a mano lo guardado pregunta solo por la diferencia.
  await c.clic(".nav [data-v=plan]"); await c.clic("[data-act=planTab][data-v=metas]");
  await c.clic("[data-act=editarPlan]"); await c.boton("¿El número está mal?"); await c.escribir("[data-act=campo][data-k=ahorrado]", "300"); await c.clic("[data-act=guardarPlan]");
  await c.clic(".nav [data-v=inicio]");
  await c.ve(/Son US\$ 100, y cargaste que tenés USDT 230/);
  await c.clic("[data-act=metasUsdAparte]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 230");
  // Apagar y volver a prender no pregunta de nuevo.
  await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataEditar]"); await c.clic("[data-act=plataRespaldo]"); await c.clic("[data-act=plataRespaldo]");
  await c.clic(".nav [data-v=inicio]");
  await c.noVe(/¿Lo que guardaste en metas en dólares/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 230");
  // En Resumen se dice que eso va aparte.
  await vistaPlata(c, "Te queda"); await c.clic(".ver-res");
  await c.ve(/Lo que guardaste en metas en dólares \(US\$ 300\) va aparte/);
  await c.cerrar();
});

const pesosDe = (t) => Number(String(t).replace(/[^\d]/g, ""));
const sumarPlata = async (c, boton, cuanto) => {
  await c.clic("[data-act=abrir][data-v=platas]"); await c.boton(boton);
  await c.escribir("[data-act=platCampo][data-k=monto]", String(cuanto));
  await c.clic("[data-act=plataEdGuardar]");
};

paso("aclarar la moneda: lo anotado en USDT sale de los USDT aunque haya pesos, y sin aclarar sale de los pesos", async () => {
  const c = await celu({ precios: true });
  await c.empezar();
  await cargarPlata(c, 100000);
  await dolarDeBelo(c);
  await sumarUsdt(c, 250);
  await c.clic("[data-act=respaldoSi]");
  assert.equal(await vistaPlata(c, "Te queda"), "$525.000");
  // Con pesos de sobra, lo que se dice en USDT sale de los USDT: 15 justos. Los pesos no se tocan.
  await c.anotar("cena 15 usdt");
  await esperaAviso(c, /Anotado: Cena \$25\.500\. Salieron USDT 15/); // a $1.700, lo que valen sus USDT en Belo: lo mismo que baja «Te queda»
  await c.noVe(/cuando me dijiste que tenías/); // no tocó los pesos: no hay nada que preguntar sobre ellos
  assert.equal(await vistaPlata(c, "USDT"), "USDT 235");
  assert.equal(await vistaPlata(c, "Pesos"), "$100.000");
  assert.equal(await vistaPlata(c, "Te queda"), "$499.500", "bajó lo que valen 15 USDT ($1.700 cada uno)");
  await c.ve(/Gastaste \$25\.500 de \$525\.000/);
  // «Deshacer» devuelve los USDT.
  await c.clic("[data-act=deshacer]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250");
  assert.equal((await c.guardado("movs")).length, 0);
  await c.anotar("cena 15 usdt");
  // Lo dicho «en dólares», sin más, también sale de donde la persona dijo que gasta.
  await c.anotar("taxi 10 dolares");
  await esperaAviso(c, /Anotado: Taxi \$17\.000\. Salieron USDT 10/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 225");
  assert.equal(await vistaPlata(c, "Pesos"), "$100.000");
  // Sin aclarar la moneda, primero los pesos.
  await c.anotar("super 30000");
  assert.equal(await vistaPlata(c, "Pesos"), "$70.000");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 225");
  await c.clic("[data-act=saldoNo]").catch(() => {});
  // Corregir cuánto fue: sale o vuelve solo la diferencia. El último anotado en USDT es el taxi: de 10 a 40.
  await c.ev(`[...document.querySelectorAll("[data-act=editar]")].find((b) => /Taxi/.test(b.innerText)).click()`); await esperar(120);
  await c.teclas("40"); await c.clic("[data-act=guardar]");
  await c.clic(".nav [data-v=inicio]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 195");
  assert.equal(await vistaPlata(c, "Pesos"), "$70.000");
  // Borrarlo devuelve lo que había salido.
  await c.ev(`[...document.querySelectorAll("[data-act=editar]")].find((b) => /Taxi/.test(b.innerText)).click()`); await esperar(120);
  await c.clic("[data-act=borrarMov]"); await c.clic("[data-act=borrarMov]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 235");
  // Pasarlo a pesos: deja de ser de los USDT (vuelven) y pasa a restar de los pesos.
  await c.ev(`[...document.querySelectorAll("[data-act=editar]")].find((b) => /Cena/.test(b.innerText)).click()`); await esperar(120);
  await c.clic("[data-act=monedaHoja][data-v=ARS]"); await c.teclas("20000"); await c.clic("[data-act=guardar]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250");
  assert.equal(await vistaPlata(c, "Pesos"), "$50.000");
  // Si en los USDT hay menos de lo que se gastó, sale lo que hay y se avisa. Los pesos siguen igual.
  await c.anotar("alquiler 500 usdt");
  await esperaAviso(c, /Salieron USDT 250: es todo lo que tenías anotado ahí/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 0");
  assert.equal(await vistaPlata(c, "Pesos"), "$50.000");
  await entra(c, "Inicio después de gastar en USDT");
  // Con tarjeta de crédito no sale de ningún lado hasta que se paga la tarjeta.
  await c.clic("[data-act=deshacer]");
  await c.anotar("zapatillas 80 usdt con crédito");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 250");
  assert.equal(await vistaPlata(c, "Pesos"), "$50.000");
  // En la hoja, al poner el gasto en US$ se avisa antes de guardar de dónde va a salir; en pesos, no dice nada.
  await c.anotar("");
  await c.noVe(/Sale de tus USDT/);
  await c.clic("[data-act=monedaHoja][data-v=USD]");
  await c.ve(/Sale de tus USDT, no de tus pesos\./);
  await entra(c, "la hoja con el aviso de dónde sale");
  await c.clic("[data-act=medio][data-v=credito]");
  await c.noVe(/Sale de tus USDT/); // con crédito sale cuando se paga la tarjeta
  await c.clic("[data-act=medio][data-v=credito]");
  await c.teclas("2"); await c.clic("[data-act=guardar]");
  await esperaAviso(c, /Salieron USDT 2/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 248");
  assert.equal(await vistaPlata(c, "Pesos"), "$50.000");
  // Lo guardado dice de dónde salió cada cosa, y el detalle de Resumen da el mismo número que Inicio.
  await c.anotar("café 3 usdt");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 245");
  // Corregir de qué lado es: si el café era plata que entró, vuelven los 3 que habían salido y entran 3, sin pasar por los pesos.
  const abrirMov = async (re) => { await c.ev(`[...document.querySelectorAll("[data-act=editar]")].find((b) => ${re}.test(b.innerText)).click()`); await esperar(120); };
  await abrirMov("/Café/"); await c.clic("[data-act=tipo][data-v=ingreso]");
  await c.ve(/Entra a tus USDT, no a tus pesos\./);
  await c.clic("[data-act=guardar]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 251");
  assert.equal(await vistaPlata(c, "Pesos"), "$50.000");
  await abrirMov("/Café/"); await c.clic("[data-act=tipo][data-v=gasto]"); await c.clic("[data-act=guardar]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 245");
  // «Deshacer» cuando en esos segundos cambió otra cosa (acá, la persona apaga esa plata): se deshace lo anotado y lo otro queda.
  await c.anotar("chicle 1 usdt");
  await c.clic("[data-act=abrir][data-v=platas]");
  await c.ev(`[...document.querySelectorAll("[data-act=plataVer]")].at(-1).click()`); await esperar(120);
  await c.clic("[data-act=deshacer]");
  await esperar(250);
  const trasDeshacer = (await c.guardado("config")).find((x) => x.k === "platas").v;
  assert.equal(Math.round(trasDeshacer.items[0].monto), 24500, "vuelve el USDT del chicle");
  assert.equal(trasDeshacer.ocultas.includes(trasDeshacer.items[0].id), true, "y la plata sigue apagada, como la dejó");
  assert.equal((await c.guardado("movs")).some((m) => /Chicle/.test(m.detalle)), false);
  await c.ev(`[...document.querySelectorAll("[data-act=plataVer]")].at(-1).click()`); await esperar(120);
  await c.clic("[data-act=volver]");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 245");
  await esperar(250);
  const movs = await c.guardado("movs"), cafe = movs.find((m) => m.detalle === "Café"), zapas = movs.find((m) => /Zapatillas/.test(m.detalle)), cena = movs.find((m) => m.detalle === "Cena");
  assert.equal(cafe.previo, true); assert.equal(cafe.dePlata.n, 300); assert.equal(cafe.usd.en, "usdt"); assert.equal("cub" in cafe, false);
  assert.equal("dePlata" in zapas, false); assert.equal(zapas.medio, "credito");
  assert.equal("dePlata" in cena, false); assert.equal("previo" in cena, false); assert.equal("usd" in cena, false);
  await c.ir();
  const queda = await vistaPlata(c, "Te queda");
  await c.clic(".ver-res");
  await c.ve(/De dónde sale lo que te queda/i);
  await c.ve(new RegExp("Te queda\\s+" + queda.replace(/[$.]/g, "\\$&") + "\\s+Pesos\\s+\\$50\\.000\\s+USDT 245"));
  await entra(c, "Resumen después de gastar en USDT");
  // En la plata se explica la regla.
  await c.clic("[data-act=volver]"); await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataEditar]");
  await c.ve(/Lo que anotás en dólares entra o sale de acá directo/);
  await entra(c, "la plata de la que se gasta");
  await c.cerrar();
});

paso("aclarar la moneda: con euros cargados, «cena 20 euros» sale de los euros; sin euros cargados, de los pesos", async () => {
  const c = await celu({ ancho: 320, alto: 640, letra: "enorme", precios: true });
  await c.empezar();
  await cargarPlata(c, 100000);
  await dolarDeBelo(c);
  // Sin euros cargados: es un gasto en pesos, como siempre.
  await c.anotar("cena 20 euros");
  await esperaAviso(c, /Anotado: Cena \(€ 20\) \$36\.887/);
  await c.clic("[data-act=saldoNo]").catch(() => {});
  assert.equal(await c.numero(), "$63.113");
  // Cargar los euros: «Euros u otra moneda», se elige cuál y cuántos.
  await c.clic("[data-act=abrir][data-v=platas]");
  await entra(c, "Mis platas con el botón de otra moneda");
  await c.boton("+ Euros u otra moneda");
  await c.ve(/¿Cuántos euros tenés\?/i);
  assert.equal(await c.ev(`document.querySelector("[data-act=platCampo][data-k=nombre]").value`), "Euros");
  await c.ve(/Lo que anotes en euros \(«cena 20 euros»\) entra o sale de acá, sin tocar tus pesos/);
  await entra(c, "cargar una plata en otra moneda");
  // Al cambiar la moneda, el nombre la acompaña (si la persona no le puso uno suyo).
  await c.clic("[data-act=plataMoneda][data-v=BRL]");
  await c.ve(/¿Cuántos reales tenés\?/i);
  assert.equal(await c.ev(`document.querySelector("[data-act=platCampo][data-k=nombre]").value`), "Reales");
  await c.clic("[data-act=plataMoneda][data-v=EUR]");
  await c.escribir("[data-act=platCampo][data-k=monto]", "300,50");
  await c.clic("[data-act=plataEdGuardar]");
  // Su valor en pesos sale solo: cuántos dólares vale el euro, por el dólar que eligió la persona ($1.750).
  await c.ve(/€ 300,50 · ≈ \$554\.231/);
  await entra(c, "Mis platas con euros");
  await c.clic("[data-act=volver]");
  assert.equal(await vistaPlata(c, "Euros"), "€ 300,50");
  await c.ve(/≈ \$554\.231/);
  await entra(c, "los euros en Inicio");
  const antes = pesosDe(await vistaPlata(c, "Te queda"));
  // Ahora lo dicho en euros sale de los euros, y los pesos no se tocan.
  await c.anotar("taxi 20 euros");
  await esperaAviso(c, /Anotado: Taxi \(€ 20\) \$36\.887\. Salieron € 20/);
  assert.equal(await vistaPlata(c, "Euros"), "€ 280,50");
  assert.equal(await vistaPlata(c, "Pesos"), "$63.113");
  const ahora = pesosDe(await vistaPlata(c, "Te queda"));
  assert.ok(Math.abs(antes - ahora - 36887) <= 1, "«Te queda» bajó lo que valen 20 euros: " + (antes - ahora));
  // Lo que entra en euros, entra a los euros.
  await c.anotar("me regalaron 50 euros");
  await esperaAviso(c, /Entraron € 50/);
  assert.equal(await vistaPlata(c, "Euros"), "€ 330,50");
  assert.equal(await vistaPlata(c, "Pesos"), "$63.113");
  await c.clic("[data-act=deshacer]");
  assert.equal(await vistaPlata(c, "Euros"), "€ 280,50");
  // En otra moneda que no tiene cargada (reales), sigue siendo un gasto en pesos.
  await c.anotar("100 reales caipirinha");
  await esperaAviso(c, /Anotado: Caipirinha \(R\$ 100\) \$30\.376/);
  assert.equal(await vistaPlata(c, "Pesos"), "$32.737");
  assert.equal(await vistaPlata(c, "Euros"), "€ 280,50");
  // Varios juntos: cada uno sale de donde corresponde.
  await c.anotar("10 euros helado y 2000 kiosco");
  await c.clic("[data-act=variosAnotar]");
  assert.equal(await vistaPlata(c, "Euros"), "€ 270,50");
  assert.equal(await vistaPlata(c, "Pesos"), "$30.737");
  // Corregir la categoría de lo que salió de los euros no mueve nada; borrarlo los devuelve.
  await c.ev(`[...document.querySelectorAll("[data-act=editar]")].find((b) => /Helado/.test(b.innerText)).click()`); await esperar(120);
  await c.clic("[data-act=borrarMov]"); await c.clic("[data-act=borrarMov]");
  assert.equal(await vistaPlata(c, "Euros"), "€ 280,50");
  assert.equal(await vistaPlata(c, "Pesos"), "$30.737");
  // Vender euros es pasarlos a pesos, no un ingreso: se abre esa plata con todo puesto. Comprar euros tampoco los gasta.
  await c.anotar("vendí 50 euros");
  await c.ve(/Sumar o pasar a pesos/i);
  assert.equal(await c.ev(`document.querySelector("[data-act=platCampo][data-k=mueve]").value`), "50");
  await entra(c, "pasar euros a pesos");
  await c.clic(".nav [data-v=inicio]");
  await c.anotar("compré 10 euros");
  await esperaAviso(c, /Anotado: /);
  assert.equal(await vistaPlata(c, "Euros"), "€ 280,50", "comprar euros no los resta");
  await c.clic("[data-act=deshacer]");
  assert.equal(await vistaPlata(c, "Pesos"), "$30.737");
  // Queda guardado, y Resumen muestra los euros como una parte más.
  await esperar(250);
  const movs = await c.guardado("movs"), taxi = movs.find((m) => /Taxi/.test(m.detalle)), cena = movs.find((m) => /Cena/.test(m.detalle));
  assert.equal(taxi.previo, true); assert.deepEqual([taxi.dePlata.n, taxi.div.m, taxi.div.n], [2000, "EUR", 2000]);
  assert.equal("dePlata" in cena, false, "lo anotado antes de cargar los euros sigue siendo un gasto en pesos");
  await c.ir();
  assert.equal(await vistaPlata(c, "Euros"), "€ 280,50");
  await vistaPlata(c, "Te queda");
  await c.clic(".ver-res");
  await c.ve(/Euros · € 280,50/);
  await entra(c, "Resumen con euros");
  await c.cerrar();
  // Sin internet y sin haber anotado nunca en euros: con los euros cargados se anota igual, con el último precio que haya de esa plata
  // (los pesos son solo para Resumen: lo que importa es que bajen los euros).
  const d = await celu({ precios: true });
  await d.empezar();
  await cargarPlata(d, 100000);
  await dolarDeBelo(d);
  await sumarPlata(d, "+ Euros u otra moneda", 300);
  await d.ve(/€ 300 · ≈ \$/);
  await d.clic("[data-act=volver]");
  await d.ev(`Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false })`);
  await d.anotar("taxi 20 euros");
  await esperaAviso(d, /Anotado: Taxi \(€ 20\) \$[\d.]+\. Salieron € 20/);
  assert.equal(await vistaPlata(d, "Euros"), "€ 280");
  assert.equal(await vistaPlata(d, "Pesos"), "$100.000");
  assert.equal((await d.guardado("config")).some((x) => x.k === "divisas"), false, "no hizo falta traer la cotización");
  await d.cerrar();
});

paso("aclarar la moneda: quien no gasta de sus USDT igual los baja si dice «usdt», y «dólares» sale de sus dólares si los cargó", async () => {
  const c = await celu({ precios: true });
  await c.empezar();
  await cargarPlata(c, 100000);
  await dolarDeBelo(c);
  await sumarUsdt(c, 100);
  await c.clic("[data-act=respaldoNo]");
  await c.anotar("cena 15 usdt");
  await esperaAviso(c, /Salieron USDT 15/);
  assert.equal(await vistaPlata(c, "USDT"), "USDT 85");
  assert.equal(await vistaPlata(c, "Pesos"), "$100.000");
  // «10 dólares», sin dólares cargados y sin haber elegido los USDT: un gasto en pesos, como siempre.
  await c.anotar("taxi 10 dolares");
  await esperaAviso(c, /Anotado: Taxi \$17\.500/);
  await c.clic("[data-act=saldoNo]").catch(() => {});
  assert.equal(await vistaPlata(c, "USDT"), "USDT 85");
  assert.equal(await vistaPlata(c, "Pesos"), "$82.500");
  // Con dólares cargados, lo dicho en dólares sale de ahí.
  await sumarPlata(c, "+ Dólares", 200);
  await c.ve(/US\$ 200 · ≈ /);
  await c.clic("[data-act=volver]");
  await c.anotar("libro 10 dolares");
  await esperaAviso(c, /Salieron US\$ 10/);
  assert.equal(await vistaPlata(c, "Dólares"), "US$ 190");
  assert.equal(await vistaPlata(c, "Pesos"), "$82.500");
  assert.equal(await vistaPlata(c, "USDT"), "USDT 85");
  // Y lo que se cobra en dólares entra ahí.
  await c.anotar("cobré 100 dolares");
  await esperaAviso(c, /Entraron US\$ 100/);
  assert.equal(await vistaPlata(c, "Dólares"), "US$ 290");
  assert.equal(await vistaPlata(c, "Pesos"), "$82.500");
  // Comprar dólares no es gastarlos: no bajan los que tiene (sigue siendo, como siempre, un gasto en pesos).
  await c.anotar("compré 10 dolares");
  await esperaAviso(c, /Anotado: /);
  assert.equal(await vistaPlata(c, "Dólares"), "US$ 290");
  assert.equal(await vistaPlata(c, "Pesos"), "$65.000");
  // Aclarar la moneda después: «pizza 15» que en realidad eran 15 dólares. Al corregirlo salen de los dólares y los pesos vuelven.
  await c.anotar("pizza $15");
  assert.equal(await vistaPlata(c, "Pesos"), "$64.985");
  await c.ev(`[...document.querySelectorAll("[data-act=editar]")].find((b) => /Pizza/.test(b.innerText)).click()`); await esperar(120);
  await c.noVe(/Sale de tus dólares/);
  await c.clic("[data-act=monedaHoja][data-v=USD]");
  await c.ve(/Sale de tus dólares, no de tus pesos\./);
  await c.clic("[data-act=guardar]");
  assert.equal(await vistaPlata(c, "Dólares"), "US$ 275");
  assert.equal(await vistaPlata(c, "Pesos"), "$65.000");
  // Vender euros sin tener euros cargados: no es un gasto ni un ingreso, y se explica dónde va.
  await c.anotar("vendí 100 euros");
  await c.ve(/Cambiar euros a pesos no es un gasto ni un ingreso/);
  assert.equal((await c.guardado("movs")).some((m) => m.tipo === "ingreso" && !m.usd), false, "no se anotó como plata que entró");
  await c.cerrar();
});

paso("anotar: «c/u» hace la cuenta, y lo escrito en euros o en reales se pasa a pesos", async () => {
  const c = await celu({ precios: true });
  await c.empezar();
  await c.anotar("4 birras 2500 c/u");
  await esperaAviso(c, /Anotado: 4 birras \$10\.000/);
  await c.anotar("2 entradas a 15000 cada una");
  await esperaAviso(c, /Anotado: 2 entradas \$30\.000/);
  // Sin un dólar elegido, el euro va al oficial: 20 por $1.744,24.
  await c.anotar("cena 20 euros");
  await esperaAviso(c, /Anotado: Cena \(€ 20\) \$34\.885/);
  await c.ve(/Cena \(€ 20\)/);
  assert.equal((await c.guardado("config")).some((x) => x.k === "divisas" && x.v.r.EUR > 1), true, "la cotización queda guardada en el celu");
  // Con el dólar que eligió la persona (Belo, $1.750): 100 reales son 17,36 dólares de esos.
  await dolarDeBelo(c);
  await c.anotar("100 reales caipirinha");
  await esperaAviso(c, /Anotado: Caipirinha \(R\$ 100\) \$30\.376/);
  // Varios juntos: lo de otra moneda llega a la lista ya en pesos, para revisar antes de anotar.
  await c.anotar("20 euros hotel y 3000 taxi");
  await c.ve(/Hotel \(€ 20\)/);
  await c.ve(/\$36\.887/);
  await entra(c, "la lista con algo en euros");
  await c.clic("[data-act=variosAnotar]");
  await c.ve(/Taxi/);
  const movs = await c.guardado("movs");
  assert.deepEqual(movs.map((m) => m.monto).sort((a, b) => a - b), [300000, 1000000, 3000000, 3037600, 3488500, 3688700]);
  assert.equal(movs.some((m) => m.usd || m.moneda), false, "quedan como gastos en pesos");
  await c.cerrar();
  // Sin internet y sin un valor guardado: no anota nada raro, avisa y deja lo escrito.
  const d = await celu();
  await d.empezar();
  await d.anotar("cena 20 euros");
  await d.ve(/No pude traer el valor del euro\. Probá de nuevo con internet, o escribilo en pesos\./);
  assert.equal(await d.ev(`document.querySelector("#rapido").value`), "cena 20 euros");
  assert.equal((await d.guardado("movs")).length, 0);
  await entra(d, "el aviso de que falta el valor del euro");
  // En pesos se sigue pudiendo.
  await d.escribir("#rapido", ""); await d.anotar("cena 35000");
  await esperaAviso(d, /Anotado: Cena \$35\.000/);
  await d.cerrar();
});

paso("dólares: los fijos suman, y se puede escribir con centavos", async () => {
  const c = await celu({ precios: true });
  await c.empezar();
  await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=dolar]"); await c.escribir("[data-act=dolarManual]", "1500");
  await c.ev(`document.querySelector("[data-act=dolarManual]").dispatchEvent(new Event("change", { bubbles: true }))`);
  await c.clic(".nav [data-v=plan]"); await c.clic("[data-act=planTab][data-v=fijos]");
  for (const [nombre, usd, monto] of [["alquiler", false, "325000"], ["Claude", true, "100"]]) {
    await c.boton("+ Nuevo fijo");
    await c.escribir("[data-act=campo][data-k=nombre]", nombre);
    if (usd) await c.clic("[data-act=formSel][data-k=moneda][data-v=USD]");
    await c.escribir("[data-act=campo][data-k=monto]", monto); await c.escribir("[data-act=campo][data-k=dia]", "1");
    await c.clic("[data-act=guardarPlan]"); await c.ve(/Gastos fijos por mes/);
  }
  await c.ve(/Gastos fijos por mes\s+\$475\.000/);
  await c.ve(/US\$ 100\s+≈ \$150\.000/);
  // En la hoja, con dólares hay una coma en vez del 000.
  await c.clic(".nav [data-v=inicio]");
  await c.ev(`(() => { const e = document.querySelector("#rapido"); e.value = ""; e.closest("form").requestSubmit(); })()`); await esperar(150);
  await c.clic("[data-act=monedaHoja][data-v=USD]");
  await c.teclas("12,509");
  assert.equal(await c.ev(`document.querySelector(".sheet .big").innerText`), "US$ 12,50", "dos números después de la coma y no más");
  await c.clic("[data-act=guardar]");
  await c.ve(/US\$ 12,50/);
  // Al abrirlo para corregir están los centavos, y borrar saca de a uno.
  await c.clic("[data-act=editar]"); await c.teclas("⌫");
  assert.equal(await c.ev(`document.querySelector(".sheet .big").innerText`), "US$ 12,50".replace("50", "50"), "sacar el último cero no cambia el monto");
  await c.teclas("⌫⌫");
  assert.equal(await c.ev(`document.querySelector(".sheet .big").innerText`), "US$ 12");
  await c.clic("[data-act=cerrarHoja]");
  await c.cerrar();
});

paso("metas: se le suma plata y la app hace la cuenta, también al editarla", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cobré 100000");
  await c.clic(".nav [data-v=plan]"); await c.clic("[data-act=planTab][data-v=metas]"); await c.boton("+ Nueva meta");
  await c.escribir("[data-act=campo][data-k=nombre]", "Viaje"); await c.escribir("[data-act=campo][data-k=ahorrado]", "330");
  await c.clic("[data-act=guardarPlan]"); await c.ve(/\$330 guardados/);
  await c.clic("[data-act=editarPlan]");
  await c.ve(/Tenés guardado\s+\$330/);
  await c.escribir("[data-act=campo][data-k=sumar]", "100");
  await c.ve(/Queda en \$430/);
  await c.clic("[data-act=guardarPlan]");
  await c.ve(/Sumaste \$100 a Viaje\. Ahora tenés \$430/);
  await c.ve(/\$430 guardados/);
  await c.boton("+ Sumar plata"); await c.escribir("[data-act=campo][data-k=monto]", "70"); await c.clic("[data-act=guardarPlan]");
  await c.ve(/\$500 guardados/);
  await c.clic("[data-act=deshacer]");
  await c.ve(/\$430 guardados/);
  // Corregir el número sigue estando, a un toque.
  await c.clic("[data-act=editarPlan]"); await c.boton("¿El número está mal?"); await c.escribir("[data-act=campo][data-k=ahorrado]", "400"); await c.clic("[data-act=guardarPlan]");
  await c.ve(/\$400 guardados/);
  await c.clic("[data-act=editarPlan]"); await c.boton("¿El número está mal?"); await c.escribir("[data-act=campo][data-k=ahorrado]", "350.0000"); await c.clic("[data-act=guardarPlan]");
  await c.ve(/\$3\.500\.000 guardados/);
  await c.cerrar();
});

paso("metas: sacar plata vuelve a lo que te queda, salvo que ya la hayas gastado", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cobré 100000");
  await c.clic(".nav [data-v=plan]");
  await c.boton("Metas");
  await c.boton("+ Nueva meta");
  await c.escribir("[data-act=campo][data-k=nombre]", "Viaje");
  await c.escribir("[data-act=campo][data-k=objetivo]", "500000");
  await c.escribir("[data-act=campo][data-k=ahorrado]", "40000");
  await c.clic("[data-act=guardarPlan]");
  await c.ve(/Viaje/);
  await c.boton("Sacar");
  await c.escribir("[data-act=campo][data-k=monto]", "900000");
  await c.clic("[data-act=guardarPlan]");
  await c.ve(/Es más de lo que tenés guardado/);
  await c.escribir("[data-act=campo][data-k=monto]", "10000");
  await c.clic("[data-act=guardarPlan]");
  await c.ve(/\$30\.000 de \$500\.000/);
  await c.boton("Sacar");
  await c.escribir("[data-act=campo][data-k=monto]", "5000");
  await c.clic("[data-act=formSwitch][data-v=gasto]");
  await c.clic("[data-act=guardarPlan]");
  await c.ve(/\$25\.000 de \$500\.000/);
  await c.clic(".nav [data-v=inicio]");
  await c.ve(/De la meta: Viaje/);
  await c.cerrar();
});

paso("metas: «Ahorros» sin objetivo se guarda, suma y nunca se cumple", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cobré 100000");
  await c.clic(".nav [data-v=plan]");
  await c.boton("Metas");
  await c.boton("+ Nueva meta");
  await c.ve(/Objetivo \(opcional\)/i);
  await c.ve(/Sin objetivo es un lugar para ir guardando/);
  await c.noVe(/Fecha límite/i);
  await c.escribir("[data-act=campo][data-k=nombre]", "Ahorros");
  await c.clic("[data-act=guardarPlan]");
  await c.ve(/\$0 guardados/);
  await c.ve(/Para ir guardando/);
  await c.boton("Sumar");
  await c.escribir("[data-act=campo][data-k=monto]", "20000");
  await c.ve(/\$20\.000 guardados/);
  await c.clic("[data-act=guardarPlan]");
  await c.ve(/\$20\.000 guardados/);
  await c.noVe(/Lo lograste|Meta cumplida|NaN|Infinity/);
  // Con objetivo vuelve la fecha; al borrarlo, se va.
  await c.clic("[data-act=editarPlan]");
  await c.escribir("[data-act=campo][data-k=objetivo]", "50000");
  await c.ve(/Fecha límite/i);
  await c.escribir("[data-act=campo][data-k=objetivo]", "");
  await c.noVe(/Fecha límite/i);
  await c.cerrar();
});

// Un trazo con el dedo en el lienzo del ícono (toques de verdad, como en un celu), de (x0, y0) a (x1, y1) en proporción del lienzo.
async function trazar(c, x0, y0, x1, y1) {
  const r = await c.ev(`(() => { const l = document.querySelector("[data-lienzo] svg"); l.scrollIntoView({ block: "center" }); const q = l.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; })()`);
  const en = (fx, fy) => ({ x: r.x + fx * r.w, y: r.y + fy * r.h });
  await c.s("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [en(x0, y0)] });
  for (let i = 1; i <= 8; i++) await c.s("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [en(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8)] });
  await c.s("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await esperar(80);
}

for (const [ancho, alto, letra] of [[375, 812, ""], [320, 640, "enorme"]])
  paso(`categorías: elegir un ícono o dibujar el propio, y se ve al anotar (${ancho} de ancho, letra ${letra || "normal"})`, async () => {
    const c = await celu({ ancho, alto, letra });
    await c.empezar();
    await c.clic(".nav [data-v=mas]");
    await c.clic("[data-act=abrir][data-v=personalizacion]");
    await c.clic("[data-act=abrir][data-v=categorias]");
    await c.clic("[data-act=agregarCat]");
    await c.escribir("[data-act=catNombre]", "Mate");
    await c.ev(`document.querySelector("[data-act=catNombre]").dispatchEvent(new Event("change", { bubbles: true }))`);
    // Elegir de la lista: primero los que no usa nadie; «Deshacer» vuelve al de antes.
    await c.clic("[data-act=abrir][data-v=elegirIconoCat]");
    await c.ve(/Sin usar/i);
    await c.ve(/Ya los usa otra categoría/i);
    assert.ok(await c.ev(`!!document.querySelectorAll(".cats")[0].querySelector("[data-v=mate]") && !!document.querySelectorAll(".cats")[1].querySelector("[data-v=super]")`), "el mate está sin usar y el changuito lo usa Súper");
    await c.clic("[data-act=elegirIcono][data-v=mate]");
    await c.ve(/Listo: Mate tiene ícono nuevo/);
    const muestraMate = `document.querySelector(".icono-fila svg").innerHTML.includes("M21 12L28 2.5")`;
    assert.ok(await c.ev(muestraMate), "la categoría muestra el mate");
    await c.clic("[data-act=deshacer]");
    await c.hasta(`!(${muestraMate})`, "que vuelva el de antes");
    // Dibujar el propio.
    await c.clic("[data-act=abrir][data-v=elegirIconoCat]");
    await c.clic("[data-act=dibujarCat]");
    await c.ve(/Dibujá tu ícono/);
    await trazar(c, 0.2, 0.5, 0.8, 0.5);
    const etiqueta = `document.querySelector("[data-lienzo] svg").getAttribute("aria-label")`;
    await c.hasta(`/con 1 trazo$/.test(${etiqueta})`, "un trazo");
    // Cae donde se tocó, también con la letra muy grande (la app tiene zoom).
    const n = (await c.ev(`document.querySelector("[data-lienzo] g.ln path").getAttribute("d")`)).match(/\d+(\.\d+)?/g).map(Number);
    assert.ok(Math.abs(n[0] - 8) < 1.5 && Math.abs(n[1] - 18) < 1.5, "empieza donde se tocó: " + n.join(" "));
    assert.ok(Math.abs(n.at(-2) - 32) < 1.5 && Math.abs(n.at(-1) - 18) < 1.5, "termina donde se soltó: " + n.join(" "));
    await trazar(c, 0.5, 0.15, 0.5, 0.85);
    await c.hasta(`/con 2 trazos$/.test(${etiqueta})`, "dos trazos");
    await c.clic("[data-act=trazoDeshacer]");
    await c.hasta(`/con 1 trazo$/.test(${etiqueta})`, "deshacer saca el último");
    await c.clic("[data-act=dibujoColor][data-v='3']");
    assert.equal(await c.ev(`document.querySelector("[data-act=dibujoColor][data-v='3']").getAttribute("aria-pressed")`), "true");
    await c.clic("[data-act=dibujoListo]");
    await c.ve(/Listo: Mate tiene tu dibujo/);
    await c.ve(/Tu dibujo/);
    await c.ve(/‹ Categorías/); // de vuelta en la categoría, sin pasar por la lista
    // Se ve en la lista de categorías y en la hoja de anotar (verde: el color elegido).
    await c.clic("[data-act=volver]");
    assert.ok(await c.ev(`[...document.querySelectorAll("[data-act=editarCat]")].find((b) => b.innerText.includes("Mate")).innerHTML.includes("#79A874")`), "en la lista");
    await c.clic(".nav [data-v=inicio]");
    await c.ev(`(() => { const e = document.querySelector("#rapido"); e.value = ""; e.closest("form").requestSubmit(); })()`); await esperar(150);
    assert.ok(await c.ev(`[...document.querySelectorAll("[data-act=cat]")].find((b) => b.innerText.includes("Mate"))?.innerHTML.includes("#79A874")`), "en la hoja de anotar");
    await c.clic("[data-act=cerrarHoja]");
    await c.cerrar();
  });

paso("categorías: si la app se recarga dibujando un ícono, volver atrás lleva a la lista, sin errores", async () => {
  const c = await celu();
  await c.empezar();
  await c.clic(".nav [data-v=mas]");
  await c.clic("[data-act=abrir][data-v=personalizacion]");
  await c.clic("[data-act=abrir][data-v=categorias]");
  await c.clic("[data-act=editarCat][data-v=super]");
  await c.clic("[data-act=abrir][data-v=elegirIconoCat]");
  await c.clic("[data-act=dibujarCat]");
  await c.ve(/Dibujá tu ícono/);
  // Como al tocar «Actualizar» o cuando el celu cierra la app en segundo plano: la página se recarga y el historial queda.
  await c.s("Page.reload");
  await esperar(300);
  await c.hasta("window.__miguitaLista === true", "que la app vuelva a arrancar");
  await c.ev("history.back()");
  await c.ve(/Categorías y medios/);
  // El historial quedó en otra pantalla: «‹ Personalización» igual lleva a Personalización (no a Ajustes).
  await c.clic("[data-act=volver]");
  await c.ve(/Tamaño de letra/);
  for (let i = 0; i < 2; i++) { await c.ev("history.back()"); await esperar(150); }
  await c.ve(/Categorías y medios|Tamaño de letra/);
  await c.cerrar();
});

paso("categorías: lo que quedó en el historial de una categoría no se aplica a otra", async () => {
  const c = await celu();
  await c.empezar();
  const aCategorias = async () => { await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=personalizacion]"); await c.clic("[data-act=abrir][data-v=categorias]"); };
  const enOtraCosa = /Elegí el ícono|Dibujá tu ícono/;
  // Con las pestañas de abajo: se deja el ícono de Súper a medias y se abre Carnicería.
  await aCategorias();
  await c.clic("[data-act=editarCat][data-v=super]");
  await c.clic("[data-act=abrir][data-v=elegirIconoCat]");
  await c.clic(".nav [data-v=inicio]");
  await aCategorias();
  await c.clic("[data-act=editarCat][data-v=carne]");
  for (let i = 0; i < 5; i++) { await c.ev("history.back()"); await esperar(200); await c.noVe(enOtraCosa); }
  // Recargando en medio del dibujo de Súper, y después abriendo Carnicería: «‹ Categorías» vuelve a la lista.
  await aCategorias();
  await c.clic("[data-act=editarCat][data-v=super]");
  await c.clic("[data-act=abrir][data-v=elegirIconoCat]");
  await c.clic("[data-act=dibujarCat]");
  await c.s("Page.reload");
  await esperar(300);
  await c.hasta("window.__miguitaLista === true", "que la app vuelva a arrancar");
  await c.ev("history.back()");
  await c.ve(/Categorías y medios/);
  await c.clic("[data-act=editarCat][data-v=carne]");
  await c.ve(/Carnicería/);
  await c.clic("[data-act=volver]");
  await c.ve(/Categorías y medios/);
  await c.noVe(enOtraCosa);
  await c.cerrar();
});

paso("fijos: «todavía no» pregunta de nuevo a los 3 días, y «este mes no» lo cierra sin anotar nada", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cafe 1000");
  await c.clic(".nav [data-v=plan]");
  await c.boton("Fijos");
  await c.boton("+ Nuevo fijo");
  await c.boton("Un ingreso");
  await c.escribir("[data-act=campo][data-k=nombre]", "Honorarios");
  await c.escribir("[data-act=campo][data-k=monto]", "300000");
  await c.escribir("[data-act=campo][data-k=dia]", "1");
  await c.boton("Que me pregunte");
  await c.clic("[data-act=guardarPlan]");
  // Si hoy ya pasó el día 1, empieza el mes que viene: se simula que arrancó antes.
  await fijosDesdeAntes(c);
  await c.ir();
  await c.ve(/¿Ya cobraste Honorarios\?/);
  await c.boton("Todavía no");
  await c.noVe(/¿Ya cobraste Honorarios\?/);
  await c.ve(/te pregunto en 3 días/);
  await c.clic("[data-act=deshacer]");
  await c.ve(/¿Ya cobraste Honorarios\?/);
  // «Este mes no» está, más chico que los tres botones, y no anota nada.
  assert.ok(await c.ev(`(() => { const chico = document.querySelector("[data-act=saltearFijo]"), grande = document.querySelector("[data-act=posponerFijo]");
    return chico.innerText.trim() === "Este mes no" && parseFloat(getComputedStyle(chico).fontSize) < parseFloat(getComputedStyle(grande).fontSize) && chico.getBoundingClientRect().height >= 40; })()`), "«Este mes no» es más chico que los botones, pero se puede tocar");
  await c.clic("[data-act=saltearFijo]");
  await c.noVe(/¿Ya cobraste Honorarios\?/);
  await c.ve(/no te pregunto más\. No anoté nada/);
  await c.noVe(/\+\$300\.000/);
  await c.clic("[data-act=deshacer]");
  await c.ve(/¿Ya cobraste Honorarios\?/);
  await c.boton("Otro monto");
  await c.teclas("350000");
  await c.clic("[data-act=guardar]");
  await c.hasta(`!/¿Ya cobraste Honorarios/.test(document.querySelector("#app").innerText)`, "que se vaya la pregunta");
  await c.ve(/\+\$350\.000/);
  await c.cerrar();
});

paso("categorías: lo que corregís queda aprendido", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("papas fritas 2500");
  await c.ve(/Salidas/);
  await c.clic("[data-act=editar]");
  await c.clic("[data-act=cat][data-v=super]");
  await c.clic("[data-act=guardar]");
  await c.ve(/La próxima vez ya va a Súper/);
  await c.anotar("papas fritas 3000");
  await c.hasta(`[...document.querySelectorAll("[data-act=editar]")][0].innerText.includes("Súper")`, "que la próxima ya vaya al súper");
  await c.cerrar();
});

/* ---------- que el número se pueda creer (encargo del 2026-11-11) ---------- */
// En cada camino por el que se mueve plata: el número de Inicio cambia lo que tiene que cambiar y el cartelito lo dice.
const cargarPlata = async (c, monto) => {
  await c.clic("[data-act=abrir][data-v=plata]");
  if (await c.ev(`!document.querySelector("[data-act=plataMonto]")`)) await c.clic("[data-act=corregirPlata]");
  await c.escribir("[data-act=plataMonto]", String(monto));
  await c.clic("[data-act=plataGuardar]");
  await c.ve(/Te queda/);
};
const aviso = (c) => c.ev(`document.querySelector(".snack span")?.innerText || ""`);
const esperaAviso = (c, re) => c.hasta(`${re}.test(document.querySelector(".snack span")?.innerText || "")`, "el cartelito " + re);
const numeroEs = (c, n) => c.hasta(`document.querySelector(".tecard .big")?.innerText === ${j(n)}`, "que el número de Inicio sea " + n);
const entra = async (c, donde) => {
  const r = await c.ev(`({ inner: innerWidth, sw: document.documentElement.scrollWidth, fuera: [...document.querySelectorAll("#app *")].filter((e) => { if (e.closest("svg") || e.closest(".vh")) return false; const q = e.getBoundingClientRect(); return q.width && q.right > ${c.ancho} + 1; }).map((e) => String(e.className || e.tagName)).slice(0, 5) })`);
  assert.ok(r.inner <= c.ancho + 2 && r.sw <= c.ancho + 2 && !r.fuera.length, donde + ": " + JSON.stringify(r));
};

paso("deudas: pagar una deuda baja lo que te queda, y el cartelito lo dice", async () => {
  const c = await celu({ ancho: 320, alto: 640 });
  await c.empezar();
  await cargarPlata(c, 100000);
  await c.clic(".nav [data-v=plan]");
  await c.clic("[data-act=planTab][data-v=deudas]");
  for (const [quien, total] of [["Juan", "30000"], ["Ana", "20000"]]) {
    await c.clic("[data-act=nuevoPlan]");
    await c.escribir("[data-act=campo][data-k=quien]", quien);
    await c.escribir("[data-act=campo][data-k=total]", total);
    await c.clic("[data-act=guardarPlan]");
  }
  // La que más falta va primero: Juan, $30.000. Con la opción prendida (como viene), se resta.
  await c.clic("[data-act=pagarDeuda]");
  await c.ve(/Restarlo de mi plata/);
  await c.ve(/Se anota como gasto en Deudas/);
  await entra(c, "Pagar una deuda");
  await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Pagaste \$30\.000\. ¡Saldada! Te queda \$70\.000/);
  // La otra, con la opción apagada: no se resta, y también se dice.
  await c.clic("[data-act=pagarDeuda]");
  await c.clic("[data-act=formSwitch][data-v=anotar]");
  await c.ve(/Apagado: solo baja la deuda\. Lo que te queda no cambia/);
  await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Pagaste \$20\.000\. ¡Saldada! No cambia lo que te queda/);
  await c.clic(".nav [data-v=inicio]");
  await numeroEs(c, "$70.000");
  await c.ve(/Pago: Juan/);
  await c.noVe(/Pago: Ana/);
  // Borrar el pago devuelve la plata, y deshacer el borrado la vuelve a restar.
  await c.clic("[data-act=editar]");
  await c.clic("[data-act=borrarMov]");
  await c.clic("[data-act=borrarMov]");
  await numeroEs(c, "$100.000");
  await c.clic("[data-act=deshacer]");
  await numeroEs(c, "$70.000");
  await c.cerrar();
});

paso("tarjeta: pagarla tiene su categoría, se anote escribiendo o desde una deuda", async () => {
  const c = await celu();
  await c.empezar();
  await cargarPlata(c, 500000);
  await c.anotar("pagué la visa 150000");
  await c.ve(/Pago de tarjeta/);
  await numeroEs(c, "$350.000");
  // Una deuda que es una tarjeta: su pago también queda en «Pago de tarjeta», no en «Deudas».
  await c.clic(".nav [data-v=plan]");
  await c.clic("[data-act=planTab][data-v=deudas]");
  await c.clic("[data-act=nuevoPlan]");
  await c.escribir("[data-act=campo][data-k=quien]", "Banco");
  await c.escribir("[data-act=campo][data-k=concepto]", "Tarjeta Mastercard");
  await c.escribir("[data-act=campo][data-k=total]", "50000");
  await c.clic("[data-act=guardarPlan]");
  await c.clic("[data-act=pagarDeuda]");
  await c.ve(/Se anota como gasto en Pago de tarjeta/);
  await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Pagaste \$50\.000\. ¡Saldada! Te queda \$300\.000/);
  await c.clic(".nav [data-v=inicio]");
  await c.ve(/Pago: Tarjeta Mastercard/);
  await c.noVe(/Deudas ·/);
  await c.cerrar();
});

paso("tarjeta de crédito: lo comprado con crédito resta cuando pagás la tarjeta, una sola vez", async () => {
  const c = await celu({ ancho: 320, alto: 640 });
  await c.empezar();
  await cargarPlata(c, 500000);
  await c.anotar("zapatillas con crédito 80000");
  await esperaAviso(c, /No cambia lo que te queda: es con tarjeta de crédito/);
  await numeroEs(c, "$500.000");
  assert.match(await c.frase(), /Gastaste \$80\.000\s+Tarjeta por pagar: \$80\.000/);
  // En Resumen, la cuenta lo explica y deja pagarla.
  await c.clic(".tecard");
  await c.ve(/Con crédito, todavía no salió de tu plata/);
  await c.ve(/Tarjeta por pagar/);
  await entra(c, "Resumen con la tarjeta");
  await c.clic("[data-act=pagarTarjeta]");
  await c.hasta(`document.querySelector(".sheet") && /80\.000/.test(document.querySelector(".sheet").innerText)`, "la hoja con lo que falta pagar");
  await c.clic("[data-act=guardar]");
  await c.clic(".nav [data-v=inicio]");
  await numeroEs(c, "$420.000");
  assert.doesNotMatch(await c.frase(), /tarjeta por pagar/i);
  // Lo gastado sigue siendo 80.000, no 160.000: pagar la tarjeta no es otro gasto. Compra y pago en el mismo mes: la tarjeta no agrega renglones.
  await c.clic(".tecard");
  await c.noVe(/Tarjeta por pagar/);
  assert.equal((await c.ev(`[...document.querySelectorAll(".row")].find((r) => /^Gastaste/.test(r.innerText))?.innerText`)).replace(/\s+/g, " "), "Gastaste −$80.000");
  await c.noVe(/Pago de tarjeta ·/);
  await c.cerrar();
});

paso("tarjeta de crédito: si las compras ya estaban anotadas, el pago no se cuenta dos veces", async () => {
  const c = await celu();
  await c.empezar();
  await cargarPlata(c, 500000);
  await c.anotar("zapatillas 80000");
  await numeroEs(c, "$420.000");
  await c.anotar("pagué la visa 80000");
  await numeroEs(c, "$340.000");
  await c.ve(/¿Ya anotaste lo que compraste con esa tarjeta\?/);
  await c.boton("Sí, elegirlas");
  await c.ve(/¿Cuáles eran de la tarjeta\?/);
  await c.ve(/Elegiste \$0/);
  await entra(c, "La lista para elegir");
  await c.clic("[data-act=tarjetaMarcar]");
  await c.ve(/Elegiste \$80\.000/);
  await c.clic("[data-act=tarjetaListo]");
  await numeroEs(c, "$420.000");
  await esperaAviso(c, /esa compra quedó con la tarjeta/);
  await c.noVe(/¿Ya anotaste lo que compraste/);
  // Deshacer vuelve a como estaba, y la pregunta vuelve sola.
  await c.clic("[data-act=deshacer]");
  await numeroEs(c, "$340.000");
  await c.ve(/¿Ya anotaste lo que compraste con esa tarjeta\?/);
  // «No, es un gasto nuevo»: queda restado y no pregunta más.
  await c.boton("No, es un gasto nuevo");
  await esperaAviso(c, /lo cuento como un gasto nuevo/);
  await c.noVe(/¿Ya anotaste lo que compraste/);
  await numeroEs(c, "$340.000");
  await c.cerrar();
});

paso("tarjeta de crédito: el resumen trae impuestos; elegidas las compras, la pregunta no vuelve", async () => {
  const c = await celu({ ancho: 320, alto: 640 });
  await c.empezar();
  await cargarPlata(c, 500000);
  await c.anotar("zapatillas 80000");
  await c.anotar("café 2500");
  await c.anotar("pagué la visa 85000");
  await numeroEs(c, "$332.500");
  await c.boton("Sí, elegirlas");
  await c.hasta(`[...document.querySelectorAll("[data-act=tarjetaMarcar]")].some((b) => /Zapatillas/.test(b.innerText))`, "la lista con las zapatillas");
  await c.ev(`[...document.querySelectorAll("[data-act=tarjetaMarcar]")].find((b) => /Zapatillas/.test(b.innerText)).click()`);
  await c.ve(/Los \$5\.000 que no cubren los cuento como un gasto nuevo/);
  await entra(c, "La lista con lo que sobra");
  await c.clic("[data-act=tarjetaListo]");
  await numeroEs(c, "$412.500");
  await esperaAviso(c, /Los \$5\.000 que no cubren las cuento como un gasto nuevo/);
  await c.noVe(/¿Ya anotaste lo que compraste|¿Qué son los/);
  // Si el resumen ya cubre compras con crédito y sobra algo, se pregunta por esa parte (si hay gastos que podrían ser compras de la tarjeta).
  await c.anotar("almuerzo 3000");
  await c.anotar("remera con crédito 20000");
  await c.anotar("pagué la visa 21000");
  await c.ve(/¿Qué son los \$1\.000 de más que pagaste de la tarjeta\?/);
  await c.boton("Intereses o impuestos");
  await c.noVe(/¿Qué son los/);
  await c.cerrar();
});

paso("lo de siempre: a la quinta vez aparece debajo del campo, un toque lo anota y la pestañita lo oculta", async () => {
  const c = await celu({ ancho: 320, alto: 640, letra: "enorme" });
  await c.empezar();
  for (let i = 0; i < 4; i++) await c.anotar("café 2500");
  await c.noVe(/Lo de siempre/);
  await c.anotar("café 2500");
  await c.ve(/Lo de siempre/);
  await entra(c, "Inicio con lo de siempre");
  // Inicio muestra los últimos cinco movimientos: lo anotado se mira en el total del mes (cinco cafés de $2.500).
  await numeroEs(c, "$12.500");
  await c.clic("[data-act=repetir][data-v='0']");
  await esperaAviso(c, /Anotado: Café \$2\.500/);
  await numeroEs(c, "$15.000");
  await c.clic("[data-act=deshacer]");
  await numeroEs(c, "$12.500");
  // La pestañita: abierta de entrada; al tocarla se ocultan los botones y queda solo el título, también después de recargar.
  const botones = `document.querySelectorAll("[data-act=repetir]").length`, abierta = `document.querySelector("[data-act=verSiempre]").getAttribute("aria-expanded")`;
  assert.equal(await c.ev(abierta), "true");
  assert.equal(await c.ev(botones), 1);
  await c.clic("[data-act=verSiempre]");
  await c.hasta(`${botones} === 0`, "que se oculten los botones");
  assert.equal(await c.ev(abierta), "false");
  await c.ve(/Lo de siempre/);
  await entra(c, "Inicio con lo de siempre cerrado");
  await c.s("Page.reload");
  await esperar(300);
  await c.hasta("window.__miguitaLista === true", "que la app vuelva a arrancar");
  await c.ve(/Lo de siempre/);
  assert.equal(await c.ev(botones), 0, "sigue cerrada después de recargar");
  await c.clic("[data-act=verSiempre]");
  await c.hasta(`${botones} === 1`, "que vuelvan los botones");
  assert.equal(await c.ev(abierta), "true");
  await c.clic("[data-act=repetir][data-v='0']");
  await esperaAviso(c, /Anotado: Café \$2\.500/);
  await numeroEs(c, "$15.000");
  await c.cerrar();
});

for (const [ancho, letra] of [[320, "grande"], [360, "enorme"], [320, "enorme"], [320, ""], [375, ""]])
  paso(`«Gastaste este mes» con un total largo no se sale: ${ancho} de ancho, letra ${letra || "normal"}`, async () => {
    const c = await celu({ ancho, alto: 700, letra });
    await c.empezar();
    for (const [gasto, total] of [["café 2500", "$2.500"], ["súper 85000", "$87.500"], ["alquiler 1250000", "$1.337.500"], ["auto 9000000", "$10.337.500"]]) {
      await c.anotar(gasto);
      await numeroEs(c, total);
      await entra(c, "Inicio con " + total);
      // Con lugar, el pan sigue de 100 (no se achica porque sí).
      if (!letra && (ancho === 375 || total === "$2.500")) assert.equal(Math.round(await c.ev(`document.querySelector(".tecard.hr>svg.lf").getBoundingClientRect().width`)), 100, "el pan con " + total);
    }
    await c.cerrar();
  });

paso("grupos: «Ya le pagué» baja lo que te queda, y se puede apagar en el grupo", async () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const grupo = { id: "gplata", nombre: "Asado", moneda: "ARS", ts: 1, miembros: [{ id: "a", nombre: "Juana", ts: 1 }, { id: "b", nombre: "Pedro", ts: 1 }],
    gastos: [{ id: "x", t: "Carne", m: 40000, p: "a", a: ["a", "b"], sp: "eq", w: {}, f: hoy, ts: 2, x: false, por: "a" }], pagos: [] };
  const c = await celu({ ancho: 320, alto: 640 });
  await c.empezar();
  await cargarPlata(c, 100000);
  await c.ir("#g=" + encodeURIComponent(await codificar(grupo)));
  await c.clic("[data-act=elegirYo][data-v=b]");
  await c.clic("[data-act=listoQuien]");
  await c.ve(/Tenés que pasar/);
  // La carne la pagó Juana: a Pedro todavía no le salió plata.
  await c.ve(/Que este grupo mueva mi plata/);
  await entra(c, "El grupo");
  await c.clic("[data-act=abrirJuntada]");
  await c.ve(/Le pasás a Juana/);
  await c.boton("Ya le pagué");
  await esperaAviso(c, /Juana\. Te queda \$80\.000/);
  await c.clic(".nav [data-v=inicio]");
  await numeroEs(c, "$80.000");
  await c.ve(/Asado: le pasé a Juana/);
  // Se apaga en el grupo: lo del grupo sale de sus movimientos y el número vuelve.
  await c.clic(".nav [data-v=grupos]");
  await c.clic("[data-act=abrirGrupo]");
  await c.clic("[data-act=grupoLoc]");
  await esperaAviso(c, /ya no toca tu plata.*Te queda \$100\.000/);
  await c.clic(".nav [data-v=inicio]");
  await numeroEs(c, "$100.000");
  await c.noVe(/le pasé a Juana/);
  // Y con el grupo apagado, un pago avisa que no cambia nada (antes no decía nada y quedaba la duda).
  await c.clic(".nav [data-v=grupos]");
  await c.clic("[data-act=abrirGrupo]");
  await c.clic("[data-act=grupoLoc]");
  await esperaAviso(c, /mueve tu plata.*Te queda \$80\.000/);
  await c.cerrar();
});

paso("metas: sacar de ahorros que estaban aparte no toca lo que te queda si ya se gastó, y vuelve si no", async () => {
  const c = await celu({ ancho: 320, alto: 640 });
  await c.empezar();
  await cargarPlata(c, 100000);
  await c.clic(".nav [data-v=plan]");
  await c.boton("Metas");
  await c.boton("+ Nueva meta");
  await c.escribir("[data-act=campo][data-k=nombre]", "Viaje");
  await c.escribir("[data-act=campo][data-k=objetivo]", "500000");
  await c.escribir("[data-act=campo][data-k=ahorrado]", "40000");
  await c.clic("[data-act=guardarPlan]");
  await c.clic(".nav [data-v=inicio]");
  await c.ve(/¿Lo que guardaste para tus metas está dentro de tu plata\?/);
  await c.clic("[data-act=ahorroAparte]");
  await numeroEs(c, "$100.000");
  await c.clic(".nav [data-v=plan]");
  await c.boton("Sacar");
  await c.escribir("[data-act=campo][data-k=monto]", "10000");
  await c.ve(/vuelve a lo que te queda/);
  await c.clic("[data-act=formSwitch][data-v=gasto]");
  await c.ve(/Lo que te queda no cambia: esa plata ya estaba separada/);
  await entra(c, "Sacar de una meta");
  await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Sacaste \$10\.000 de Viaje\. Lo que te queda no cambia/);
  await c.boton("Sacar");
  await c.escribir("[data-act=campo][data-k=monto]", "10000");
  await c.clic("[data-act=guardarPlan]");
  await esperaAviso(c, /Sacaste \$10\.000 de Viaje\. Te queda \$110\.000/);
  await c.clic("[data-act=deshacer]");
  await c.clic(".nav [data-v=inicio]");
  await numeroEs(c, "$100.000");
  await c.ve(/De la meta: Viaje/);
  await c.cerrar();
});

paso("ejemplo: lo que se hace con los datos de ejemplo se va con el ejemplo", async () => {
  const c = await celu();
  await c.empezar();
  await cargarPlata(c, 100000);
  await c.clic(".nav [data-v=mas]");
  await c.clic("[data-act=abrir][data-v=privacidad]");
  await c.clic("[data-act=ponerEjemplo]");
  // Se saca de la meta de ejemplo «ya gastada» y se paga la deuda de ejemplo.
  await c.clic(".nav [data-v=plan]");
  await c.boton("Metas");
  await c.boton("Sacar");
  await c.escribir("[data-act=campo][data-k=monto]", "5000");
  await c.clic("[data-act=formSwitch][data-v=gasto]");
  await c.clic("[data-act=guardarPlan]");
  await c.clic("[data-act=planTab][data-v=deudas]");
  await c.clic("[data-act=pagarDeuda]");
  await c.clic("[data-act=guardarPlan]");
  await c.clic(".nav [data-v=inicio]");
  await numeroEs(c, "$100.000");
  await c.ve(/De la meta: Viaje/);
  await c.ve(/Pago: Préstamo/);
  await c.clic("[data-act=quitarEjemplo]");
  await c.ve(/Todavía no anotaste nada/);
  await numeroEs(c, "$100.000");
  assert.equal(await c.ev(`new Promise((ok, mal) => { const r = indexedDB.open("miguita"); r.onerror = mal; r.onsuccess = () => { const q = r.result.transaction("movs").objectStore("movs").getAll(); q.onsuccess = () => ok(q.result.length); q.onerror = mal; }; })`), 0, "no queda ningún movimiento de verdad");
  await c.cerrar();
});


paso("fijos: un cobro confirmado después de cargar la plata suma, y pregunta si ya estaba", async () => {
  const c = await celu();
  await c.empezar();
  await cargarPlata(c, 100000);
  await c.clic(".nav [data-v=plan]");
  await c.boton("Fijos");
  await c.boton("+ Nuevo fijo");
  await c.boton("Un ingreso");
  await c.escribir("[data-act=campo][data-k=nombre]", "Sueldo");
  await c.escribir("[data-act=campo][data-k=monto]", "300000");
  await c.escribir("[data-act=campo][data-k=dia]", "1");
  await c.boton("Que me pregunte");
  await c.clic("[data-act=guardarPlan]");
  await fijosDesdeAntes(c);
  await c.ir();
  await c.ve(/¿Ya cobraste Sueldo/);
  await c.clic("[data-act=confirmarFijo]");
  // Antes quedaba con la fecha vieja y no sumaba. Ahora suma, y como la plata se cargó después del día del cobro, pregunta.
  await numeroEs(c, "$400.000");
  await c.ve(/¿Esta plata ya estaba dentro de los \$100\.000 que me dijiste\?/);
  await c.clic("[data-act=saldoYa]");
  await numeroEs(c, "$100.000");
  await c.ve(/Sueldo/);
  await c.cerrar();
});

paso("borrar todo: también se va la plata cargada", async () => {
  const c = await celu();
  await c.empezar();
  await cargarPlata(c, 100000);
  await c.anotar("nafta 20000");
  await c.clic("[data-act=saldoNo]");
  await numeroEs(c, "$80.000");
  await c.clic(".nav [data-v=mas]");
  await c.clic("[data-act=abrir][data-v=privacidad]");
  await c.clic("[data-act=borrarTodo]");
  await c.clic("[data-act=borrarTodo]");
  await c.clic(".nav [data-v=inicio]");
  await c.ve(/Gastaste este mes/);
  await numeroEs(c, "$0");
  await c.noVe(/Te queda/);
  // Y sigue así al volver a abrir.
  await c.ir();
  await c.ve(/Gastaste este mes/);
  await c.noVe(/Te queda/);
  await c.cerrar();
});

paso("aprender: vale en la hoja de anotar, deshacer lo desaprende y se puede olvidar", async () => {
  const c = await celu();
  await c.empezar();
  // En la hoja, al escribir el detalle se elige sola la categoría.
  await c.clic("[data-act=nuevo], #rapido");
  await c.ev(`(() => { const e = document.querySelector("#rapido"); e.value = ""; e.closest("form").requestSubmit(); })()`);
  await c.escribir("[data-act=detalle]", "nafta");
  await c.hasta(`document.querySelector("[data-act=cat][aria-pressed=true]")?.dataset.v === "auto"`, "que elija Nafta/auto sola");
  await c.clic("[data-act=cerrarHoja]");
  // Algo que no conoce: pregunta, se le enseña, y «Deshacer» deshace también lo aprendido.
  await c.anotar("zapallin 1000");
  await c.ve(/¿En qué categoría va «Zapallin»\?/);
  await c.clic("[data-act=dudaCatSel][data-v=regalos]");
  await esperaAviso(c, /La próxima vez ya lo sé/);
  await c.clic("[data-act=deshacer]");
  await c.anotar("zapallin 2000");
  await c.ve(/¿En qué categoría va «Zapallin»\?/);
  await c.clic("[data-act=dudaCatSel][data-v=regalos]");
  // Ahora sí quedó: en la hoja de anotar también lo sabe.
  await c.ev(`(() => { const e = document.querySelector("#rapido"); e.value = ""; e.closest("form").requestSubmit(); })()`);
  await c.escribir("[data-act=detalle]", "zapallin");
  await c.hasta(`document.querySelector("[data-act=cat][aria-pressed=true]")?.dataset.v === "regalos"`, "que use lo aprendido en la hoja");
  await c.clic("[data-act=cerrarHoja]");
  // Pasar algo de gasto a ingreso también se aprende.
  await c.anotar("juancho 5000");
  await c.clic("[data-act=dudaCatSel][data-v='']");
  await c.clic("[data-act=editar]");
  await c.clic("[data-act=tipo][data-v=ingreso]");
  await c.clic("[data-act=guardar]");
  await c.anotar("juancho 7000");
  await c.ve(/\+\$7\.000/);
  // Y lo que enseñó se puede ver y olvidar.
  await c.clic(".nav [data-v=mas]");
  await c.clic("[data-act=abrir][data-v=personalizacion]");
  await c.clic("[data-act=abrir][data-v=categorias]");
  await c.boton("Lo que me enseñaste");
  await c.ve(/zapallin/);
  await c.ve(/juancho/);
  await entra(c, "Lo que me enseñaste");
  await c.clic("[data-act=olvidar][data-v=zapallin]");
  await c.noVe(/zapallin/);
  await c.clic(".nav [data-v=inicio]");
  await c.anotar("zapallin 3000");
  await c.ve(/¿En qué categoría va «Zapallin»\?/);
  await c.cerrar();
});

paso("para cobrar se puede poner el alias, el CBU o el CVU", async () => {
  const c = await celu({ ancho: 320, alto: 640 });
  await c.empezar();
  await c.clic(".nav [data-v=mas]");
  const poner = async (v) => { await c.ev(`(() => { const e = document.querySelector("[data-act=miAlias]"); e.value = ${j(v)}; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); })()`); await esperar(80); };
  await poner("2850 5909 4009 0418 1352 02");
  await c.ve(/Ese CBU o CVU tiene algún número mal/);
  await entra(c, "Ajustes con el aviso del CBU");
  await poner("2850 5909 4009 0418 1352 01");
  await c.noVe(/algún número mal/);
  // Queda guardado solo con números y llega al grupo que se arma.
  await c.clic(".nav [data-v=grupos]");
  await c.clic("[data-act=nuevoGrupo]");
  assert.equal(await c.ev(`document.querySelector("[data-act=gPersona][data-k=alias]").value`), "2850590940090418135201");
  await entra(c, "Grupo nuevo");
  await c.cerrar();
});

paso("mi plata: con ingresos anotados y sin número cargado, lo primero es anotar lo que entró", async () => {
  const c = await celu();
  await c.empezar();
  await c.anotar("cobré 100000");
  await numeroEs(c, "$100.000");
  await c.boton("Me entró plata");
  const t = await c.texto();
  assert.ok(t.indexOf("¿Te entró plata?") >= 0 && t.indexOf("¿Te entró plata?") < t.indexOf("Tu plata".toUpperCase()), "«¿Te entró plata?» va arriba:\n" + t);
  await c.ve(/Según lo que anotaste, tenés\s+\$100\.000/);
  await c.noVe(/¿Cuánta plata tenés hoy\?/);
  await c.ve(/¿No coincide con lo que tenés\? Corregilo/);
  await c.clic("[data-act=volver]");
  // Con otras platas y sin la plata en pesos cargada, tocar pasa a la siguiente: el texto ya no dice «tocá para ver en qué se fue».
  const d = await celu();
  await d.empezar();
  await d.anotar("nafta 20000");
  await d.ve(/Tocá para ver en qué se fue/);
  await d.clic("[data-act=abrir][data-v=plata]");
  await d.clic("[data-act=abrir][data-v=platas]");
  await d.boton("+ Dólares");
  await d.escribir("[data-act=platCampo][data-k=monto]", "500");
  await d.clic("[data-act=plataEdGuardar]");
  await d.clic(".nav [data-v=inicio]");
  await d.clic("[data-act=plataSig]");
  await d.ve(/En «Ver el detalle» está en qué se fue/);
  await d.noVe(/Tocá para ver en qué se fue/);
  await c.cerrar();
  await d.cerrar();
});

for (const [ancho, alto] of [[320, 640], [360, 740], [375, 812]]) for (const letra of ["", "grande", "enorme"])
  paso(`nada se sale de la pantalla: ${ancho} de ancho, letra ${letra || "normal"}`, async () => {
    const c = await celu({ ancho, alto, letra });
    await c.empezar();
    await c.anotar("alquiler 1250000");
    await c.anotar("cobré 5000000");
    // Lo que alarga la pantalla: «lo de siempre» con un detalle largo, la tarjeta por pagar y sus renglones en Resumen.
    for (let i = 0; i < 5; i++) await c.anotar("cafecito con medialunas de manteca 2500");
    await c.anotar("zapatillas con crédito 80000");
    await c.anotar("pagué la visa 30000");
    await c.ve(/Lo de siempre/);
    await c.ve(/Tarjeta por pagar/);
    const mide = async (donde) => {
      const r = await c.ev(`({ inner: innerWidth, sw: document.documentElement.scrollWidth, fuera: [...document.querySelectorAll("#app *")].filter((e) => { if (e.closest("svg") || e.closest(".vh")) return false; const q = e.getBoundingClientRect(); return q.width && q.right > ${ancho} + 1; }).map((e) => String(e.className || e.tagName)).slice(0, 5) })`);
      assert.ok(r.inner <= ancho + 2 && r.sw <= ancho + 2 && !r.fuera.length, donde + ": " + JSON.stringify(r));
    };
    await mide("Inicio");
    await c.clic("[data-act=verSiempre]"); await c.hasta(`!document.querySelector("[data-act=repetir]")`, "que se cierre lo de siempre");
    await mide("Inicio con lo de siempre cerrado");
    await c.clic("[data-act=verSiempre]"); await c.hasta(`!!document.querySelector("[data-act=repetir]")`, "que se abra lo de siempre");
    await c.clic(".tecard"); await mide("Resumen"); await c.clic("[data-act=volver]");
    await c.clic("[data-act=abrir][data-v=plata]"); await mide("Mi plata"); await c.clic("[data-act=volver]");
    await c.ev(`(() => { const e = document.querySelector("#rapido"); e.value = ""; e.closest("form").requestSubmit(); })()`); await esperar(150);
    await c.teclas("1250000"); await mide("Hoja de anotar"); await c.clic("[data-act=cerrarHoja]");
    for (const v of ["plan", "grupos", "mas"]) { await c.clic(`.nav [data-v=${v}]`); await mide(v); }
    await c.clic("[data-act=abrir][data-v=personalizacion]"); await mide("Personalización");
    await c.clic("[data-act=abrir][data-v=categorias]"); await mide("Categorías");
    await c.clic("[data-act=agregarCat]"); await mide("Categoría nueva");
    await c.clic("[data-act=abrir][data-v=elegirIconoCat]"); await mide("Elegir el ícono");
    await c.clic("[data-act=dibujarCat]"); await mide("Dibujar el ícono");
    await c.clic(".nav [data-v=inicio]"); await c.clic("[data-act=abrir][data-v=platas]"); await mide("Mis platas vacía");
    for (const t of ["+ Acciones", "+ Otras cripto"]) { await c.boton(t); await c.clic("[data-act=platSumarCosa]"); await mide("Sumar " + t); await c.clic("[data-act=volver]"); }
    for (const t of ["+ Dólares", "+ USDT", "+ Inversiones"]) {
      await c.boton(t); await mide("Sumar " + t); await c.escribir("[data-act=platCampo][data-k=monto]", "12500000"); await c.clic("[data-act=plataEdGuardar]");
      await c.clic(".nav [data-v=inicio]"); await mide("Inicio con " + t); await c.clic("[data-act=abrir][data-v=platas]"); await mide("Mis platas con " + t);
    }
    await c.clic(".nav [data-v=inicio]");
    for (let i = 0; i < 5; i++) { await c.clic("[data-act=plataSig]"); await mide("Inicio, plata " + i); }
    await c.clic("[data-act=abrir][data-v=plata]"); await mide("Mi plata con todo"); await c.clic("[data-act=volver]");
    await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataEditar]"); await c.escribir("[data-act=platCampo][data-k=mueve]", "1250000"); await mide("Cambiar una plata");
    await c.clic(".nav [data-v=inicio]"); await c.clic("[data-act=abrir][data-v=racha]"); await mide("Racha");
    await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=dolar]"); await c.clic("[data-act=dolarTipo][data-v=cripto]"); await mide("Dólar cripto");
    await c.ev(`(() => { const e = document.querySelector("[data-act=dolarApp]"); e.value = "satoshitango"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`); await esperar(150); await mide("Dólar de una app");
    await c.clic(".nav [data-v=inicio]"); await mide("Inicio con el dólar de una app");
    await c.clic(".nav [data-v=plan]"); await c.clic("[data-act=planTab][data-v=metas]"); await c.boton("+ Nueva meta");
    await c.escribir("[data-act=campo][data-k=nombre]", "Un viaje largo por Europa"); await c.escribir("[data-act=campo][data-k=objetivo]", "12500000"); await c.escribir("[data-act=campo][data-k=ahorrado]", "1250000"); await c.clic("[data-act=guardarPlan]");
    await mide("Metas"); await c.clic("[data-act=editarPlan]"); await c.escribir("[data-act=campo][data-k=sumar]", "1250000"); await mide("Editar meta");
    await c.clic(".nav [data-v=inicio]");
    await c.boton("Ver tutorial");
    for (let i = 0; i < 6; i++) { await mide("Tutorial " + i); if (i < 5) await c.boton("Siguiente"); }
    await c.boton("¡Empezar!");
    await c.cerrar();
  });

// Una falla real: hasta las 10 de la mañana la app no buscaba el dólar aunque no tuviera ninguno, y quien la estrenaba a esa hora no podía anotar en dólares.
// El aviso de la hoja se tiene que ver sin mover la pantalla.
const avisoALaVista = async (c) => assert.ok(await c.ev(`(() => { const r = document.querySelector(".sheet .msg").getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!e?.closest(".msg"); })()`), "el aviso se ve");
const ultimo = async (c) => (await c.guardado("movs")).sort((a, b) => a.ts - b.ts).pop();
paso("estrenar la app a las 7 de la mañana: se puede anotar en dólares enseguida, y a las 10 se busca el del día", async () => {
  const c = await celu({ hora: 7, dolar: { ms: 0, venta: 0 } });
  await c.empezar(); await c.hasta("window.__dolarPedidos === 2"); await esperar(100); // las dos páginas, y ninguna contestó
  assert.match(await c.ev(`new Date().toTimeString().slice(0, 2)`), /^07$/);
  // El precio todavía está viajando: lo escrito espera y se anota solo.
  await c.ev(`window.__dolar = { ms: 1200, venta: 1500 }; window.__dolarPedidos = 0; dispatchEvent(new Event("online"))`);
  await c.anotar("netflix 10 dolares");
  await c.ve(/Busco a cuánto está el dólar/);
  await c.ve(/Anotado/);
  let m = await ultimo(c);
  assert.deepEqual([m.monto, m.usd.monto, m.usd.valor, m.usd.tipo], [1500000, 1000, 150000, "blue"]);
  assert.equal((await c.guardado("movs")).length, 1, "una sola vez");
  assert.equal(await c.ev("window.__dolarPedidos"), 1, "espera el pedido que ya estaba en camino");
  // Hasta las 10 vale ese, sin volver a pedirlo.
  await c.ev(`window.__dolar = { ms: 0, venta: 1600 }; window.__dolarPedidos = 0; dispatchEvent(new Event("online"))`);
  await esperar(200);
  assert.equal(await c.ev("window.__dolarPedidos"), 0);
  // A las 10, el del día.
  await c.s("Emulation.setTimezoneOverride", { timezoneId: zonaDeLas(10) });
  await c.ev(`dispatchEvent(new Event("online"))`);
  await c.hasta("window.__dolarPedidos === 1"); await esperar(150);
  await c.anotar("spotify 10 dolares"); await c.ve(/Anotado/);
  m = await ultimo(c);
  assert.deepEqual([m.detalle, m.monto], ["Spotify", 1600000]);
  assert.equal((await c.guardado("movs")).find((x) => x.detalle === "Netflix").monto, 1500000, "lo ya anotado no cambia");
  await c.cerrar();
});

paso("a la mañana con el precio de ayer: se anota con ese, sin esperar nada", async () => {
  const c = await celu({ hora: 7, dolar: { ms: 0, venta: 1500 } });
  await c.empezar();
  await c.hasta("window.__dolarPedidos === 1"); await esperar(150);
  await c.ev(`new Promise((ok) => { const r = indexedDB.open("miguita"); r.onsuccess = () => { const t = r.result.transaction("cotizaciones", "readwrite"), o = t.objectStore("cotizaciones"); o.getAll().onsuccess = (e) => { const x = e.target.result[0], d = new Date(x.fecha + "T12:00:00"); d.setDate(d.getDate() - 1); const f = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); o.delete(x.id); o.put({ ...x, id: f + "|blue", fecha: f }); }; t.oncomplete = () => { r.result.close(); ok(); }; }; })`);
  await c.ir();
  await c.anotar("netflix 10 dolares"); await c.ve(/Anotado/);
  const m = await ultimo(c);
  assert.deepEqual([m.monto, m.usd.estimado], [1500000, true]);
  assert.equal(await c.ev("window.__dolarPedidos"), 0, "todavía no toca buscar el de hoy");
  await c.cerrar();
});

for (const [ancho, letra] of [[375, ""], [320, "enorme"]]) paso("el dólar no se puede traer: no se pierde lo escrito, y apenas llega se guarda (" + ancho + (letra ? ", letra muy grande" : "") + ")", async () => {
  const c = await celu({ hora: 7, ancho, letra, dolar: { ms: 100, venta: 0 } });
  await c.empezar();
  await c.anotar("netflix 10 dolares");
  await c.ve(/No pude traer el valor del dólar/);
  assert.match(await c.texto(), /US\$ 10/, "el monto quedó puesto");
  await avisoALaVista(c);
  assert.equal(await c.ev(`document.querySelector(".sheet-bg input:not([type=date])")?.value`), "Netflix");
  assert.ok(await c.ev("document.documentElement.scrollWidth <= innerWidth + 1"), "nada se sale de la pantalla");
  // Vuelve a andar: tocar Guardar lo busca, el cartel se va solo y con otro toque queda anotado.
  await c.ev(`window.__dolar = { ms: 400, venta: 1500 }`);
  await c.clic("[data-act=guardar]");
  await c.ve(/Estoy buscando a cuánto está el dólar/);
  await c.ve(/≈ \$15\.000/); await c.noVe(/Estoy buscando|No pude traer/);
  await c.clic("[data-act=guardar]"); await c.ve(/Anotado/);
  assert.equal((await ultimo(c)).monto, 1500000);
  assert.equal((await c.guardado("movs")).length, 1);
  await c.cerrar();
});

paso("sin dólar pero con el precio de los USDT: se anota con ese, sale de los USDT y se puede deshacer", async () => {
  const c = await celu({ hora: 7, precios: true, dolar: { ms: 50, venta: 0 } });
  await c.empezar();
  await c.clic("[data-act=abrir][data-v=plata]"); await c.escribir("[data-act=plataMonto]", "100000"); await c.clic("[data-act=plataGuardar]");
  await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataNueva][data-v=usdt]"); await c.escribir("[data-act=platCampo][data-k=monto]", "200");
  await c.ev(`(() => { const e = document.querySelector("[data-act=platDonde]"); e.value = "belo"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await c.clic("[data-act=plataEdGuardar]"); await esperar(400);
  await c.clic(".nav [data-v=inicio]");
  const usdt = async () => (await c.guardado("config")).find((x) => x.k === "platas").v.items[0].monto;
  await c.anotar("cena 15 usdt"); await c.ve(/Salieron USDT 15/);
  assert.equal((await ultimo(c)).monto, 2550000);
  assert.equal(await usdt(), 18500);
  await c.clic("[data-act=deshacer]"); await esperar(150);
  assert.equal(await usdt(), 20000);
  assert.equal((await c.guardado("movs")).length, 0);
  await c.cerrar();
});

paso("cambiar de tipo de dólar cuando no se puede traer: sigue el que había, y «Fijo» arranca en el precio de ahora", async () => {
  const c = await celu({ hora: 7, dolar: { ms: 0, venta: 1500, solo: "blue" } });
  await c.empezar(); await c.hasta("window.__dolarPedidos === 1"); await esperar(150);
  await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=dolar]"); await c.ve(/Dólar blue\s+\$1\.500/);
  await c.clic("[data-act=dolarTipo][data-v=mep]");
  await c.ve(/No pude traer el dólar MEP, así que sigo con el dólar blue/); await c.ve(/Dólar blue\s+\$1\.500/);
  await c.clic("[data-act=dolarTipo][data-v=fijo]"); await c.ve(/Dólar fijo\s+\$1\.500/);
  await c.clic(".nav [data-v=inicio]"); await c.anotar("netflix 10 dolares"); await c.ve(/Anotado/);
  assert.equal((await ultimo(c)).monto, 1500000);
  await c.cerrar();
});

paso("tocar Guardar sin monto: el aviso se ve, también con la letra muy grande", async () => {
  for (const [ancho, alto, letra] of [[375, 667, ""], [320, 568, "enorme"]]) {
    const c = await celu({ ancho, alto, letra });
    await c.empezar(); await c.anotar(""); // «Anotar» sin escribir nada abre la hoja
    await c.clic("[data-act=guardar]"); await c.ve(/Poné un monto mayor a cero/); await avisoALaVista(c);
    assert.ok(await c.ev(`(() => { const r = document.querySelector("[data-act=guardar]").getBoundingClientRect(); return r.bottom <= innerHeight + 1; })()`), "Guardar sigue a la vista");
    await c.teclas("5"); await c.noVe(/Poné un monto/);
    await c.cerrar();
  }
});

paso("elegir US$ a mano sin que se pueda traer el dólar: lo dice solo, y cuando llega se guarda", async () => {
  const c = await celu({ hora: 7, dolar: { ms: 0, venta: 0 } });
  await c.empezar(); await c.hasta("window.__dolarPedidos === 2"); await esperar(100);
  await c.anotar(""); await c.ev(`window.__dolar = { ms: 300, venta: 0 }`);
  await c.clic("[data-act=monedaHoja][data-v=USD]");
  await c.ve(/Buscando el dólar/); await c.ve(/Falta el valor del dólar/);
  await c.ev(`window.__dolar = { ms: 300, venta: 1500 }`);
  await c.teclas("10"); await c.clic("[data-act=guardar]");
  await c.ve(/≈ \$15\.000/); await c.clic("[data-act=guardar]"); await c.ve(/Anotado/);
  assert.deepEqual((await c.guardado("movs")).map((m) => [m.monto, m.usd.monto]), [[1500000, 1000]]);
  await c.cerrar();
});

paso("con las páginas del dólar caídas se puede llegar a elegir Belo, que tiene su propio precio", async () => {
  const c = await celu({ hora: 7, precios: true, dolar: { ms: 0, venta: 1500, solo: "blue" } });
  await c.empezar(); await c.hasta("window.__dolarPedidos === 1"); await esperar(150);
  await c.clic(".nav [data-v=mas]"); await c.clic("[data-act=abrir][data-v=dolar]"); await c.clic("[data-act=dolarTipo][data-v=cripto]"); await esperar(200);
  await c.ev(`(() => { const e = document.querySelector("[data-act=dolarApp]"); e.value = "belo"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await c.ve(/Si vendés, te da\s+\$1\.700/);
  await c.cerrar();
});

// Pedido con capturas: el pan y las monedas de los pesos quedaban a la mitad que las de los USDT, porque la frase de al lado les sacaba el lugar.
paso("el dibujo de la tarjeta de Inicio es igual de grande en todas las platas, aunque la frase sea larga", async () => {
  for (const [ancho, minimo, letra] of [[320, 85, ""], [360, 120, ""], [412, 160, ""], [360, 80, "enorme"], [320, 80, "grande"], [320, 0, "enorme"]]) {
    const c = await celu({ ancho, alto: 780, letra, precios: true, dolar: { ms: 0, venta: 1500 } });
    await c.empezar();
    await c.clic("[data-act=abrir][data-v=plata]"); await c.escribir("[data-act=plataMonto]", "1759077"); await c.clic("[data-act=plataGuardar]");
    await c.clic("[data-act=abrir][data-v=platas]"); await c.clic("[data-act=plataNueva][data-v=usdt]"); await c.escribir("[data-act=platCampo][data-k=monto]", "205,53");
    await c.ev(`(() => { const e = document.querySelector("[data-act=platDonde]"); e.value = "belo"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await c.clic("[data-act=plataEdGuardar]"); await esperar(300); await c.clic(".nav [data-v=inicio]"); await c.clic("[data-act=respaldoSi]");
    await c.anotar("alquiler 1684190"); await c.anotar("zapatillas con crédito 80000");
    const vistas = [];
    for (let i = 0; i < 3; i++) {
      vistas.push(await c.ev(`(() => { const q = (x) => document.querySelector(".tecard " + x), d = q("svg").getBoundingClientRect(), h = q(".ht").getBoundingClientRect(), n = q(".big"), t = document.querySelector(".tecard").getBoundingClientRect();
        return { que: q(".sub").innerText, dibujo: Math.round(d.width), bien: d.right <= h.left && h.right <= t.right && t.right - h.right < 30 && n.scrollWidth <= n.clientWidth + 1 && [...document.querySelectorAll(".tecard .ht .sub, .tecard .dato")].every((e) => e.scrollWidth <= e.clientWidth + 1) }; })()`));
      await c.clic("[data-act=plataSig]"); await esperar(80);
    }
    assert.deepEqual(vistas.map((v) => v.que).sort(), ["Pesos", "Te queda", "USDT"]);
    // (Con la letra agrandada, un número de más de 10 letras va solo, sin dibujo: no entran los dos.)
    const anchos = vistas.map((v) => v.dibujo).filter((x) => !letra || x), igual = Math.min(...anchos) >= minimo && Math.max(...anchos) - Math.min(...anchos) <= 8, detalle = ancho + letra + ": " + JSON.stringify(vistas);
    assert.ok(!anchos.length || igual, detalle);
    assert.ok(vistas.every((v) => v.bien), detalle);
    // Con millones, el número entero sigue adentro de la tarjeta.
    await c.anotar("cobré 5000000"); await c.hasta(`/^\\$5\\.\\d{3}\\.\\d{3}$/.test(document.querySelector(".tecard .big").innerText) || (document.querySelector("[data-act=plataSig]").click(), false)`);
    assert.ok(await c.ev(`(() => { const n = document.querySelector(".tecard .big"), r = document.createRange(); r.selectNodeContents(n); return n.scrollWidth <= n.clientWidth + 1 && r.getBoundingClientRect().right <= document.querySelector(".tecard").getBoundingClientRect().right - 8 && r.getBoundingClientRect().left >= document.querySelector(".tecard svg").getBoundingClientRect().right - 1; })()`), "el número con millones, " + ancho + letra);
    await c.cerrar();
  }
});
