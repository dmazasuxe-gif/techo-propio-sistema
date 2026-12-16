import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

// Configuración de Contabilidad (requiere sesión: lo exige proxy.ts).
// Día fijo de cada mes en que se entregan las facturas al contador y con cuántos
// días de anticipación avisar. Se guarda en la tabla existente presupuesto_master.
const ROW_ID = 'config_contabilidad';

export interface ConfigContabilidad { diaEntrega: number | null; diasAviso: number }

function clean(v: any): ConfigContabilidad {
  const dia = Math.round(Number(v?.diaEntrega));
  const aviso = Math.round(Number(v?.diasAviso));
  return {
    diaEntrega: dia >= 1 && dia <= 31 ? dia : null,
    diasAviso: aviso >= 0 && aviso <= 10 ? aviso : 3,
  };
}

export async function GET() {
  const { data, error } = await supabaseAdmin.from('presupuesto_master').select('partidas').eq('id', ROW_ID).maybeSingle();
  if (error) {
    console.error('config-contabilidad GET:', error.message);
    return NextResponse.json({ error: 'No se pudo cargar la configuración' }, { status: 500 });
  }
  return NextResponse.json(clean(data?.partidas));
}

export async function PUT(request: Request) {
  try {
    const cfg = clean(await request.json());
    const { error } = await supabaseAdmin
      .from('presupuesto_master')
      .upsert({ id: ROW_ID, insumos: [], partidas: cfg, updated_at: new Date().toISOString() });
    if (error) {
      console.error('config-contabilidad PUT:', error.message);
      return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 });
    }
    return NextResponse.json(cfg);
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
  }
}
