/* Showroom 3D de lotizaciones y condominios (Proyectos AVN).
   Todo en coordenadas locales en metros: x = este, y = norte.
   Se usa en el navegador (conversión del DXF y del KMZ) y en el servidor (validación). */

import type { DxfAnalisis } from './catastro';
import { normalizeLt, normalizeMz } from './catastro';

export type XY = [number, number];
export type EstadoLote = 'disponible' | 'separado' | 'vendido' | 'no_disponible';

export const ESTADOS: { value: EstadoLote; label: string; color: string }[] = [
  { value: 'disponible', label: 'Disponible', color: '#2f9e62' },
  { value: 'separado', label: 'Separado', color: '#d9962b' },
  { value: 'vendido', label: 'Vendido', color: '#c4473f' },
  { value: 'no_disponible', label: 'No disponible', color: '#9a9da3' },
];
export const ESTADO_META = Object.fromEntries(ESTADOS.map((e) => [e.value, e])) as Record<EstadoLote, (typeof ESTADOS)[number]>;

export interface ShowroomLote {
  id: string;          // "A-1"
  mz: string;          // "A"
  lt: string;          // "1"
  poly: XY[];
  area: number;        // m²
  perimetro: number;   // ml
  frente: number;      // m (lado menor del rectángulo que lo contiene)
  fondo: number;       // m (lado mayor)
  precio?: number | null;
  estado: EstadoLote;
  nota?: string;       // interna: nunca se muestra en la web pública
}

export interface ShowroomGeo {
  perimetro?: XY[];
  vias: XY[][];
  verdes: XY[][];
  estacionamientos: XY[][];
  otros: XY[][];
  manzanas: { mz: string; poly: XY[] }[];
}

export type DireccionPendiente = 0 | 45 | 90 | 135 | 180 | 225 | 270 | 315; // grados desde el norte, sentido horario

export interface ShowroomTerreno {
  modo: 'plano' | 'pendiente' | 'puntos';
  // modo pendiente: el terreno sube "desnivel" metros hacia "direccion",
  // entre "inicio" y "fin" (0 = borde de abajo del terreno, 1 = borde de arriba)
  desnivel?: number;
  direccion?: DireccionPendiente;
  inicio?: number;
  fin?: number;
  // modo puntos: alturas medidas (Google Earth o topografía), ya en coordenadas locales
  puntos?: [number, number, number][];
  fuente?: string;
}

export interface Showroom {
  slug: string;
  nombre: string;
  ubicacion?: string;
  descripcion?: string;
  moneda: 'PEN' | 'USD';
  whatsapp?: string;
  lotes: ShowroomLote[];
  geo: ShowroomGeo;
  terreno: ShowroomTerreno;
  // si el DXF venía en UTM, se guarda el origen para poder alinear alturas de Google Earth
  origenUtm?: { e: number; n: number; zona: number } | null;
  actualizado?: string;
}

/* ───────────────────────── Geometría ───────────────────────── */

export function areaPoligono(p: XY[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function perimetroPoligono(p: XY[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    s += Math.hypot(x2 - x1, y2 - y1);
  }
  return s;
}

export function centroide(p: XY[]): XY {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    const f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const n = p.length;
    return [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

export function puntoEnPoligono([x, y]: XY, p: XY[]): boolean {
  let dentro = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

/** Frente y fondo: lados del rectángulo de área mínima que contiene al lote */
export function frenteFondo(p: XY[]): { frente: number; fondo: number } {
  let mejor = { area: Infinity, a: 0, b: 0 };
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1e-6) continue;
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [x, y] of p) {
      const u = x * ux + y * uy;
      const v = -x * uy + y * ux;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u);
      minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const a = maxU - minU, b = maxV - minV;
    if (a * b < mejor.area) mejor = { area: a * b, a, b };
  }
  return { frente: Math.min(mejor.a, mejor.b), fondo: Math.max(mejor.a, mejor.b) };
}

export function limites(puntos: XY[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of puntos) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ───────────────────────── DXF → showroom ───────────────────────── */

export interface CapasShowroom {
  lotes: string;
  numeros: string;
  manzanas: string;
  etiquetasMz: string;
  perimetro: string;
  vias: string;
  verdes: string;
  estacionamientos: string;
  otros: string;
}

function capa(a: DxfAnalisis, patrones: RegExp[]): string {
  for (const re of patrones) {
    const hit = a.layers.filter((l) => re.test(l.name) && l.polys > 0).sort((x, y) => y.polys - x.polys)[0];
    if (hit) return hit.name;
  }
  return '';
}

export function capasSugeridas(a: DxfAnalisis): CapasShowroom {
  return {
    lotes: a.sugerido.lotes,
    numeros: a.sugerido.numeros || a.sugerido.lotes,
    manzanas: a.sugerido.manzanas,
    etiquetasMz: a.sugerido.etiquetasMz || a.sugerido.manzanas,
    perimetro: capa(a, [/PERIMETRO/i, /LINDERO/i, /MATRIZ/i, /POLIGONAL/i]),
    vias: capa(a, [/^VIAS?$/i, /CALLE/i, /PISTA/i, /CIRCULACION/i, /VIA/i]),
    verdes: capa(a, [/VERDE/i, /JARDIN/i, /PARQUE/i]),
    estacionamientos: capa(a, [/ESTACION/i, /PARKING/i, /COCHERA/i]),
    otros: capa(a, [/RESIDUO/i, /EQUIPAMIENTO/i, /OTROS/i, /COMUNAL/i]),
  };
}

export function convertirDxfShowroom(
  a: DxfAnalisis,
  c: CapasShowroom,
  anteriores: ShowroomLote[] = []
): { lotes: ShowroomLote[]; geo: ShowroomGeo; origenUtm: { e: number; n: number } | null; avisos: string[] } {
  const avisos: string[] = [];
  const de = (layer: string) => (layer ? a.polys.filter((p) => p.layer === layer).map((p) => p.pts as XY[]) : []);

  // Manzanas con su nombre
  const mzTextos = a.texts.filter((t) => t.layer === c.etiquetasMz && t.text);
  const manzanasRaw = de(c.manzanas)
    .map((pts) => {
      const t = mzTextos.find((tt) => puntoEnPoligono(tt.p as XY, pts));
      return { pts, mz: t ? normalizeMz(t.text) : '', area: areaPoligono(pts) };
    })
    .filter((m) => m.mz)
    .sort((x, y) => x.area - y.area);

  // Lotes: polígono + número dentro + manzana
  const numeros = a.texts.filter((t) => t.layer === c.numeros && /^\s*[0-9]{1,4}[A-Za-z]?\s*$/.test(t.text));
  const brutos: { pts: XY[]; mz: string; lt: string }[] = [];
  let sinNumero = 0, sinManzana = 0;
  for (const pts of de(c.lotes)) {
    if (areaPoligono(pts) < 5) continue;
    const num = numeros.find((t) => puntoEnPoligono(t.p as XY, pts));
    if (!num) { sinNumero++; continue; }
    const centro = centroide(pts);
    const q = puntoEnPoligono(centro, pts) ? centro : (num.p as XY);
    const mz = manzanasRaw.find((m) => puntoEnPoligono(q, m.pts));
    if (!mz && manzanasRaw.length) { sinManzana++; continue; }
    brutos.push({ pts, mz: mz ? mz.mz : 'A', lt: normalizeLt(num.text) });
  }
  if (sinNumero) avisos.push(`${sinNumero} polígonos de la capa de lotes no tienen número dentro y se omitieron.`);
  if (sinManzana) avisos.push(`${sinManzana} lotes quedaron fuera de toda manzana y se omitieron.`);
  if (!manzanasRaw.length) avisos.push('No se encontraron manzanas con nombre: todos los lotes quedaron en la manzana "A".');
  if (!brutos.length) throw new Error('No se reconoció ningún lote. Revisa la capa de lotes y la de números.');

  // Coordenadas locales: si el plano está en UTM se resta el origen (las coordenadas grandes pierden precisión en 3D)
  const todos = brutos.flatMap((b) => b.pts);
  const lim = limites(todos);
  const esUtm = a.pareceUtm;
  const ox = Math.floor(lim.minX), oy = Math.floor(lim.minY);
  const tf = (p: XY): XY => [r2(p[0] - ox), r2(p[1] - oy)];

  const previos = new Map(anteriores.map((l) => [l.id, l]));
  const vistos = new Set<string>();
  const lotes: ShowroomLote[] = [];
  for (const b of brutos) {
    const id = `${b.mz}-${b.lt}`;
    if (vistos.has(id)) { avisos.push(`El lote ${id} está repetido: se dejó uno solo.`); continue; }
    vistos.add(id);
    const poly = b.pts.map(tf);
    const { frente, fondo } = frenteFondo(poly);
    const prev = previos.get(id);
    lotes.push({
      id, mz: b.mz, lt: b.lt, poly,
      area: r2(areaPoligono(poly)),
      perimetro: r2(perimetroPoligono(poly)),
      frente: r2(frente), fondo: r2(fondo),
      precio: prev?.precio ?? null,
      estado: prev?.estado ?? 'disponible',
      nota: prev?.nota ?? '',
    });
  }
  lotes.sort((x, y) => x.mz.localeCompare(y.mz, 'es', { numeric: true }) || x.lt.localeCompare(y.lt, 'es', { numeric: true }));

  const perim = de(c.perimetro).sort((x, y) => areaPoligono(y) - areaPoligono(x))[0];
  const geo: ShowroomGeo = {
    perimetro: perim ? perim.map(tf) : undefined,
    vias: de(c.vias).map((p) => p.map(tf)),
    verdes: de(c.verdes).map((p) => p.map(tf)),
    estacionamientos: de(c.estacionamientos).map((p) => p.map(tf)),
    otros: de(c.otros).map((p) => p.map(tf)),
    manzanas: manzanasRaw.map((m) => ({ mz: m.mz, poly: m.pts.map(tf) })),
  };
  return { lotes, geo, origenUtm: esUtm ? { e: ox, n: oy } : null, avisos };
}

/* ───────────────────────── Terreno ───────────────────────── */

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Devuelve la función de altura h(x, y) del terreno (en metros, 0 = parte más baja). */
export function funcionAltura(t: ShowroomTerreno | undefined, ext: { minX: number; minY: number; maxX: number; maxY: number }): (x: number, y: number) => number {
  if (!t || t.modo === 'plano') return () => 0;

  if (t.modo === 'pendiente') {
    const des = Math.max(0, Math.min(60, Number(t.desnivel) || 0));
    if (!des) return () => 0;
    const ang = ((Number(t.direccion) || 0) * Math.PI) / 180;
    const dx = Math.sin(ang), dy = Math.cos(ang); // hacia dónde sube
    const esquinas: XY[] = [[ext.minX, ext.minY], [ext.maxX, ext.minY], [ext.minX, ext.maxY], [ext.maxX, ext.maxY]];
    const proy = esquinas.map(([x, y]) => x * dx + y * dy);
    const pMin = Math.min(...proy), pMax = Math.max(...proy);
    const ini = Math.max(0, Math.min(1, t.inicio ?? 0.35));
    const fin = Math.max(ini + 0.05, Math.min(1, t.fin ?? 1));
    return (x, y) => {
      const u = ((x * dx + y * dy) - pMin) / Math.max(1e-6, pMax - pMin);
      return des * smooth((u - ini) / (fin - ini));
    };
  }

  // Puntos medidos: interpolación por distancia inversa (suave y sin picos raros)
  const pts = (t.puntos || []).filter((p) => p.every(Number.isFinite));
  if (pts.length === 0) return () => 0;
  const zMin = Math.min(...pts.map((p) => p[2]));
  const rel = pts.map(([x, y, z]) => [x, y, z - zMin] as const);
  return (x, y) => {
    let num = 0, den = 0;
    for (const [px, py, pz] of rel) {
      const d2 = (x - px) ** 2 + (y - py) ** 2;
      if (d2 < 0.01) return pz;
      const w = 1 / (d2 * Math.sqrt(d2)); // potencia 3: respeta mejor cada punto medido
      num += w * pz; den += w;
    }
    return num / den;
  };
}

/* ───────────────────────── Google Earth (KMZ / KML) ───────────────────────── */

async function descomprimirKmz(buf: ArrayBuffer): Promise<string> {
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let i = 0;
  while (i + 30 <= bytes.length && v.getUint32(i, true) === 0x04034b50) {
    const metodo = v.getUint16(i + 8, true);
    let comp = v.getUint32(i + 18, true);
    const nLen = v.getUint16(i + 26, true);
    const xLen = v.getUint16(i + 28, true);
    const nombre = new TextDecoder().decode(bytes.subarray(i + 30, i + 30 + nLen));
    const ini = i + 30 + nLen + xLen;
    if (comp === 0) {
      // tamaño en el descriptor final (bit 3): buscar en el directorio central
      const cd = buscarEnDirectorio(v, bytes, nombre);
      if (cd) comp = cd;
    }
    const datos = bytes.subarray(ini, ini + comp);
    if (/\.kml$/i.test(nombre)) {
      if (metodo === 0) return new TextDecoder().decode(datos);
      if (metodo === 8) {
        const ds = new DecompressionStream('deflate-raw');
        const salida = new Blob([datos]).stream().pipeThrough(ds);
        return await new Response(salida).text();
      }
      throw new Error('Formato de compresión del KMZ no compatible.');
    }
    i = ini + comp;
  }
  throw new Error('El KMZ no contiene un archivo KML.');
}

function buscarEnDirectorio(v: DataView, bytes: Uint8Array, nombre: string): number | null {
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (v.getUint32(i, true) !== 0x06054b50) continue;
    let p = v.getUint32(i + 16, true);
    const n = v.getUint16(i + 10, true);
    for (let k = 0; k < n && p + 46 <= bytes.length; k++) {
      const comp = v.getUint32(p + 20, true);
      const nLen = v.getUint16(p + 28, true), xLen = v.getUint16(p + 30, true), cLen = v.getUint16(p + 32, true);
      const nm = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nLen));
      if (nm === nombre) return comp;
      p += 46 + nLen + xLen + cLen;
    }
    return null;
  }
  return null;
}

/** lat/lng (WGS84) → UTM (metros). Zona automática si no se indica. */
export function latLngToUtm(lat: number, lng: number, zona?: number): { e: number; n: number; zona: number } {
  const z = zona || Math.floor((lng + 180) / 6) + 1;
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const phi = (lat * Math.PI) / 180;
  const lam0 = (((z - 1) * 6 - 180 + 3) * Math.PI) / 180;
  const lam = (lng * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = ep2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (lam - lam0);
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi
    - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi)
    - ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const e = k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120) + 500000;
  let n = k0 * (M + N * Math.tan(phi) * (A * A / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));
  if (lat < 0) n += 10000000;
  return { e, n, zona: z };
}

export interface AlturasGoogleEarth {
  puntos: { e: number; n: number; z: number }[]; // UTM + altura (m s. n. m.)
  contorno: { e: number; n: number }[] | null;   // polígono del terreno, si lo dibujaron
  zona: number;
}

/** Lee las marcas de posición de Google Earth. La altura sale del nombre ("812" o "Elev 812 m") o de la coordenada. */
export async function leerAlturasGoogleEarth(file: File): Promise<AlturasGoogleEarth> {
  const buf = await file.arrayBuffer();
  const esKmz = new Uint8Array(buf.slice(0, 2))[0] === 0x50;
  const kml = esKmz ? await descomprimirKmz(buf) : new TextDecoder().decode(buf);
  const doc = new DOMParser().parseFromString(kml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('El archivo de Google Earth está dañado.');

  const crudos: { lat: number; lng: number; z: number }[] = [];
  let contornoLL: { lat: number; lng: number }[] | null = null;
  for (const pm of Array.from(doc.getElementsByTagName('Placemark'))) {
    const nombre = pm.getElementsByTagName('name')[0]?.textContent || '';
    const desc = pm.getElementsByTagName('description')[0]?.textContent || '';
    const punto = pm.getElementsByTagName('Point')[0];
    const poligono = pm.getElementsByTagName('Polygon')[0] || pm.getElementsByTagName('LineString')[0];
    if (punto) {
      const [lng, lat, alt] = (punto.getElementsByTagName('coordinates')[0]?.textContent || '').trim().split(',').map(Number);
      const m = (nombre + ' ' + desc).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
      const z = m ? Number(m[0]) : alt;
      if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(z) && z !== 0) crudos.push({ lat, lng, z });
    } else if (poligono && !contornoLL) {
      const txt = poligono.getElementsByTagName('coordinates')[0]?.textContent || '';
      const pts = txt.trim().split(/\s+/).map((s) => s.split(',').map(Number)).filter((p) => p.length >= 2 && p.every(Number.isFinite));
      if (pts.length >= 3) contornoLL = pts.map(([lng, lat]) => ({ lat, lng }));
    }
  }
  if (crudos.length < 3) throw new Error('No se encontraron al menos 3 puntos con altura. Escribe la altura en el nombre de cada marca (ej. 812).');
  const zona = latLngToUtm(crudos[0].lat, crudos[0].lng).zona;
  return {
    puntos: crudos.map((p) => ({ ...latLngToUtm(p.lat, p.lng, zona), z: p.z })),
    contorno: contornoLL ? contornoLL.map((p) => latLngToUtm(p.lat, p.lng, zona)) : null,
    zona,
  };
}

/**
 * Pasa las alturas de Google Earth a las coordenadas del plano.
 * - Si el plano está en UTM: se usan sus coordenadas reales.
 * - Si no: se hace coincidir el centro del contorno dibujado en Google Earth (o de los puntos)
 *   con el centro del terreno del plano, y se aplica el giro indicado (grados).
 */
export function alturasAlPlano(
  ge: AlturasGoogleEarth,
  showroom: Pick<Showroom, 'origenUtm' | 'lotes' | 'geo'>,
  giro = 0,
  mover: XY = [0, 0]
): [number, number, number][] {
  if (showroom.origenUtm) {
    const { e, n } = showroom.origenUtm;
    return ge.puntos.map((p) => [r2(p.e - e + mover[0]), r2(p.n - n + mover[1]), r2(p.z)]);
  }
  const ref = ge.contorno && ge.contorno.length >= 3 ? ge.contorno.map((p) => [p.e, p.n] as XY) : ge.puntos.map((p) => [p.e, p.n] as XY);
  const cGE = ge.contorno && ge.contorno.length >= 3 ? centroide(ref) : (() => { const l = limites(ref); return [(l.minX + l.maxX) / 2, (l.minY + l.maxY) / 2] as XY; })();
  const base = showroom.geo.perimetro && showroom.geo.perimetro.length >= 3 ? showroom.geo.perimetro : showroom.lotes.flatMap((l) => l.poly);
  const cPlano = showroom.geo.perimetro ? centroide(base) : (() => { const l = limites(base); return [(l.minX + l.maxX) / 2, (l.minY + l.maxY) / 2] as XY; })();
  const a = (giro * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return ge.puntos.map((p) => {
    const dx = p.e - cGE[0], dy = p.n - cGE[1];
    return [r2(cPlano[0] + dx * cos - dy * sin + mover[0]), r2(cPlano[1] + dx * sin + dy * cos + mover[1]), r2(p.z)];
  });
}

/* ───────────────────────── Utilidades ───────────────────────── */

export function slugify(s: string): string {
  return (s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'proyecto';
}

export function formatoPrecio(n: number | null | undefined, moneda: Showroom['moneda']): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return 'Consultar';
  const s = moneda === 'USD' ? 'US$' : 'S/';
  return `${s} ${n.toLocaleString('es-PE', { maximumFractionDigits: 0 })}`;
}

export function extensionShowroom(s: Pick<Showroom, 'lotes' | 'geo'>) {
  const pts: XY[] = [...s.lotes.flatMap((l) => l.poly), ...(s.geo.perimetro || []), ...s.geo.vias.flat()];
  return limites(pts);
}

/* ───────────────────────── Validación (servidor) ───────────────────────── */

const num = (v: unknown, min = -1e7, max = 1e7) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const poly = (v: unknown, maxPts = 4000): XY[] | null => {
  if (!Array.isArray(v) || v.length < 3 || v.length > maxPts) return null;
  const out: XY[] = [];
  for (const p of v) {
    const x = num(Array.isArray(p) ? p[0] : null), y = num(Array.isArray(p) ? p[1] : null);
    if (x == null || y == null) return null;
    out.push([x, y]);
  }
  return out;
};
const polys = (v: unknown, max = 3000) => (Array.isArray(v) ? v.slice(0, max).map((p) => poly(p)).filter((p): p is XY[] => !!p) : []);
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function limpiarShowroom(raw: any): Showroom | null {
  if (!raw || typeof raw !== 'object') return null;
  const slug = slugify(txt(raw.slug, 80));
  const nombre = txt(raw.nombre, 120);
  if (!slug || !nombre || !Array.isArray(raw.lotes) || raw.lotes.length === 0 || raw.lotes.length > 3000) return null;
  const lotes: ShowroomLote[] = [];
  for (const l of raw.lotes) {
    const p = poly(l?.poly, 400);
    if (!p) continue;
    const estado: EstadoLote = ESTADOS.some((e) => e.value === l?.estado) ? l.estado : 'disponible';
    const mz = txt(l?.mz, 12) || 'A', lt = txt(l?.lt, 12) || '0';
    const ff = frenteFondo(p);
    lotes.push({
      id: `${mz}-${lt}`, mz, lt, poly: p,
      area: r2(areaPoligono(p)), perimetro: r2(perimetroPoligono(p)),
      frente: r2(ff.frente), fondo: r2(ff.fondo),
      precio: num(l?.precio, 0, 1e9),
      estado,
      nota: txt(l?.nota, 300),
    });
  }
  if (!lotes.length) return null;
  const g = raw.geo || {};
  const t = raw.terreno || {};
  const modo = t.modo === 'pendiente' || t.modo === 'puntos' ? t.modo : 'plano';
  const terreno: ShowroomTerreno = { modo };
  if (modo === 'pendiente') {
    terreno.desnivel = num(t.desnivel, 0, 60) ?? 0;
    terreno.direccion = ([0, 45, 90, 135, 180, 225, 270, 315].includes(Number(t.direccion)) ? Number(t.direccion) : 0) as DireccionPendiente;
    terreno.inicio = num(t.inicio, 0, 1) ?? 0.35;
    terreno.fin = num(t.fin, 0, 1) ?? 1;
  } else if (modo === 'puntos') {
    terreno.puntos = (Array.isArray(t.puntos) ? t.puntos : [])
      .slice(0, 5000)
      .map((p: unknown) => (Array.isArray(p) ? [num(p[0]), num(p[1]), num(p[2], -500, 7000)] : null))
      .filter((p: unknown): p is [number, number, number] => Array.isArray(p) && p.every((v) => v != null));
    terreno.fuente = txt(t.fuente, 80);
    if (!terreno.puntos!.length) terreno.modo = 'plano';
  }
  const o = raw.origenUtm;
  return {
    slug, nombre,
    ubicacion: txt(raw.ubicacion, 160),
    descripcion: txt(raw.descripcion, 1200),
    moneda: raw.moneda === 'USD' ? 'USD' : 'PEN',
    whatsapp: txt(raw.whatsapp, 20).replace(/[^\d]/g, ''),
    lotes,
    geo: {
      perimetro: poly(g.perimetro) || undefined,
      vias: polys(g.vias), verdes: polys(g.verdes), estacionamientos: polys(g.estacionamientos), otros: polys(g.otros),
      manzanas: Array.isArray(g.manzanas)
        ? g.manzanas.map((m: any) => ({ mz: txt(m?.mz, 12), poly: poly(m?.poly) })).filter((m: any) => m.mz && m.poly)
        : [],
    },
    terreno,
    origenUtm: o && num(o.e) != null && num(o.n) != null ? { e: Number(o.e), n: Number(o.n), zona: num(o.zona, 1, 60) ?? 18 } : null,
    actualizado: new Date().toISOString(),
  };
}

/** Versión pública: sin notas internas */
export function showroomPublico(s: Showroom): Showroom {
  return { ...s, lotes: s.lotes.map(({ nota: _nota, ...l }) => l) };
}
