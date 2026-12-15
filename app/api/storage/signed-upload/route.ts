import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

// POST /api/storage/signed-upload  (requiere sesión, lo exige proxy.ts)
// Devuelve un permiso de subida de un solo uso para el bucket de modelos 3D.
// El navegador sube el archivo directo a Supabase (sin el límite de 4,5 MB de Vercel)
// sin que el bucket tenga que aceptar escrituras del rol anon.
const ALLOWED_EXTENSIONS = ['glb', 'gltf', 'png', 'jpg', 'jpeg', 'webp'];

export async function POST(request: Request) {
  try {
    const { fileName } = await request.json();
    const ext = typeof fileName === 'string' ? fileName.split('.').pop()?.toLowerCase() : undefined;

    if (!ext || !ALLOWED_EXTENSIONS.includes(ext)) {
      return NextResponse.json({ error: 'Tipo de archivo no permitido' }, { status: 400 });
    }

    const path = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const { data, error } = await supabaseAdmin.storage.from('modelos-3d').createSignedUploadUrl(path);

    if (error || !data) {
      console.error('Error creando URL de subida:', error);
      return NextResponse.json({ error: 'No se pudo preparar la subida' }, { status: 500 });
    }

    const { data: { publicUrl } } = supabaseAdmin.storage.from('modelos-3d').getPublicUrl(path);
    return NextResponse.json({ path: data.path, token: data.token, publicUrl });
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
  }
}
