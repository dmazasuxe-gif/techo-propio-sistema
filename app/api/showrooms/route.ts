import { NextResponse } from 'next/server';
import { eliminarShowroom, guardarShowroom, listarShowrooms, obtenerShowroom } from '@/lib/showroom-db';
import { limpiarShowroom, slugify } from '@/lib/showroom';

// /api/showrooms (requiere sesión: lo exige proxy.ts — es la versión del panel, con notas internas)
// GET               → todos los showrooms (resumen)
// GET ?slug=...     → un showroom completo
// PUT               → crea o actualiza un showroom
// DELETE ?slug=...  → elimina un showroom
// La web pública NO usa esta ruta: la página /showroom/[slug] lee la base de datos en el servidor
// y quita las notas internas.

const MAX_BYTES = 3 * 1024 * 1024;

export async function GET(request: Request) {
  try {
    const slug = new URL(request.url).searchParams.get('slug');
    if (slug) {
      const s = await obtenerShowroom(slugify(slug));
      if (!s) return NextResponse.json({ error: 'No existe ese showroom' }, { status: 404 });
      return NextResponse.json(s);
    }
    const lista = await listarShowrooms();
    return NextResponse.json(
      lista.map((s) => ({
        slug: s.slug,
        nombre: s.nombre,
        lotes: s.lotes.length,
        disponibles: s.lotes.filter((l) => l.estado === 'disponible').length,
        actualizado: s.actualizado,
      }))
    );
  } catch (e) {
    console.error('showrooms GET:', (e as Error).message);
    return NextResponse.json({ error: 'No se pudieron cargar los showrooms' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return NextResponse.json({ error: 'El showroom es demasiado grande (máx. 3 MB).' }, { status: 413 });
    const s = limpiarShowroom(JSON.parse(raw));
    if (!s) return NextResponse.json({ error: 'Datos del showroom incompletos (nombre o lotes).' }, { status: 400 });
    await guardarShowroom(s);
    return NextResponse.json(s);
  } catch (e) {
    console.error('showrooms PUT:', (e as Error).message);
    return NextResponse.json({ error: 'No se pudo guardar el showroom' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug');
  if (!slug) return NextResponse.json({ error: 'Falta el showroom' }, { status: 400 });
  try {
    await eliminarShowroom(slugify(slug));
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('showrooms DELETE:', (e as Error).message);
    return NextResponse.json({ error: 'No se pudo eliminar el showroom' }, { status: 500 });
  }
}
