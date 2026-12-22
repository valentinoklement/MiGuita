// Comprimir y descomprimir lo que viaja: los códigos de los grupos y las cajas cifradas de los grupos conectados y de «Usar en otro
// dispositivo». Es deflate sin cabecera («deflate-raw»), el mismo formato en todos lados.
//
// Dos cosas que solo se ven en un iPhone (Safari), y por las que Grupos y la conexión entre dispositivos no andaban ahí:
//   · Safari no deja recorrer un flujo con «for await»: se lee con getReader(), que anda en todos los navegadores.
//   · Los iPhone que no pasan de iOS 15 (y los de iOS 16 sin actualizar) no traen el compresor del navegador. Ahí se hace a mano:
//     se guarda sin comprimir, en bloques que cualquier otro dispositivo lee igual, y se lee con un descompresor propio (inflar).

async function porFlujo(u8, flujo, limite) {
  const lector = new Blob([u8]).stream().pipeThrough(flujo).getReader(), partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > limite) { lector.cancel().catch(() => {}); throw new Error("demasiado grande"); }
    partes.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}

// Deflate «guardado»: los mismos datos, partidos en bloques de hasta 65.535 con su largo adelante. No achica nada, pero es deflate válido.
export function sinComprimir(u8) {
  const n = Math.max(1, Math.ceil(u8.length / 65535)), out = new Uint8Array(u8.length + 5 * n);
  let o = 0;
  for (let i = 0; i < n; i++) {
    const p = u8.subarray(i * 65535, (i + 1) * 65535);
    out[o++] = i === n - 1 ? 1 : 0;
    out[o++] = p.length & 255; out[o++] = p.length >> 8;
    out[o++] = ~p.length & 255; out[o++] = (~p.length >> 8) & 255;
    out.set(p, o); o += p.length;
  }
  return out;
}

const LARGO_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LARGO_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDEN_LARGOS = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

// Descompresor de deflate (RFC 1951), para donde el navegador no trae uno. Lanza Error si los datos están rotos o pasan del límite.
export function inflar(src, limite = Infinity) {
  let pos = 0, guardados = 0, cuantos = 0; // lector de bits: lo que quedó del último byte leído
  const bits = (n) => {
    while (cuantos < n) { if (pos >= src.length) throw new Error("datos cortados"); guardados |= src[pos++] << cuantos; cuantos += 8; }
    const v = guardados & ((1 << n) - 1);
    guardados >>>= n; cuantos -= n;
    return v;
  };
  let out = new Uint8Array(Math.min(Math.max(1024, src.length * 4), 1 << 20)), n = 0;
  const lugar = (mas) => {
    if (n + mas > limite) throw new Error("demasiado grande");
    if (n + mas <= out.length) return;
    const nuevo = new Uint8Array(Math.max(out.length * 2, n + mas));
    nuevo.set(out.subarray(0, n)); out = nuevo;
  };
  // Los códigos de Huffman salen de cuántos bits tiene cada símbolo: se arma la tabla y se lee de a un bit.
  const tabla = (largos) => {
    const cuenta = new Uint16Array(16), simbolos = new Uint16Array(largos.length), inicio = new Uint16Array(16);
    for (const l of largos) cuenta[l]++;
    cuenta[0] = 0;
    for (let i = 1; i < 16; i++) inicio[i] = inicio[i - 1] + cuenta[i - 1];
    for (let s = 0; s < largos.length; s++) if (largos[s]) simbolos[inicio[largos[s]]++] = s;
    return { cuenta, simbolos };
  };
  const leer = (t) => {
    let codigo = 0, primero = 0, indice = 0;
    for (let l = 1; l < 16; l++) {
      codigo |= bits(1);
      const c = t.cuenta[l];
      if (codigo - c < primero) return t.simbolos[indice + (codigo - primero)];
      indice += c; primero = (primero + c) << 1; codigo <<= 1;
    }
    throw new Error("datos rotos");
  };
  let fijas = null;
  for (let ultimo = 0; !ultimo;) {
    ultimo = bits(1);
    const tipo = bits(2);
    if (tipo === 0) {
      // Guardado tal cual: lo que quedaba del byte se descarta, y vienen el largo y su complemento.
      guardados = 0; cuantos = 0;
      if (pos + 4 > src.length) throw new Error("datos cortados");
      const largo = src[pos] | (src[pos + 1] << 8), complemento = src[pos + 2] | (src[pos + 3] << 8);
      if ((largo ^ 0xFFFF) !== complemento) throw new Error("datos rotos");
      pos += 4;
      if (pos + largo > src.length) throw new Error("datos cortados");
      lugar(largo); out.set(src.subarray(pos, pos + largo), n); n += largo; pos += largo;
      continue;
    }
    let letras, distancias;
    if (tipo === 1) {
      if (!fijas) {
        const l = new Uint8Array(288);
        l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288);
        fijas = [tabla(l), tabla(new Uint8Array(30).fill(5))];
      }
      [letras, distancias] = fijas;
    } else if (tipo === 2) {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4;
      if (nl > 286 || nd > 30) throw new Error("datos rotos");
      const deLargos = new Uint8Array(19);
      for (let i = 0; i < nc; i++) deLargos[ORDEN_LARGOS[i]] = bits(3);
      const t = tabla(deLargos), largos = new Uint8Array(nl + nd);
      for (let i = 0; i < nl + nd;) {
        const s = leer(t);
        if (s < 16) { largos[i++] = s; continue; }
        let veces, valor = 0;
        if (s === 16) { if (!i) throw new Error("datos rotos"); valor = largos[i - 1]; veces = 3 + bits(2); }
        else veces = s === 17 ? 3 + bits(3) : 11 + bits(7);
        if (i + veces > nl + nd) throw new Error("datos rotos");
        while (veces--) largos[i++] = valor;
      }
      if (!largos[256]) throw new Error("datos rotos");
      letras = tabla(largos.subarray(0, nl)); distancias = tabla(largos.subarray(nl));
    } else throw new Error("datos rotos");
    for (;;) {
      const s = leer(letras);
      if (s === 256) break;
      if (s < 256) { lugar(1); out[n++] = s; continue; }
      if (s > 285) throw new Error("datos rotos");
      const largo = LARGO_BASE[s - 257] + bits(LARGO_EXTRA[s - 257]), d = leer(distancias);
      if (d > 29) throw new Error("datos rotos");
      const dist = DIST_BASE[d] + bits(DIST_EXTRA[d]);
      if (dist > n) throw new Error("datos rotos");
      lugar(largo);
      for (let i = 0; i < largo; i++, n++) out[n] = out[n - dist]; // de a uno: lo copiado puede pisarse con lo que se copia
    }
  }
  return out.slice(0, n);
}

export const comprimir = (u8) => (typeof CompressionStream === "undefined" ? Promise.resolve(sinComprimir(u8)) : porFlujo(u8, new CompressionStream("deflate-raw"), Infinity));
// limite: hasta cuántos bytes puede dar (lo que llega de afuera no puede llenar la memoria del celu).
export async function descomprimir(u8, limite = Infinity) {
  return typeof DecompressionStream === "undefined" ? inflar(u8, limite) : porFlujo(u8, new DecompressionStream("deflate-raw"), limite);
}
