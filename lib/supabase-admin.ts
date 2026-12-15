import { createClient } from '@supabase/supabase-js';

// Este cliente TIENE TODOS LOS PRIVILEGIOS e IGNORA el RLS (Row Level Security).
// SOLO se usa en el servidor (API Routes). Nunca lo importes en un componente
// "use client": en el navegador la clave no existe y además no debe existir.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'missing-service-role-key';

if (!process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NODE_ENV === 'production') {
  console.error('SUPABASE_SERVICE_ROLE_KEY no está configurada: las rutas de la API no podrán leer la base de datos.');
}

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);
