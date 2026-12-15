import { NextResponse } from 'next/server';
import { supabaseAdmin as supabase } from '@/lib/supabase-admin';

// Consulta PÚBLICA del estado de un expediente por DNI (portada).
// Como cualquiera puede escribir cualquier DNI, solo se devuelve lo mínimo:
// nombre enmascarado ("JUAN P. G."), estado, fecha y departamento.
function maskName(fullName: string | null): string {
  if (!fullName) return '-';
  const parts = fullName.trim().split(/\s+/);
  const [first, ...rest] = parts;
  return [first, ...rest.map((p) => `${p.charAt(0)}.`)].join(' ');
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const dni = searchParams.get('dni')?.trim() ?? '';

  if (!/^\d{8}$/.test(dni)) {
    return NextResponse.json({ error: 'El DNI debe tener 8 dígitos' }, { status: 400 });
  }

  try {
    const { data, error } = await supabase
      .from('beneficiarios')
      .select('postulante, dni_postulante, estado, departamento, created_at')
      .eq('dni_postulante', dni)
      .limit(5);

    if (error) {
      console.error('Error fetching beneficiario status:', error);
      return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }

    const results = (data ?? []).map((row) => ({
      postulante: maskName(row.postulante),
      dni_postulante: row.dni_postulante,
      estado: row.estado,
      departamento: row.departamento,
      created_at: row.created_at,
    }));

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: 'Error inesperado' }, { status: 500 });
  }
}
