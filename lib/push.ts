// Solo servidor: notificaciones push (Web Push) para los avisos del sistema.
// Las claves VAPID salen de VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY; si no existen se generan
// una sola vez y se guardan en presupuesto_master (fila push_vapid, solo accesible con la service role).
import webpush from 'web-push';
import { supabaseAdmin } from '@/lib/supabase-admin';

const TABLE = 'presupuesto_master';
const ROW_VAPID = 'push_vapid';
const ROW_SUBS = 'push_suscripciones';
const SUBJECT = 'https://www.mazaquiroz.com';

export interface Suscripcion { endpoint: string; keys: { p256dh: string; auth: string }; dispositivo?: string; creado?: string }
export interface AvisoPush { title: string; body: string; url?: string; tag?: string }

async function leerFila(id: string): Promise<any> {
  const { data, error } = await supabaseAdmin.from(TABLE).select('partidas').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.partidas ?? null;
}

async function escribirFila(id: string, partidas: unknown) {
  const { error } = await supabaseAdmin.from(TABLE).upsert({ id, insumos: [], partidas, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

let vapidCache: { publicKey: string; privateKey: string } | null = null;

export async function clavesVapid() {
  if (vapidCache) return vapidCache;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    vapidCache = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return vapidCache;
  }
  const guardadas = await leerFila(ROW_VAPID);
  if (guardadas?.publicKey && guardadas?.privateKey) {
    vapidCache = { publicKey: guardadas.publicKey, privateKey: guardadas.privateKey };
    return vapidCache;
  }
  const nuevas = webpush.generateVAPIDKeys();
  await escribirFila(ROW_VAPID, nuevas);
  vapidCache = nuevas;
  return nuevas;
}

export async function listarSuscripciones(): Promise<Suscripcion[]> {
  const v = await leerFila(ROW_SUBS);
  return Array.isArray(v) ? v : [];
}

export function suscripcionValida(v: any): Suscripcion | null {
  const endpoint = String(v?.endpoint || '');
  const p256dh = String(v?.keys?.p256dh || '');
  const auth = String(v?.keys?.auth || '');
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) return null;
  return { endpoint, keys: { p256dh, auth } };
}

export async function guardarSuscripcion(s: Suscripcion) {
  const todas = (await listarSuscripciones()).filter((x) => x.endpoint !== s.endpoint);
  todas.push({ ...s, creado: new Date().toISOString() });
  await escribirFila(ROW_SUBS, todas.slice(-20)); // como máximo 20 equipos
}

export async function quitarSuscripcion(endpoint: string) {
  const todas = await listarSuscripciones();
  await escribirFila(ROW_SUBS, todas.filter((x) => x.endpoint !== endpoint));
}

/** Envía el aviso a los equipos indicados (o a todos); borra los que ya no existen. */
export async function enviarPush(aviso: AvisoPush, soloA?: Suscripcion[]): Promise<{ enviados: number; fallidos: number }> {
  const { publicKey, privateKey } = await clavesVapid();
  webpush.setVapidDetails(SUBJECT, publicKey, privateKey);
  const destinos = soloA ?? (await listarSuscripciones());
  const muertos: string[] = [];
  let enviados = 0;
  await Promise.all(
    destinos.map(async (s) => {
      try {
        await webpush.sendNotification(s, JSON.stringify(aviso), { TTL: 60 * 60 * 12, urgency: 'normal' });
        enviados++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) muertos.push(s.endpoint);
        else console.error('push: fallo al enviar', e?.statusCode || e?.message);
      }
    })
  );
  if (muertos.length) {
    const todas = await listarSuscripciones();
    await escribirFila(ROW_SUBS, todas.filter((x) => !muertos.includes(x.endpoint)));
  }
  return { enviados, fallidos: destinos.length - enviados };
}

export async function leerUltimoAviso(): Promise<string | null> {
  const v = await leerFila('push_ultimo_aviso');
  return typeof v?.fecha === 'string' ? v.fecha : null;
}

export async function marcarUltimoAviso(fecha: string) {
  await escribirFila('push_ultimo_aviso', { fecha });
}
