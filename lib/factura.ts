/* Utilidades para comprobantes (facturas, boletas, recibos) peruanos.
   Los datos extra se guardan como etiquetas dentro de `concepto` para no cambiar la tabla:
   [NRO:F001-00000168] [MONEDA:USD] [SUBTOTAL:60.17] [IGV:10.83] [ENTREGA_CONTADOR:2026-11-04] */

export const RUC_EMPRESA = '20607520357'; // Constructora Maza Quiroz E.I.R.L. (cliente, nunca emisor)

const TAG_RE = /\s*\[(ENTREGA_CONTADOR|NRO|MONEDA|SUBTOTAL|IGV):\s*([^\]]*)\]/g;

export interface TagsFactura {
  texto: string;
  nro?: string;
  moneda?: string;
  subtotal?: number;
  igv?: number;
  entrega?: string;
}

export function leerFactura(concepto?: string | null): TagsFactura {
  const out: TagsFactura = { texto: '' };
  const raw = concepto || '';
  for (const m of raw.matchAll(TAG_RE)) {
    const v = m[2].trim();
    if (m[1] === 'NRO') out.nro = v;
    if (m[1] === 'MONEDA') out.moneda = v;
    if (m[1] === 'SUBTOTAL') out.subtotal = Number(v);
    if (m[1] === 'IGV') out.igv = Number(v);
    if (m[1] === 'ENTREGA_CONTADOR') out.entrega = v;
  }
  out.texto = raw.replace(TAG_RE, '').trim();
  return out;
}

export function armarConcepto(texto: string, t: Omit<TagsFactura, 'texto'>): string {
  const tags: string[] = [];
  if (t.nro) tags.push(`[NRO:${t.nro}]`);
  if (t.moneda && t.moneda !== 'PEN') tags.push(`[MONEDA:${t.moneda}]`);
  if (t.subtotal != null && Number.isFinite(t.subtotal)) tags.push(`[SUBTOTAL:${t.subtotal.toFixed(2)}]`);
  if (t.igv != null && Number.isFinite(t.igv)) tags.push(`[IGV:${t.igv.toFixed(2)}]`);
  if (t.entrega) tags.push(`[ENTREGA_CONTADOR:${t.entrega}]`);
  return [texto.trim(), ...tags].filter(Boolean).join(' ');
}

export function simboloMoneda(moneda?: string): string {
  return moneda === 'USD' ? 'US$' : 'S/';
}

/** "1,540.50" · "1.540,50" · "S/ 71.00" · 71 → número */
export function parseMonto(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.'); // 1.540,50
  else s = s.replace(/,/g, '');                                         // 1,540.50
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

/** "10/10/2026", "10-10-26", "2026-10-10" → "2026-10-10" (o null) */
export function parseFecha(v: unknown): string | null {
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return iso(y, +m[2], +m[1]); // en Perú: día/mes/año
  }
  return null;
}
function iso(y: number, mo: number, d: number): string | null {
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return dt.toISOString().slice(0, 10);
}

export function sumarDias(fechaIso: string, dias: number): string {
  const d = new Date(`${fechaIso}T12:00:00Z`);
  if (isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Dígito verificador SUNAT del RUC */
export function rucValido(ruc: string): boolean {
  if (!/^(10|15|16|17|20)\d{9}$/.test(ruc)) return false;
  const f = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = f.reduce((acc, k, i) => acc + k * Number(ruc[i]), 0);
  const dv = (11 - (sum % 11)) % 10;
  return dv === Number(ruc[10]);
}
