import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getDocumentosContables } from '@/lib/db';
import { getFechaEntregaContador, hoyPeru, proximaEntrega, ymd, type ConfigContabilidad } from '@/lib/contabilidad';
import { enviarPush, leerUltimoAviso, listarSuscripciones, marcarUltimoAviso } from '@/lib/push';

// Aviso diario de facturas por entregar al contador. Lo llama Vercel Cron (vercel.json) cada mañana.
// Si existe CRON_SECRET solo responde a Vercel; si no, igual envía como máximo un aviso por día,
// así que llamarlo varias veces no repite nada ni muestra datos.
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;
  if (secreto && request.headers.get('authorization') !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const hoy = hoyPeru();
    const hoyTxt = ymd(hoy);
    if ((await leerUltimoAviso()) === hoyTxt) return NextResponse.json({ ok: true, motivo: 'ya enviado hoy' });
    if (!(await listarSuscripciones()).length) return NextResponse.json({ ok: true, motivo: 'sin equipos' });

    const { data } = await supabaseAdmin.from('presupuesto_master').select('partidas').eq('id', 'config_contabilidad').maybeSingle();
    const dia = Math.round(Number(data?.partidas?.diaEntrega));
    const aviso = Math.round(Number(data?.partidas?.diasAviso));
    const cfg: ConfigContabilidad = { diaEntrega: dia >= 1 && dia <= 31 ? dia : null, diasAviso: aviso >= 0 && aviso <= 10 ? aviso : 3 };

    const pendientes = (await getDocumentosContables()).filter((d) => d.estado !== 'Entregado al Contador');
    if (!pendientes.length) return NextResponse.json({ ok: true, motivo: 'sin pendientes' });
    const vencidas = pendientes.filter((d) => getFechaEntregaContador(d, cfg, hoy).estadoAlerta === 'vencido').length;
    const esLunes = hoy.getDay() === 1;

    let title = '';
    let body = '';
    if (cfg.diaEntrega) {
      const f = proximaEntrega(hoy, cfg.diaEntrega);
      const dias = Math.round((f.getTime() - hoy.getTime()) / 86400000);
      if (dias <= cfg.diasAviso) {
        title = dias === 0 ? '📋 Hoy toca entregar facturas al contador' : `📋 Entrega al contador en ${dias} día${dias === 1 ? '' : 's'}`;
      } else if (vencidas && esLunes) {
        title = '⚠️ Facturas atrasadas para el contador';
      } else {
        return NextResponse.json({ ok: true, motivo: 'aún no toca' });
      }
      body = `Tienes ${pendientes.length} comprobante(s) pendiente(s)${vencidas ? `, ${vencidas} de una entrega pasada` : ''}.`;
    } else {
      const urgentes = pendientes.filter((d) => ['vence_hoy', 'proximo'].includes(getFechaEntregaContador(d, cfg, hoy).estadoAlerta)).length;
      if (!urgentes && !(vencidas && esLunes)) return NextResponse.json({ ok: true, motivo: 'aún no toca' });
      title = '⚠️ Facturas por entregar al contador';
      body = `${urgentes ? `${urgentes} vencen pronto` : ''}${urgentes && vencidas ? ' y ' : ''}${vencidas ? `${vencidas} ya vencieron` : ''}.`;
    }

    const r = await enviarPush({ title, body, url: '/sistema', tag: 'alerta-contador' });
    if (r.enviados) await marcarUltimoAviso(hoyTxt);
    return NextResponse.json({ ok: true, enviados: r.enviados });
  } catch (e: any) {
    console.error('cron/alertas-contador:', e?.message);
    return NextResponse.json({ error: 'Error' }, { status: 500 });
  }
}
