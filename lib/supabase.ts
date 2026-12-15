import { createClient } from '@supabase/supabase-js';

// Cliente PÚBLICO (clave anon): respeta las políticas RLS. Es el único que puede
// usarse en el navegador. Nunca debe recibir la service role key.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gefywdkkovidrkzihmzb.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'missing-anon-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
