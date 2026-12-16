/** Escapa texto para insertarlo en plantillas HTML (fichas PDF). Vacío → "—" */
export function esc(v: unknown, vacio = '—'): string {
  if (v === undefined || v === null || String(v).trim() === '') return vacio;
  return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

/** Monto en soles con 2 decimales: S/ 1,234.50 */
export function soles(n: unknown): string {
  const v = Number(n);
  return `S/ ${(Number.isFinite(v) ? v : 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
