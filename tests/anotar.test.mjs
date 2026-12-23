import { test } from "node:test";
import assert from "node:assert/strict";
import { leerTexto, leerSinMonto, leerVarios, quedoSinCategoria, claveDe } from "../src/logic/anotar.js";
import { categoriasIniciales } from "../src/logic/categorias.js";
import { migrar, VERSION } from "../src/logic/migraciones.js";
import { leerMonto } from "../src/logic/dinero.js";
import { leerCambio, leerCambioYResto } from "../src/logic/anotar.js";
import { primeraCuota } from "../src/logic/cuotas.js";
import { aparato, mandarComentario } from "../src/logic/buzon.js";
import { queNavegador, linkAChrome, safariNuevo } from "../src/logic/instalar.js";
import { pasarATexto, formatoDeAudio } from "../src/logic/voz.js";

const monto = (t) => leerTexto(t).monto / 100;

test("lunfardo y formas de decir la plata", () => {
  const casos = { "10 lucas": 10000, "una luca pan": 1000, "dos lucas nafta": 2000, "media luca kiosco": 500, "luca y media cafe": 1500, "2 lucas y media taxi": 2500,
    "un palo alquiler": 1e6, "medio palo auto": 5e5, "palo y medio": 15e5, "dos palos alquiler": 2e6, "1,5 palos auto": 15e5, "1.5 lucas": 1500, "3 gambas chicle": 300,
    "500 mangos pan": 500, "quinientos pesos pan": 500, "dos mil quinientos cafe": 2500, "veinte mil super": 20000, "treinta y cinco mil gas": 35000, "2 mil 500 pan": 2500,
    "nafta 20k": 20000, "nafta 20mil": 20000, "alquiler 350 mil": 350000, "15,500 super": 15500, "$500 pan": 500, "3x2000 birra": 6000 };
  for (const [t, v] of Object.entries(casos)) assert.equal(monto(t), v, t);
});

test("no confunde palabras ni cantidades con el monto", () => {
  const r = leerTexto("1500 kiosco");
  assert.deepEqual([r.monto, r.detalle], [150000, "Kiosco"]);
  for (const [t, v, d] of [["2 pizzas 18000", 18000, "2 pizzas"], ["3 kg de pan 6000", 6000, "3 kg de pan"], ["24 cuotas tele 500000", 500000, "24 cuotas tele"], ["un alfajor 1500", 1500, "Un alfajor"], ["cuota 3/12 5000", 5000, "Cuota 3/12"], ["gasté 3000 en pizza", 3000, "Pizza"]]) {
    const x = leerTexto(t);
    assert.deepEqual([x.monto / 100, x.detalle, x.opciones], [v, d, undefined], t);
  }
});

test("dólares", () => {
  for (const t of ["US$ 100 hotel", "100 dolares hotel", "hotel 100 usd", "100 verdes hotel"]) {
    const r = leerTexto(t);
    assert.deepEqual([r.monto, r.moneda, r.detalle], [10000, "USD", "Hotel"], t);
  }
});

test("si de verdad no se puede saber, pregunta", () => {
  assert.deepEqual(leerTexto("nafta 20").opciones, [2000, 2000000]);
  assert.deepEqual(leerTexto("super 1500 verdu 2000").opciones, [150000, 200000, 350000]);
  assert.equal(leerTexto("taxi"), null);
  assert.deepEqual(leerSinMonto("taxi"), { tipo: "gasto", detalle: "Taxi", categoria: "transporte" });
});

test("categorías: palabra completa, lo más específico y vocabulario nuevo aunque la persona tenga las viejas", () => {
  const cat = (t) => leerTexto(t).categoria;
  const casos = { "barbería 12000": "ropa", "barrio 5000": "otros", "bar 5000": "salidas", "uber eats 8000": "comida", "uber 5000": "transporte", "agua mineral 1500": "super", "agua 9000": "servicios", "pan 500": "panaderia", "asado 30000": "carne", "colectivo 700": "transporte", "edenor 25000": "servicios", "veterinaria 8000": "mascotas", "facu 40000": "edu" };
  for (const [t, c] of Object.entries(casos)) assert.equal(cat(t), c, t);
  for (const [t, c] of Object.entries({ "aguinaldo 400 lucas": "sueldo", "changa 50000": "extra", "me regalaron 10000": "regalo_in" })) {
    assert.equal(leerTexto(t).tipo, "ingreso", t);
    assert.equal(cat(t), c, t);
  }
});

test("sin aclarar moneda, siempre son pesos", () => {
  for (const t of ["10 lucas birra", "10lucas birra", "15mil nafta", "15 mil nafta", "nafta 15000", "$500 pan"]) assert.equal(leerTexto(t).moneda, undefined, t);
  assert.equal(leerTexto("10lucas birra").monto, 1000000);
  assert.equal(leerTexto("15mil nafta").monto, 1500000);
  assert.equal(leerTexto("nafta 20 dolares").moneda, "USD");
});

test("tomar alcohol va a Salidas", () => {
  for (const t of ["10 lucas birra", "cerveza 8000", "un vino 12000", "fernet 15000", "whisky 30000", "tragos 20000", "bar 5000", "porron 3000", "gin tonic 9000"]) assert.equal(leerTexto(t).categoria, "salidas", t);
  assert.equal(leerTexto("pizza 15000").categoria, "comida");
});

test("quien ya usaba la app también pasa la birra a Salidas", () => {
  const cats = categoriasIniciales();
  cats.gasto.find((c) => c.id === "comida").claves.push("birra", "bar", "cerveza");
  cats.gasto.find((c) => c.id === "comida").claves.push("mi bodegon");
  cats.gasto.find((c) => c.id === "salidas").claves = cats.gasto.find((c) => c.id === "salidas").claves.filter((k) => !["birra", "bar", "cerveza"].includes(k));
  const d = migrar({ schemaVersion: 7, config: { categorias: cats }, movs: [] });
  assert.equal(d.schemaVersion, VERSION);
  const comida = d.config.categorias.gasto.find((c) => c.id === "comida").claves;
  assert.ok(!comida.includes("birra") && comida.includes("mi bodegon"));
  assert.equal(leerTexto("10 lucas birra", d.config.categorias).categoria, "salidas");
});

test("varios gastos de corrido se separan solos", () => {
  const ver = (t) => leerVarios(t).map((r) => [r.detalle, r.monto / 100, r.categoria]);
  const tres = [["Nafta", 15000, "auto"], ["Birra", 10000, "salidas"], ["Súper", 8000, "super"]];
  assert.deepEqual(ver("15 mil de nafta, 10 lucas de birra y 8 mil en el súper"), tres);
  assert.deepEqual(ver("Gasté 15.000 pesos de nafta. 10.000 pesos de birra. Y 8.000 pesos en el súper."), tres);
  assert.deepEqual(ver("nafta 15 mil, birra 10 lucas, súper 8 mil"), tres);
  assert.deepEqual(ver("Nafta 15 mil birra 10 lucas súper 8 mil"), tres);
  assert.deepEqual(ver("15 mil nafta 10 lucas birra 8 mil súper"), tres);
  assert.deepEqual(ver("quince mil de nafta, después diez lucas de birra y también ocho mil en el súper"), tres);
});

test("varios: lo que devolvió el audio de prueba", () => {
  const ver = (t) => leerVarios(t).map((r) => [r.detalle, r.monto / 100, r.categoria]);
  assert.deepEqual(ver("Gasté 20 lucas en el chino, después 5 mil de café y un palo de alquiler."), [["Chino", 20000, "super"], ["Café", 5000, "comida"], ["Alquiler", 1000000, "servicios"]]);
  assert.deepEqual(ver("Hoy pague 30 mil de luz. También 3 mil 500 en el kiosco."), [["Luz", 30000, "servicios"], ["Kiosco", 3500, "comida"]]);
});

test("varios: no corta lo que es un solo gasto", () => {
  const ver = (t) => leerVarios(t).map((r) => [r.detalle, r.monto / 100]);
  assert.deepEqual(ver("nafta 15 mil"), [["Nafta", 15000]]);
  assert.deepEqual(ver("treinta y cinco mil gas"), [["Gas", 35000]]);
  assert.deepEqual(ver("luca y media cafe"), [["Cafe", 1500]]);
  assert.deepEqual(ver("2 pizzas 18000"), [["2 pizzas", 18000]]);
  assert.deepEqual(ver("pan y leche 5000"), [["Pan y leche", 5000]]);
  assert.deepEqual(ver("2 cafes y una medialuna 5000"), [["2 cafes y una medialuna", 5000]]);
  assert.deepEqual(ver("15 mil nafta y aceite"), [["Nafta y aceite", 15000]]);
  assert.deepEqual(ver("15,500 super"), [["Super", 15500]]);
  assert.deepEqual(leerVarios("taxi"), []);
  assert.deepEqual(leerVarios("nafta 20"), []);
});

test("varios: moneda e ingresos en cada uno", () => {
  const r = leerVarios("hotel 100 dolares y 20 mil de nafta");
  assert.deepEqual(r.map((x) => [x.detalle, x.moneda]), [["Hotel", "USD"], ["Nafta", undefined]]);
  assert.deepEqual(leerVarios("cobré el sueldo 500 mil y 20 mil de nafta").map((x) => x.tipo), ["ingreso", "gasto"]);
});

test("se da cuenta si la plata entró o salió", () => {
  const tipo = (t) => leerTexto(t).tipo;
  for (const t of ["me pasaron 20 lucas", "Juan me pasó 20 mil", "me transfirió 15 mil mi hermana", "me entraron 50 lucas", "recibí 30 mil", "cobré 500 mil", "le cobré 10 lucas a Pedro", "me pagó 8 mil Ana", "me devolvieron 5 mil", "me regalaron 20 lucas", "vendí la bici 200 mil", "gané 40 lucas", "me dio 3 mil mi vieja", "me prestó 100 mil mi viejo", "me depositaron el sueldo 900 mil"]) assert.equal(tipo(t), "ingreso", t);
  for (const t of ["le pasé 10 lucas a Juan", "le pagué 8 mil a Ana", "le transferí 20 mil a mi hermana", "le presté 50 lucas a Pedro", "me cobró 20 mil el plomero", "me cobraron 5 mil de luz", "gasté 3 mil", "pagué 10 mil de gas", "compré un regalo 15 mil", "le devolví 5 mil a Ana", "dejé propina 2 mil", "nafta 15 mil", "me descontaron 4 mil"]) assert.equal(tipo(t), "gasto", t);
});

test("sumame y restame: órdenes directas", () => {
  const ver = (t) => { const r = leerTexto(t); return [r.tipo, r.monto / 100, r.detalle]; };
  assert.deepEqual(ver("sumame 10 lucas"), ["ingreso", 10000, ""]);
  assert.deepEqual(ver("Súmame 10 luquitas."), ["ingreso", 10000, ""]);
  assert.deepEqual(ver("sumá 5000"), ["ingreso", 5000, ""]);
  assert.deepEqual(ver("¡Súmame 10 lucitas!"), ["ingreso", 10000, ""]);
  assert.deepEqual(leerVarios("¡Súmame 10 lucitas!").map((r) => [r.tipo, r.monto / 100, r.detalle]), [["ingreso", 10000, ""]]);
  assert.deepEqual(ver("sumame 10 lucas del laburo"), ["ingreso", 10000, "Laburo"]);
  assert.deepEqual(ver("sumame 10 lucas de nafta"), ["gasto", 10000, "Nafta"]);
  assert.deepEqual(ver("Réstame 5 mil"), ["gasto", 5000, ""]);
  assert.deepEqual(ver("restá 5000"), ["gasto", 5000, ""]);
  assert.deepEqual(ver("sacame 3 lucas"), ["gasto", 3000, ""]);
  assert.deepEqual(ver("+5000"), ["ingreso", 5000, ""]);
  assert.deepEqual(leerVarios("Súmame 10 lucas y réstame 5 mil").map((r) => [r.tipo, r.monto / 100]), [["ingreso", 10000], ["gasto", 5000]]);
  assert.equal(leerTexto("sumame 10 lucas").categoria, "otros_in");
});

test("más formas de decirlo", () => {
  const ver = (t) => { const r = leerTexto(t); return [r.tipo, r.monto / 100, r.detalle]; };
  for (const [t, esperado] of [["anotame 10 lucas de nafta", ["gasto", 10000, "Nafta"]], ["poneme 3 lucas de café", ["gasto", 3000, "Café"]], ["agregá 2 mil de pan", ["gasto", 2000, "Pan"]], ["se me fueron 30 lucas en el súper", ["gasto", 30000, "Súper"]], ["garpé 10 lucas de luz", ["gasto", 10000, "Luz"]], ["me costó 15 mil el corte de pelo", ["gasto", 15000, "Corte de pelo"]],
    ["me cayeron 20 lucas", ["ingreso", 20000, "Me cayeron"]], ["me llegaron 40 lucas", ["ingreso", 40000, "Me llegaron"]], ["me acreditaron 20 lucas", ["ingreso", 20000, "Me acreditaron"]], ["me reintegraron 5 mil", ["ingreso", 5000, "Me reintegraron"]],
    ["más 10 lucas", ["ingreso", 10000, ""]], ["10 lucas más", ["ingreso", 10000, ""]], ["menos 10 lucas", ["gasto", 10000, ""]], ["10 lucas menos", ["gasto", 10000, ""]],
    ["me llegó la luz 20 mil", ["gasto", 20000, "Me llegó la luz"]]]) assert.deepEqual(ver(t), esperado, t);
  assert.deepEqual(leerVarios("más 10 lucas").map((r) => r.tipo), ["ingreso"]);
  assert.deepEqual(leerVarios("10 lucas de nafta más 5 mil de birra").map((r) => [r.detalle, r.tipo]), [["Nafta", "gasto"], ["Birra", "gasto"]]);
  assert.equal(leerTexto("me dieron 3 lucas de propina").categoria, "extra");
  assert.equal(leerTexto("me pagaron la changa 30 lucas").categoria, "extra");
});

test("cada plata que entra va a una categoría de ingreso", () => {
  const cat = (t) => leerTexto(t).categoria;
  assert.equal(cat("me depositaron el sueldo 900 mil"), "sueldo");
  assert.equal(cat("me pagaron 900 mil"), "otros_in");
  assert.equal(cat("Juan me pagó 8 mil"), "otros_in");
  assert.equal(cat("me regalaron 20 lucas"), "regalo_in");
  assert.equal(cat("hice una changa 50 lucas"), "extra");
});

test("varios: mezcla lo que entró con lo que salió", () => {
  const ver = (t) => leerVarios(t).map((r) => [r.tipo, r.monto / 100]);
  assert.deepEqual(ver("Me pasaron 20 lucas de Juan, gasté 15 mil de nafta y cobré 500 mil del sueldo"), [["ingreso", 20000], ["gasto", 15000], ["ingreso", 500000]]);
  assert.deepEqual(ver("Me pasaron 20 lucas de Juan y 10 lucas de Pedro"), [["ingreso", 20000], ["ingreso", 10000]]);
  assert.deepEqual(ver("Cobré 500 mil y 20 mil de nafta"), [["ingreso", 500000], ["gasto", 20000]]);
  assert.deepEqual(ver("Le pasé 10 lucas a Juan y Pedro me pasó 5 mil"), [["gasto", 10000], ["ingreso", 5000]]);
});

test("aprende lo que la persona corrige", () => {
  const r = leerTexto("Carnaval 5000");
  assert.ok(quedoSinCategoria(r));
  const a = { [claveDe("carnaval")]: "salidas" };
  const r2 = leerTexto("carnaval 8000", undefined, a);
  assert.equal(r2.categoria, "salidas");
  assert.ok(!quedoSinCategoria(r2));
});

test("los formularios también entienden palabras, sin romper lo de siempre", () => {
  assert.equal(leerMonto("20 mil"), 2000000);
  assert.equal(leerMonto("dos lucas"), 200000);
  assert.equal(leerMonto("70.000"), 7000000);
  assert.equal(leerMonto("abc"), null);
  assert.equal(leerMonto("nafta 200"), null);
});

test("primera cuota según el cierre y el vencimiento", () => {
  const t = { cierre: 25, vence: 5 };
  assert.deepEqual(primeraCuota("2026-11-10", t), { desde: "2026-12", dia: 5 });
  assert.deepEqual(primeraCuota("2026-11-28", t), { desde: "2027-01", dia: 5 });
  assert.deepEqual(primeraCuota("2026-11-10", { cierre: 5, vence: 20 }), { desde: "2026-12", dia: 20 });
  assert.equal(primeraCuota("2026-11-10", {}), null);
});

test("buzón: manda solo lo que hace falta", async () => {
  assert.equal(aparato("Mozilla (iPhone; CPU)"), "iPhone");
  let cuerpo;
  await mandarComentario({ tipo: "idea", texto: "  buena app ", nombre: "Ana", version: "datos 7", ua: "Android 14" }, async (u, o) => { cuerpo = JSON.parse(o.body); return { ok: true }; });
  assert.deepEqual(cuerpo, { tipo: "idea", texto: "buena app", nombre: "Ana", version: "datos 7", aparato: "Android" });
  await assert.rejects(mandarComentario({ texto: " " }, async () => ({ ok: true })));
  await assert.rejects(mandarComentario({ texto: "hola" }, async () => ({ ok: false, status: 429 })), /muchos/);
});

test("qué navegador es, para mostrar cómo instalar", () => {
  const A = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) ";
  assert.deepEqual(queNavegador(A + "Chrome/130.0 Mobile Safari/537.36"), { so: "android", interno: false, chrome: true, safari: false });
  assert.equal(queNavegador(A + "SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36").chrome, false);
  assert.equal(queNavegador(A + "Chrome/130.0 Mobile Safari/537.36", 5, true).chrome, false); // Brave se hace pasar por Chrome
  assert.equal(queNavegador("Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0").chrome, false);
  assert.equal(queNavegador(A + "Chrome/130.0 Mobile Safari/537.36 Instagram 300").interno, true);
  const I = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
  assert.deepEqual(queNavegador(I + "Version/18.0 Mobile/15E148 Safari/604.1"), { so: "iphone", interno: false, chrome: false, safari: true });
  assert.equal(queNavegador(I + "CriOS/130.0 Mobile/15E148 Safari/604.1").safari, false);
  assert.equal(queNavegador("Mozilla/5.0 (Windows NT 10.0) Chrome/130.0").so, "compu");
  assert.equal(safariNuevo(I + "Version/18.6 Mobile/15E148 Safari/604.1"), false);
  assert.equal(safariNuevo(I + "Version/26.0 Mobile/15E148 Safari/604.1"), true);
  assert.equal(safariNuevo(I + "CriOS/130.0 Mobile/15E148 Safari/604.1"), false);
  assert.ok(linkAChrome().startsWith("intent://miguita-app.pages.dev/#Intent;scheme=https;package=com.android.chrome;"));
});

test("el audio se manda una sola vez y los errores se explican", async () => {
  assert.equal(formatoDeAudio((f) => f === "audio/mp4"), "audio/mp4");
  assert.equal(formatoDeAudio(() => false), "");
  const audio = new Blob(["x"], { type: "audio/webm" });
  let llamadas = 0;
  assert.equal(await pasarATexto(audio, async (u, o) => { llamadas++; assert.ok(u.endsWith("/voz")); assert.equal(o.headers["Content-Type"], "audio/webm"); return { ok: true, status: 200, json: async () => ({ texto: " 15 mil nafta " }) }; }), "15 mil nafta");
  assert.equal(llamadas, 1);
  await assert.rejects(pasarATexto(audio, async () => ({ ok: false, status: 429 })), /muchos audios/);
  await assert.rejects(pasarATexto(audio, async () => ({ ok: false, status: 503 })), /No pude escuchar/);
  await assert.rejects(pasarATexto(audio, async () => { throw new Error("red"); }), /internet/);
});

test("cambiar dólares o USDT a pesos no es un gasto", () => {
  const si = { "cambié 100 usdt": ["usdt", 10000], "cambié 50 usdt a 75000": ["usdt", 5000, 7500000], "Cambie 50 usdt 75000": ["usdt", 5000, 7500000], "pasé 100 usdt a pesos": ["usdt", 10000], "vendí 100 dólares a 1500": ["usd", 10000, 150000],
    "hoy cambié 20,5 usdt por 35 lucas": ["usdt", 2050, 3500000], "vendí 100 usdt en belo": ["usdt", 10000], "pasé 30 usdc a pesos en belo": ["usdc", 3000] };
  for (const [t, [que, monto, pesos]] of Object.entries(si)) assert.deepEqual(leerCambio(t), { que, monto, ...(pesos && { pesos }) }, t);
  for (const t of ["pasé 100 usd a Juan", "le pasé 100 usdt a Juan", "cambié las cubiertas 80000", "pasé 5000 a Juan", "vendí la bici 100 usd", "vendí 100 usd de ropa", "cambié 100 usd a Juan", "20 usdt spotify", "compré 100 usdt", "pasé 100 usd", "nafta 20000", "pasé 50 usd a 2 amigos por la cena", "vendí 100 usd 2 remeras", "pasé 100 usd 5000 nafta", "vendí usdt 8000 pesos"]) assert.equal(leerCambio(t), null, t);
  assert.deepEqual(leerCambio("cambié usdt 150.50 a pesos"), { que: "usdt", monto: 15050 });
  // Con algo más en la misma frase: el cambio va por un lado y lo otro no se pierde.
  assert.deepEqual(leerCambioYResto("cambié 50 usdt a 75000 y gasté 20000 en nafta"), { cambio: { que: "usdt", monto: 5000, pesos: 7500000 }, resto: "gasté 20000 en nafta" });
  assert.deepEqual(leerCambioYResto("cambié 50 usdt a 75 mil, nafta 20 mil"), { cambio: { que: "usdt", monto: 5000, pesos: 7500000 }, resto: "nafta 20 mil" });
  assert.equal(leerCambioYResto("nafta 20 mil, birra 10 lucas y 8 mil de super"), null);
});

test("en pesos, un punto con uno o dos números después es de centavos: «1500.50» no son 150.050 (revisión del 21/12/2026)", () => {
  const casos = { "super 1500.50": 1500.5, "nafta 20000.50": 20000.5, "super 1500.5": 1500.5, "$350.25 pan": 350.25, "super 20.000.50": 20000.5, "super 1,500.50": 1500.5, "auto 1,500,000": 1500000,
    // Lo de siempre sigue igual.
    "super 1.500": 1500, "super 20.000": 20000, "auto 1.500.000": 1500000, "super 1.500,50": 1500.5, "super 1500,5": 1500.5, "15,500 super": 15500, "1.5 lucas pan": 1500, "nafta 1.5k": 1500, "super 1500.": 1500 };
  for (const [t, v] of Object.entries(casos)) assert.deepEqual([monto(t), leerVarios(t).length], [v, 1], t);
  // Un número chico con punto puede ser «un punto cinco lucas»: se pregunta.
  assert.deepEqual(leerTexto("nafta 1.5").opciones, [150, 150000]);
  assert.deepEqual(leerTexto("nafta 12.50").opciones, [1250, 1250000]);
  // En un campo, lo mismo, pero solo cuando no puede ser un número con puntos de miles a medio corregir.
  assert.deepEqual(["1500.50", "20000.5", "350.00", "350.0000", "1.500", "1.500.50"].map((x) => leerMonto(x)), [150050, 2000050, 3500000, 350000000, 150000, 15005000]);
});

test("«compré dólares 200000» son pesos, no doscientos mil dólares", () => {
  for (const t of ["compré dólares 200000", "compre dolares 200000", "compramos dólares 200.000"]) assert.deepEqual([leerTexto(t).monto, leerTexto(t).moneda], [20000000, undefined], t);
  assert.deepEqual([leerTexto("compré dólares 200").monto, leerTexto("compré dólares 200").moneda], [20000, "USD"], "doscientos dólares");
  assert.equal(leerTexto("usd 200000 casa").moneda, "USD");
  assert.equal(leerTexto("compré 15000 dólares").moneda, "USD");
});

test("«c/u» y «cada una»: se anota el total, con la cantidad que dice antes", () => {
  const leer = (t) => { const r = leerTexto(t); return [r.monto, r.moneda || "ARS", r.detalle]; };
  assert.deepEqual(leer("4 birras 2500 c/u"), [10000_00, "ARS", "4 birras"]);
  assert.deepEqual(leer("4 birras 2500 C/U"), [10000_00, "ARS", "4 birras"]);
  assert.deepEqual(leer("2 entradas a 15000 cada una"), [30000_00, "ARS", "2 entradas"]);
  assert.deepEqual(leer("dos entradas a $15.000 cada una"), [30000_00, "ARS", "Dos entradas"]);
  assert.deepEqual(leer("3 cervezas 5 usd c/u"), [15_00, "USD", "3 cervezas"]);
  assert.deepEqual(leer("3 cafés 4.50 usd cada uno"), [13_50, "USD", "3 cafés"]);
  assert.deepEqual(leer("10 alfajores 1,5 lucas c/u"), [15000_00, "ARS", "10 alfajores"]);
  // Sin una cantidad antes, es el precio y nada más. Y «2 lucas cada uno» son dos lucas, no una cantidad.
  assert.deepEqual(leer("birra 2500 c/u"), [2500_00, "ARS", "Birra"]);
  assert.deepEqual(leer("2 lucas cada uno"), [2000_00, "ARS", ""]);
  // «a cada uno» no es un precio por unidad: no se sabe cuántos eran.
  assert.equal(leerTexto("le di 5000 a cada uno").monto, 5000_00);
  // Lo que ya andaba sigue igual.
  assert.equal(leerTexto("3 x 2000 pan").monto, 6000_00);
  assert.equal(leerTexto("2 pizzas 18000").monto, 18000_00);
  // Con varios gastos, cada uno con su cuenta.
  assert.deepEqual(leerVarios("4 empanadas 1200 cada una y 2 cocas 2500 c/u").map((x) => [x.monto, x.detalle]), [[4800_00, "4 empanadas"], [5000_00, "2 cocas"]]);
});

test("otras monedas: euros, reales, pesos chilenos y uruguayos quedan en su moneda, para pasarlos a pesos", () => {
  const leer = (t) => { const r = leerTexto(t); return [r.monto, r.moneda || "ARS", r.detalle, r.tipo]; };
  for (const t of ["20 euros cena", "cena 20 euros", "cena 20 eur", "€20 cena", "20€ cena", "€ 20 cena", "cena 20 EUROS"]) assert.deepEqual(leer(t).slice(0, 3), [20_00, "EUR", "Cena"], t);
  assert.deepEqual(leer("100 reales caipirinha"), [100_00, "BRL", "Caipirinha", "gasto"]);
  assert.deepEqual(leer("R$ 100 caipirinha"), [100_00, "BRL", "Caipirinha", "gasto"]);
  assert.deepEqual(leer("5000 pesos chilenos empanadas"), [5000_00, "CLP", "Empanadas", "gasto"]);
  assert.deepEqual(leer("300 uruguayos chivito"), [300_00, "UYU", "Chivito", "gasto"]);
  assert.deepEqual(leer("4.99 eur spotify"), [4_99, "EUR", "Spotify", "gasto"], "con punto, como en dólares: son centavos");
  assert.deepEqual(leer("cobré 500 euros"), [500_00, "EUR", "", "ingreso"]);
  assert.deepEqual(leer("3 cervezas 5 euros c/u"), [15_00, "EUR", "3 cervezas", "gasto"]);
  assert.equal(leerTexto("20 euros cena").opciones, undefined, "dijo la moneda: no hay nada que preguntar");
  // Lo que no es otra moneda sigue en pesos: «real» en singular, la palabra lejos del número, o dentro de otra palabra.
  for (const t of ["camiseta del real 50000", "premios reales 2000", "eurocopa 5000", "super 1500", "5000 pesos", "entrada real madrid 80000"]) assert.equal(leerTexto(t).moneda, undefined, t);
  assert.equal(leerTexto("netflix 15.99 usd").moneda, "USD");
  assert.deepEqual(leerVarios("20 euros cena y 3000 taxi").map((x) => [x.monto, x.moneda || "ARS", x.detalle]), [[20_00, "EUR", "Cena"], [3000_00, "ARS", "Taxi"]]);
});

test("«usdt» y «usdc» no son lo mismo que «dólares»: queda anotado cuál se dijo, para saber de qué plata sale", () => {
  const en = (t) => { const r = leerTexto(t); return r && [r.moneda || "", r.en || "", r.monto]; };
  for (const t of ["15 usdt cena", "cena 15 usdt", "usdt 15 cena", "cena 15usdt", "15 USDT cena", "gasté 15 usdt en la cena", "cena 15 en usdt"]) assert.deepEqual(en(t), ["USD", "usdt", 1500], t);
  assert.deepEqual(en("uber 9.50 usdc"), ["USD", "usdc", 950]);
  // Dicho de cualquier otra forma son dólares, sin más.
  for (const t of ["15 dolares cena", "cena 15 usd", "cena u$s 15", "15 verdes cena", "cena 15 dls", "cena 15 en dólares"]) assert.deepEqual(en(t), ["USD", "", 1500], t);
  // En pesos o en otra moneda no hay nada que decir.
  for (const t of ["cena 15000", "cena 20 euros", "compré usdt 50000", "15 usdt pesos"]) assert.ok(!en(t)[1] || en(t)[0] === "USD", t);
  assert.deepEqual(en("compré usdt 50000"), ["", "", 5000000], "pesos que se pasaron a USDT: no son 50.000 USDT");
  assert.deepEqual(en("cena 20 euros"), ["EUR", "", 2000]);
  // En una lista de varios, cada uno con lo suyo.
  assert.deepEqual(leerVarios("15 usdt cena y 2000 de pan y 10 dolares taxi").map((x) => [x.moneda || "", x.en || ""]), [["USD", "usdt"], ["", ""], ["USD", ""]]);
  // Cobrar también: «me pagaron 500 usdt».
  const cobro = leerTexto("me pagaron 500 usdt");
  assert.deepEqual([cobro.tipo, cobro.moneda, cobro.en, cobro.monto], ["ingreso", "USD", "usdt", 50000]);
});

test("comprar o guardar una moneda no es gastarla: queda marcado para que no salga de la plata de esa moneda", () => {
  const es = (t) => !!leerTexto(t).deLaMoneda;
  // La moneda es lo que se compró o se guardó, no con qué se pagó.
  for (const t of ["compré 100 dólares", "compre 50 usdt", "compré 100 euros", "me compré 20 usdt", "compré dólares 100", "compré 100 dólares para el viaje", "compré 100 dólares a juan",
    "ahorré 100 dólares", "ahorré 100 dólares para el viaje", "guardé 100 dólares", "guardé 100 dólares en la caja", "deposité 200 usdt", "deposité 200 usdt en binance", "cargué 50 usdt", "junté 300 dólares", "hoy compré 100 reales", "compra de usdt 100", "compra de dólares 100", "compras de 50 euros", "ahorro de 100 dólares"])
    assert.equal(es(t), true, t);
  // Con algo comprado, o con otro verbo, es un gasto de verdad en esa moneda.
  for (const t of ["compré zapatillas 100 dólares", "compré 100 dólares de ropa", "cargué nafta 30 usdt", "deposité la seña 200 dólares", "gasté 100 dólares", "pagué 100 dólares", "cena 15 usdt",
    "le pasé 20 usdt a pedro", "retiré 100 usdt", "invertí 100 dólares", "100 dólares", "taxi 20 euros", "compra zapatillas 100 dólares", "compra de pan 100 dólares"])
    assert.equal(es(t), false, t);
  // En pesos no hay nada que marcar, y lo que entra tampoco.
  for (const t of ["compré 100", "ahorré 50000", "compré dólares 200000", "cobré 100 dólares", "me depositaron 200 usdt"]) assert.equal(es(t), false, t);
  // Sigue siendo lo mismo de siempre: un gasto en esa moneda, que la app pasa a pesos.
  const r = leerTexto("compré 100 dólares");
  assert.deepEqual([r.tipo, r.monto, r.moneda], ["gasto", 10000, "USD"]);
  assert.equal(leerVarios("compré 100 dólares y cena 15 usdt").map((x) => !!x.deLaMoneda).join(), "true,false");
});

test("cambiar euros, reales o pesos chilenos a pesos tampoco es un gasto ni un ingreso", () => {
  assert.deepEqual(leerCambio("vendí 100 euros"), { que: "EUR", monto: 10000 });
  assert.deepEqual(leerCambio("cambié 100 euros a pesos"), { que: "EUR", monto: 10000 });
  assert.deepEqual(leerCambio("cambie 100 euros a 170000"), { que: "EUR", monto: 10000, pesos: 17000000 });
  assert.deepEqual(leerCambio("pasé 50 reales a pesos"), { que: "BRL", monto: 5000 });
  assert.deepEqual(leerCambio("cambié 50000 pesos chilenos a 80000"), { que: "CLP", monto: 5000000, pesos: 8000000 });
  assert.deepEqual(leerCambioYResto("vendí 100 euros y gasté 2000 en kiosco"), { cambio: { que: "EUR", monto: 10000 }, resto: "gasté 2000 en kiosco" });
  // Pasarle plata a alguien o vender una cosa no es cambiar.
  for (const t of ["pasé 100 euros a juan", "vendí la bici 100 euros", "vendí 100 euros a 50 reales", "cena 20 euros"]) assert.equal(leerCambio(t), null, t);
  // Lo de siempre sigue igual.
  assert.deepEqual(leerCambio("vendí 100 usdt"), { que: "usdt", monto: 10000 });
  assert.deepEqual(leerCambio("pasé 100 dólares a pesos"), { que: "usd", monto: 10000 });
});
