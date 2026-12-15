import { NextResponse } from 'next/server';
import { supabaseAdmin as supabase } from '@/lib/supabase-admin';
import bcrypt from 'bcryptjs';
import { createSessionToken, isSessionConfigured, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth-session';

// Hash bcrypt válido que no corresponde a ninguna contraseña: se usa cuando el usuario
// no existe para que la respuesta tarde lo mismo y no revele qué usuarios existen.
const DUMMY_HASH = '$2b$10$tgLltvEsBjeLLPFTtetm9u//x62mGiaDermR.tF8RkA6nK145gvQy';

export async function POST(request: Request) {
  try {
    if (!isSessionConfigured()) {
      console.error('SESSION_SECRET no está configurado en las variables de entorno.');
      return NextResponse.json({ success: false, message: 'Error de configuración del sistema.' }, { status: 500 });
    }

    const body = await request.json();
    const { username, password } = body ?? {};

    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
      return NextResponse.json({ success: false, message: 'Faltan credenciales' }, { status: 400 });
    }

    const { data: user } = await supabase
      .from('usuarios')
      .select('id, username, email, password')
      .eq('username', username)
      .maybeSingle();

    const passwordMatch = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);

    if (!user || !passwordMatch) {
      return NextResponse.json({ success: false, message: 'Usuario o contraseña incorrectos' }, { status: 401 });
    }

    const token = await createSessionToken({ id: user.id, username: user.username });
    const response = NextResponse.json({ success: true, user: { id: user.id, username: user.username, email: user.email } });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
    return response;
  } catch (err) {
    console.error('Auth login error:', err);
    return NextResponse.json({ success: false, message: 'Error al iniciar sesión' }, { status: 500 });
  }
}
