import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth-session';

// ─────────────────────────────────────────────────────────────────────────────
// Rutas de la API que NO necesitan sesión. Todo lo demás bajo /api exige la
// cookie de sesión firmada. Si agregas una ruta pública nueva, añádela aquí.
// ─────────────────────────────────────────────────────────────────────────────
type PublicRule = { path: string; methods: string[] };

const PUBLIC_API: PublicRule[] = [
  { path: '/api/auth/login', methods: ['POST'] },
  { path: '/api/auth/register', methods: ['POST'] }, // protegida por código TOTP
  { path: '/api/auth/session', methods: ['GET'] },
  { path: '/api/auth/logout', methods: ['POST'] },
  { path: '/api/landing-config', methods: ['GET'] }, // contenido de la portada
  { path: '/api/modelos-vivienda', methods: ['GET'] }, // modelos 3D de la portada
  { path: '/api/landing-bot', methods: ['POST'] }, // chatbot de la portada
  { path: '/api/consulta-estado', methods: ['GET'] }, // "Consulta tu DNI" de la portada
  { path: '/api/cron/alertas-contador', methods: ['GET'] }, // Vercel Cron; 1 aviso al día como máximo
  // Protegidas por su propia clave (x-api-key) para la macro de Excel:
  { path: '/api/sync-excel', methods: ['POST'] },
  { path: '/api/exportar-excel', methods: ['GET'] },
];

// Límites por IP y por minuto. Es en memoria (por instancia de Vercel): frena abusos
// simples, pero para un límite global usa Vercel KV / Upstash.
const WINDOW_MS = 60_000;
const LIMITS: Record<string, number> = {
  '/api/auth/login': 10,
  '/api/auth/register': 5,
  '/api/landing-bot': 20,
  '/api/consulta-estado': 10,
};
const DEFAULT_LIMIT = 120;

const hits = new Map<string, { count: number; start: number }>();

function getClientIp(request: NextRequest): string {
  // En Vercel, x-real-ip la pone la plataforma y el cliente no puede falsificarla.
  return (
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    'unknown-ip'
  );
}

function rateLimited(request: NextRequest, pathname: string): number | null {
  const limit = LIMITS[pathname] ?? DEFAULT_LIMIT;
  const key = `${getClientIp(request)}|${LIMITS[pathname] ? pathname : '*'}`;
  const now = Date.now();
  const entry = hits.get(key);

  if (!entry || now - entry.start > WINDOW_MS) {
    hits.set(key, { count: 1, start: now });
  } else if (++entry.count > limit) {
    return Math.ceil((WINDOW_MS - (now - entry.start)) / 1000);
  }

  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (now - v.start > WINDOW_MS) hits.delete(k);
  }
  return null;
}

function isPublic(pathname: string, method: string): boolean {
  return PUBLIC_API.some((rule) => rule.path === pathname && rule.methods.includes(method));
}

function json(status: number, error: string, headers: Record<string, string> = {}) {
  return NextResponse.json({ error }, { status, headers });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const method = request.method.toUpperCase();
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  const retryAfter = rateLimited(request, normalized);
  if (retryAfter !== null) {
    return json(429, 'Demasiadas peticiones. Intenta de nuevo en un momento.', { 'Retry-After': String(retryAfter) });
  }

  if (method === 'OPTIONS' || isPublic(normalized, method)) {
    return NextResponse.next();
  }

  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return json(401, 'No autorizado. Inicia sesión.');
  }

  // Defensa CSRF: las peticiones que modifican datos deben venir de este mismo sitio.
  if (!['GET', 'HEAD'].includes(method)) {
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) {
      return json(403, 'Origen no permitido.');
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
