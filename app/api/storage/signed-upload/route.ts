import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

// POST /api/storage/signed-upload  (requiere sesión, lo exige proxy.ts)
// Devuelve un permiso de subida de un solo uso para el bucket público de la web.
// El navegador sube el archivo directo a Supabase (sin el límite de 4,5 MB de Vercel)
// sin que el bucket tenga que aceptar escrituras del rol anon.
//
// purpose:
//  - "modelo3d" (por defecto): modelos .glb/.gltf y sus portadas
//  - "avn": archivos de los proyectos de vivienda nueva (PDF, imágenes, videos)
const BUCKET = 'modelos-3d';

const PURPOSES: Record<string, { folder: string; extensions: string[] }> = {
  modelo3d: { folder: '', extensions: ['glb', 'gltf', 'png', 'jpg', 'jpeg', 'webp'] },
  avn: { folder: 'avn/', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'mp4', 'webm', 'mov'] },
};

export async function POST(request: Request) {
  try {
    const { fileName, purpose } = await request.json();
    const rule = PURPOSES[typeof purpose === 'string' && PURPOSES[purpose] ? purpose : 'modelo3d'];
    const ext = typeof fileName === 'string' ? fileName.split('.').pop()?.toLowerCase() : undefined;

    if (!ext || !rule.extensions.includes(ext)) {
      return NextResponse.json({ error: 'Tipo de archivo no permitido' }, { status: 400 });
    }

    const path = `${rule.folder}${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUploadUrl(path);

    if (error || !data) {
      console.error('Error creando URL de subida:', error);
      return NextResponse.json({ error: 'No se pudo preparar la subida' }, { status: 500 });
    }

    const { data: { publicUrl } } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);
    return NextResponse.json({ path: data.path, token: data.token, publicUrl, bucket: BUCKET });
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
  }
}
