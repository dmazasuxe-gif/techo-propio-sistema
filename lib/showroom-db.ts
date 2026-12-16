// Solo servidor: guarda los showrooms 3D en la tabla existente presupuesto_master,
// una fila por showroom (id "showroom:<slug>"), para no tener que crear otra tabla.
import { supabaseAdmin } from './supabase-admin';
import type { Showroom } from './showroom';

const TABLE = 'presupuesto_master';
const PREFIJO = 'showroom:';

export async function obtenerShowroom(slug: string): Promise<Showroom | null> {
  const { data, error } = await supabaseAdmin.from(TABLE).select('partidas').eq('id', PREFIJO + slug).maybeSingle();
  if (error) throw new Error(error.message);
  const s = data?.partidas as Showroom | undefined;
  return s && typeof s === 'object' && Array.isArray(s.lotes) ? s : null;
}

export async function listarShowrooms(): Promise<Showroom[]> {
  const { data, error } = await supabaseAdmin.from(TABLE).select('id, partidas').like('id', `${PREFIJO}%`);
  if (error) throw new Error(error.message);
  return (data || [])
    .map((r) => r.partidas as Showroom)
    .filter((s) => s && Array.isArray(s.lotes))
    .sort((a, b) => (b.actualizado || '').localeCompare(a.actualizado || ''));
}

export async function guardarShowroom(s: Showroom): Promise<void> {
  const { error } = await supabaseAdmin
    .from(TABLE)
    .upsert({ id: PREFIJO + s.slug, insumos: [], partidas: s, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function eliminarShowroom(slug: string): Promise<void> {
  const { error } = await supabaseAdmin.from(TABLE).delete().eq('id', PREFIJO + slug);
  if (error) throw new Error(error.message);
}
