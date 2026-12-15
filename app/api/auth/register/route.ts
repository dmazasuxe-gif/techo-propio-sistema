import { NextResponse } from 'next/server';
import { supabaseAdmin as supabase } from '@/lib/supabase-admin';
import * as OTPAuth from 'otpauth';
import bcrypt from 'bcryptjs';
import { createSessionToken, isSessionConfigured, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth-session';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, username, password, verificationCode } = body;

    if (!email || !username || !password || !verificationCode) {
      return NextResponse.json({ success: false, message: 'Faltan campos obligatorios' }, { status: 400 });
    }

    if (typeof password !== 'string' || password.length < 10) {
      return NextResponse.json({ success: false, message: 'La contraseña debe tener al menos 10 caracteres' }, { status: 400 });
    }

    const adminSecret = process.env.ADMIN_TOTP_SECRET;

    if (!adminSecret || !isSessionConfigured()) {
      console.error("ADMIN_TOTP_SECRET no está configurado en las variables de entorno.");
      return NextResponse.json({ success: false, message: 'Error de configuración del sistema (Falta clave de seguridad)' }, { status: 500 });
    }

    // Verificar el código usando otpauth
    const totp = new OTPAuth.TOTP({
      issuer: "TechoPropioSistema",
      label: "Admin",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: adminSecret, // Acepta la string base32 directamente
    });

    const delta = totp.validate({ token: verificationCode, window: 1 });
    const isValid = delta !== null;

    if (!isValid) {
      return NextResponse.json({ success: false, message: 'Código de autorización inválido o expirado. Consulta al administrador.' }, { status: 401 });
    }

    // Comprobar si el usuario ya existe
    const { data: existingUser } = await supabase
      .from('usuarios')
      .select('id')
      .eq('username', username)
      .single();

    if (existingUser) {
      return NextResponse.json({ success: false, message: 'El nombre de usuario ya está en uso' }, { status: 400 });
    }

    // Insertar el nuevo usuario en Supabase
    // Contraseña hasheada usando bcrypt.
    const salt = bcrypt.genSaltSync(10);
    const hashedPassword = bcrypt.hashSync(password, salt);

    const { data, error } = await supabase
      .from('usuarios')
      .insert({
        username,
        email,
        password: hashedPassword
      })
      .select()
      .single();

    if (error) {
      console.error("Error inserting user:", error);
      return NextResponse.json({ success: false, message: 'Error al registrar el usuario en la base de datos' }, { status: 500 });
    }

    const token = await createSessionToken({ id: data.id, username: data.username });
    const response = NextResponse.json({ success: true, user: { id: data.id, username: data.username, email: data.email } });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
    return response;
  } catch (err) {
    console.error("Auth register error:", err);
    return NextResponse.json({ success: false, message: 'Error al registrar el usuario' }, { status: 500 });
  }
}
