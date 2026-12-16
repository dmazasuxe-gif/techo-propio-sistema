import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

// Áreas estándar personalizadas del plano interactivo (requiere sesión: lo exige proxy.ts).
// Se guardan en la tabla existente presupuesto_master, en una fila propia, para no
// tener que crear otra tabla en Supabase.
const ROW_ID = 'plantillas_vivienda';

export interface PlantillaVivienda { label: string; largo: number; ancho: number; hab: number }

function clean(list: unknown): PlantillaVivienda[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((p) => ({
      label: String(p?.label ?? '').slice(0, 40),
      largo: Number(p?.largo),
      ancho: Number(p?.ancho),
      hab: Math.round(Number(p?.hab)),
    }))
    .filter((p) => p.largo >= 3 && p.largo <= 30 && p.ancho >= 3 && p.ancho <= 30 && p.hab >= 1 && p.hab <= 6)
    .slice(0, 40);
}

export async function GET() {
  const { data, error } = await supabaseAdmin.from('presupuesto_master').select('partidas').eq('id', ROW_ID).maybeSingle();
  if (error) {
    console.error('plantillas-vivienda GET:', error.message);
    return NextResponse.json({ error: 'No se pudieron cargar las plantillas' }, { status: 500 });
  }
  return NextResponse.json(clean(data?.partidas));
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const plantillas = clean(body?.plantillas);
    const { error } = await supabaseAdmin
      .from('presupuesto_master')
      .upsert({ id: ROW_ID, insumos: [], partidas: plantillas, updated_at: new Date().toISOString() });
    if (error) {
      console.error('plantillas-vivienda PUT:', error.message);
      return NextResponse.json({ error: 'No se pudieron guardar las plantillas' }, { status: 500 });
    }
    return NextResponse.json(plantillas);
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
  }
}
