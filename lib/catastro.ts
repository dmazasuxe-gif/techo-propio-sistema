/* Conversión de planos catastrales (DXF de AutoCAD) a un mapa interactivo.
   Se ejecuta en el navegador: el DXF nunca se sube completo al servidor,
   solo el resultado (lotes y manzanas en latitud/longitud). */

export type LatLng = [number, number]; // [lat, lng]

export interface CatastroLote {
  mz: string;           // manzana normalizada ("9", "6A")
  lt: string;           // lote normalizado ("15")
  poly: LatLng[];
  c: LatLng;            // centro del lote
  area?: number;        // m² calculados del polígono
}

export interface CatastroManzana {
  mz: string;
  poly: LatLng[];
  c: LatLng;
}

export interface CatastroEtiqueta {
  text: string;
  p: LatLng;
  rot?: number;
}

export interface CatastroGeo {
  version: 1;
  crs: 'utm' | 'local';
  utmZone?: number;
  bounds: [LatLng, LatLng];
  lotes: CatastroLote[];
  manzanas: CatastroManzana[];
  calles: CatastroEtiqueta[];
}

export interface PlanoCatastral {
  id: string;
  nombre: string;
  centro_poblado: string;
  distrito?: string | null;
  utm_zona?: number | null;
  resumen?: { lotes: number; manzanas: number } | null;
  geojson?: CatastroGeo;
  created_at?: string;
}

/* ───────────────────────── Normalización ───────────────────────── */

export function normalizeText(s: string | undefined | null): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** "Mz. 09", "MZ-9", "9" → "9";  "6-A", "6 a" → "6A" */
export function normalizeMz(s: string | undefined | null): string {
  // "MZ-A" → "A" (no confundir con la abreviatura "MZA"): se quita el prefijo más largo que deje algo
  const full = normalizeText(s);
  let t = full;
  for (const p of ['MANZANA', 'MZA', 'MZ', 'M']) {
    if (full.startsWith(p) && full.length > p.length) { t = full.slice(p.length); break; }
  }
  return t.replace(/^0+(?=\d)/, '');
}

/** "Lt. 015", "LOTE 15" → "15" */
export function normalizeLt(s: string | undefined | null): string {
  const t = normalizeText(s).replace(/^(LOTE|LT|L)/, '');
  return t.replace(/^0+(?=\d)/, '');
}

function bigrams(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}

/** ¿El centro poblado del beneficiario corresponde al del plano? (tolera errores de tipeo: SUCSHUYACU ≈ SHUCSHUYACU) */
export function sameCentroPoblado(a: string | undefined | null, b: string | undefined | null): boolean {
  const x = normalizeText(a);
  const y = normalizeText(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const bx = bigrams(x);
  const by = bigrams(y);
  if (!bx.length || !by.length) return false;
  const pool = [...by];
  let hits = 0;
  for (const g of bx) {
    const k = pool.indexOf(g);
    if (k >= 0) { hits++; pool.splice(k, 1); }
  }
  return (2 * hits) / (bx.length + by.length) >= 0.8;
}

/* ───────────────────────── Geometría ───────────────────────── */

type XY = [number, number];

function pointInPolygon(p: XY, poly: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function polygonArea(poly: XY[]): number {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return Math.abs(a / 2);
}

function centroid(poly: XY[]): XY {
  let x = 0, y = 0, a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    x += (poly[j][0] + poly[i][0]) * f;
    y += (poly[j][1] + poly[i][1]) * f;
    a += f;
  }
  if (Math.abs(a) < 1e-9) {
    const n = poly.length;
    return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
  }
  return [x / (3 * a), y / (3 * a)];
}

/** UTM (WGS84, hemisferio sur) → [lat, lng] */
export function utmToLatLng(E: number, N: number, zone: number): LatLng {
  const a = 6378137.0, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const x = E - 500000, y = N - 10000000;
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const p = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu)
    + ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu)
    + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu);
  const C = ep2 * Math.cos(p) ** 2, T = Math.tan(p) ** 2;
  const Nn = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  const R = (a * (1 - e2)) / (1 - e2 * Math.sin(p) ** 2) ** 1.5;
  const D = x / (Nn * k0);
  const lat = p - ((Nn * Math.tan(p)) / R) * (D ** 2 / 2 - ((5 + 3 * T + 10 * C - 4 * C ** 2 - 9 * ep2) * D ** 4) / 24);
  const lon = (D - ((1 + 2 * T + C) * D ** 3) / 6) / Math.cos(p);
  const r6 = (v: number) => Math.round(v * 1e7) / 1e7;
  return [r6((lat * 180) / Math.PI), r6((zone - 1) * 6 - 180 + 3 + (lon * 180) / Math.PI)];
}

/* ───────────────────────── Lectura del DXF ───────────────────────── */

interface RawPoly { layer: string; pts: XY[] }
interface RawText { layer: string; text: string; p: XY; rot?: number }

export interface DxfAnalisis {
  polys: RawPoly[];
  texts: RawText[];
  layers: { name: string; polys: number; texts: number }[];
  sugerido: { lotes: string; numeros: string; manzanas: string; etiquetasMz: string; calles: string };
  pareceUtm: boolean;
}

/** Lee el archivo con la codificación correcta (los DXF de AutoCAD suelen venir en Windows-1252) */
export async function leerArchivoDxf(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('�')) return utf8;
  return new TextDecoder('windows-1252').decode(buf);
}

function cleanMText(s: string): string {
  return s
    .replace(/\\P/g, ' ')
    .replace(/\\[A-Za-z][^;\\]*;/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickLayer(layers: DxfAnalisis['layers'], patterns: RegExp[], kind: 'polys' | 'texts'): string {
  for (const re of patterns) {
    const hit = layers.filter((l) => re.test(l.name) && l[kind] > 0).sort((a, b) => b[kind] - a[kind])[0];
    if (hit) return hit.name;
  }
  return '';
}

export async function analizarDxf(text: string): Promise<DxfAnalisis> {
  const { default: DxfParser } = await import('dxf-parser');
  const parser = new DxfParser();
  const dxf = parser.parseSync(text);
  if (!dxf || !Array.isArray(dxf.entities)) throw new Error('El archivo no es un DXF válido.');

  const polys: RawPoly[] = [];
  const texts: RawText[] = [];

  for (const e of dxf.entities as any[]) {
    const layer: string = e.layer || '0';
    if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && Array.isArray(e.vertices) && e.vertices.length >= 3) {
      const pts: XY[] = e.vertices.map((v: { x: number; y: number }) => [v.x, v.y]);
      const first = pts[0], last = pts[pts.length - 1];
      const closed = e.shape || e.closed || (Math.abs(first[0] - last[0]) < 1e-6 && Math.abs(first[1] - last[1]) < 1e-6);
      if (closed) {
        if (Math.abs(first[0] - last[0]) < 1e-6 && Math.abs(first[1] - last[1]) < 1e-6) pts.pop();
        if (pts.length >= 3) polys.push({ layer, pts });
      }
    } else if (e.type === 'TEXT' && typeof e.text === 'string') {
      const pt = e.startPoint || e.position;
      if (pt) texts.push({ layer, text: e.text.trim(), p: [pt.x, pt.y], rot: e.rotation });
    } else if (e.type === 'MTEXT' && typeof e.text === 'string' && e.position) {
      texts.push({ layer, text: cleanMText(e.text), p: [e.position.x, e.position.y], rot: e.rotation });
    }
  }

  const map = new Map<string, { name: string; polys: number; texts: number }>();
  for (const p of polys) {
    const l = map.get(p.layer) || { name: p.layer, polys: 0, texts: 0 };
    l.polys++; map.set(p.layer, l);
  }
  for (const t of texts) {
    const l = map.get(t.layer) || { name: t.layer, polys: 0, texts: 0 };
    l.texts++; map.set(t.layer, l);
  }
  const layers = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));

  const lotes = pickLayer(layers, [/^LOTES?$/i, /VIVIENDA/i, /LOTE/i, /PREDIO/i, /PARCELA/i], 'polys');
  const manzanas = pickLayer(layers, [/^MANZANAS?$/i, /MANZANA/i, /^MZ/i], 'polys');
  const suggested = {
    lotes,
    numeros: pickLayer(layers, [new RegExp(`^${lotes.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), /NUM.*LOTE/i, /LOTE/i, /VIVIENDA/i], 'texts'),
    manzanas,
    etiquetasMz: pickLayer(layers, [new RegExp(`^${manzanas.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), /MANZANA/i, /^MZ/i], 'texts'),
    calles: pickLayer(layers, [/CALLE/i, /VIAS?$/i, /JIRON/i], 'texts'),
  };

  const sample = polys.slice(0, 50).flatMap((p) => p.pts);
  const pareceUtm = sample.length > 0 && sample.every(([x, y]) => x > 100000 && x < 900000 && y > 8000000 && y < 10000000);

  return { polys, texts, layers, sugerido: suggested, pareceUtm };
}

export interface OpcionesConversion {
  capaLotes: string;
  capaNumeros: string;
  capaManzanas: string;
  capaEtiquetasMz: string;
  capaCalles?: string;
  utmZone: number; // 17, 18 o 19 (Perú)
}

export function convertirAnalisis(a: DxfAnalisis, o: OpcionesConversion): { geo: CatastroGeo; avisos: string[] } {
  const avisos: string[] = [];
  const tf = (p: XY): LatLng => (a.pareceUtm ? utmToLatLng(p[0], p[1], o.utmZone) : [p[1], p[0]]);

  // Manzanas: polígono + su etiqueta (texto que cae dentro)
  const mzTexts = a.texts.filter((t) => t.layer === o.capaEtiquetasMz && t.text);
  const manzanasXY = a.polys
    .filter((p) => p.layer === o.capaManzanas)
    .map((p) => {
      const label = mzTexts.find((t) => pointInPolygon(t.p, p.pts));
      return { pts: p.pts, mz: label ? normalizeMz(label.text) : '', area: polygonArea(p.pts) };
    })
    .filter((m) => m.mz)
    // las más pequeñas primero: si hay manzanas anidadas gana la más precisa
    .sort((x, y) => x.area - y.area);

  if (!manzanasXY.length) avisos.push('No se encontraron manzanas con nombre: revisa la capa de manzanas.');

  // Lotes: polígono + número de lote (texto dentro) + manzana que lo contiene
  const numTexts = a.texts.filter((t) => t.layer === o.capaNumeros && /^\s*[0-9]{1,4}[A-Za-z]?\s*$/.test(t.text));
  const lotes: CatastroLote[] = [];
  let sinNumero = 0, sinManzana = 0;
  for (const p of a.polys.filter((pp) => pp.layer === o.capaLotes)) {
    const area = polygonArea(p.pts);
    if (area < 5) continue; // ruido (símbolos, flechas)
    const inside = numTexts.filter((t) => pointInPolygon(t.p, p.pts));
    if (!inside.length) { sinNumero++; continue; }
    // Punto interior del lote: el centroide si cae dentro; si no (lotes en L o con vértices repetidos),
    // el promedio de vértices o la posición del número, que siempre está dentro.
    const n = p.pts.length;
    const avg: XY = [p.pts.reduce((sum, q) => sum + q[0], 0) / n, p.pts.reduce((sum, q) => sum + q[1], 0) / n];
    const candidatos: XY[] = [centroid(p.pts), avg, inside[0].p];
    const c = candidatos.find((q) => pointInPolygon(q, p.pts)) || inside[0].p;
    let mz: (typeof manzanasXY)[number] | undefined;
    for (const q of [c, ...candidatos]) {
      mz = manzanasXY.find((m) => pointInPolygon(q, m.pts));
      if (mz) break;
    }
    if (!mz) { sinManzana++; continue; }
    lotes.push({
      mz: mz.mz,
      lt: normalizeLt(inside[0].text),
      poly: p.pts.map(tf),
      c: tf(c),
      area: Math.round(area * 10) / 10,
    });
  }
  if (sinNumero) avisos.push(`${sinNumero} polígonos de la capa de lotes no tienen número dentro y se omitieron.`);
  if (sinManzana) avisos.push(`${sinManzana} lotes quedaron fuera de toda manzana y se omitieron.`);

  // Lotes repetidos (mismo Mz y Lt): se conserva el de mayor área
  const byKey = new Map<string, CatastroLote>();
  for (const l of lotes) {
    const k = `${l.mz}-${l.lt}`;
    const prev = byKey.get(k);
    if (!prev || (l.area || 0) > (prev.area || 0)) byKey.set(k, l);
  }
  const lotesUnicos = [...byKey.values()];
  if (lotesUnicos.length < lotes.length) avisos.push(`${lotes.length - lotesUnicos.length} lotes repetidos (misma manzana y número) se unificaron.`);

  const manzanas: CatastroManzana[] = manzanasXY.map((m) => ({ mz: m.mz, poly: m.pts.map(tf), c: tf(centroid(m.pts)) }));
  const calles: CatastroEtiqueta[] = o.capaCalles
    ? a.texts.filter((t) => t.layer === o.capaCalles && t.text).map((t) => ({ text: t.text, p: tf(t.p), rot: t.rot }))
    : [];

  const all = [...lotesUnicos.flatMap((l) => l.poly), ...manzanas.flatMap((m) => m.poly)];
  if (!all.length) throw new Error('No se pudo reconocer ningún lote. Revisa que elegiste las capas correctas.');
  const lats = all.map((p) => p[0]);
  const lngs = all.map((p) => p[1]);

  return {
    geo: {
      version: 1,
      crs: a.pareceUtm ? 'utm' : 'local',
      utmZone: a.pareceUtm ? o.utmZone : undefined,
      bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]],
      lotes: lotesUnicos,
      manzanas,
      calles,
    },
    avisos,
  };
}
