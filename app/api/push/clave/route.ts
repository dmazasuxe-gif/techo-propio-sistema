import { NextResponse } from 'next/server';
import { clavesVapid } from '@/lib/push';

// Clave pública para suscribir este equipo a los avisos (requiere sesión: proxy.ts).
export async function GET() {
  try {
    const { publicKey } = await clavesVapid();
    return NextResponse.json({ publicKey });
  } catch (e: any) {
    console.error('push/clave:', e?.message);
    return NextResponse.json({ error: 'No se pudieron preparar las alertas' }, { status: 500 });
  }
}
