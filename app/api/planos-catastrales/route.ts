import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

// /api/planos-catastrales  (requiere sesión: lo exige proxy.ts)
// GET            → lista de planos (sin la geometría, para que cargue rápido)
// GET ?id=...    → un plano completo con su geometría
// POST           → guarda un plano ya convertido en el navegador
// DELETE ?id=... → elimina un plano

const TABLE = 'planos_catastrales';
const MAX_BYTES = 4 * 1024 * 1024;

function tableMissing(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message || '');
}

function dbError(error: { code?: string; message?: string }) {
  if (tableMissing(error)) {
    return NextResponse.json(
      { error: 'Falta crear la tabla de planos en Supabase (archivo supabase/planos_catastrales.sql).', code: 'TABLE_MISSING' },
      { status: 503 }
    );
  }
  console.error('planos-catastrales:', error);
  return NextResponse.json({ error: 'Error de base de datos' }, { status: 500 });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (id) {
    const { data, error } = await supabaseAdmin.from(TABLE).select('*').eq('id', id).single();
    if (error) return dbError(error);
    return NextResponse.json(data);
  }
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('id, nombre, centro_poblado, distrito, utm_zona, resumen, created_at')
    .order('created_at', { ascending: false });
  if (error) return dbError(error);
  return NextResponse.json(data || []);
}

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) {
      return NextResponse.json({ error: 'El plano convertido es demasiado grande (máx. 4 MB).' }, { status: 413 });
    }
    const body = JSON.parse(raw);
    const nombre = typeof body?.nombre === 'string' ? body.nombre.trim().slice(0, 120) : '';
    const centro = typeof body?.centro_poblado === 'string' ? body.centro_poblado.trim().slice(0, 120) : '';
    const distrito = typeof body?.distrito === 'string' ? body.distrito.trim().slice(0, 120) : null;
    const geo = body?.geojson;
    const utm = Number.isInteger(body?.utm_zona) ? body.utm_zona : null;

    if (!nombre || !centro) return NextResponse.json({ error: 'Falta el nombre o el centro poblado.' }, { status: 400 });
    if (!geo || geo.version !== 1 || !Array.isArray(geo.lotes) || !Array.isArray(geo.manzanas) || !Array.isArray(geo.bounds)) {
      return NextResponse.json({ error: 'El plano convertido no es válido.' }, { status: 400 });
    }
    if (geo.lotes.length === 0) return NextResponse.json({ error: 'El plano no tiene lotes.' }, { status: 400 });

    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .insert({
        nombre,
        centro_poblado: centro,
        distrito,
        utm_zona: utm,
        resumen: { lotes: geo.lotes.length, manzanas: geo.manzanas.length },
        geojson: geo,
      })
      .select('id, nombre, centro_poblado, distrito, utm_zona, resumen, created_at')
      .single();
    if (error) return dbError(error);
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Falta el id' }, { status: 400 });
  const { error } = await supabaseAdmin.from(TABLE).delete().eq('id', id);
  if (error) return dbError(error);
  return NextResponse.json({ ok: true });
}
