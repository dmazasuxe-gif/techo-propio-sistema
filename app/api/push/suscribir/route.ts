import { NextResponse } from 'next/server';
import { enviarPush, guardarSuscripcion, quitarSuscripcion, suscripcionValida } from '@/lib/push';

// Guarda este equipo para recibir avisos y le manda uno de prueba (requiere sesión: proxy.ts).
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const s = suscripcionValida(body?.subscription);
    if (!s) return NextResponse.json({ error: 'Suscripción inválida' }, { status: 400 });
    s.dispositivo = String(body?.dispositivo || '').slice(0, 80);
    await guardarSuscripcion(s);
    const r = await enviarPush(
      { title: '🔔 Alertas activadas', body: String(body?.mensaje || 'Este equipo recibirá los avisos de entrega al contador.').slice(0, 200), url: '/sistema', tag: 'alerta-prueba' },
      [s]
    );
    return NextResponse.json({ ok: true, prueba: r.enviados > 0 });
  } catch (e: any) {
    console.error('push/suscribir:', e?.message);
    return NextResponse.json({ error: 'No se pudo activar' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { endpoint } = await request.json();
    if (typeof endpoint === 'string' && endpoint) await quitarSuscripcion(endpoint);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
  }
}
