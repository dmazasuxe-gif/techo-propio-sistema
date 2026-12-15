-- =====================================================================
-- SEGURIDAD: cerrar el acceso del rol "anon" (la clave pública del navegador)
-- Ejecutar en Supabase → SQL Editor DESPUÉS de desplegar el código nuevo.
--
-- Desde ahora toda lectura/escritura de datos pasa por la API de Next.js,
-- que verifica la sesión y usa la service role key (esta ignora el RLS).
-- El navegador ya no necesita escribir directamente en ninguna tabla ni bucket.
-- Es seguro ejecutarlo varias veces.
-- =====================================================================

-- 1. RLS activado en todas las tablas
ALTER TABLE IF EXISTS beneficiarios        ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS maestros             ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS financieras          ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS cronograma_maestros  ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS cronograma_obra      ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS planos_ingenieria    ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS usuarios             ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS chat_history         ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS documentos_contables ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS modelos_vivienda     ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS landing_config       ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS landing_traffic      ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS presupuesto_master   ENABLE ROW LEVEL SECURITY;

-- 2. Quitar las políticas "Permitir todo a anon (Desarrollo)"
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Beneficiarios"        ON beneficiarios;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Maestros"             ON maestros;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Financieras"          ON financieras;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Cronog. Maestros"     ON cronograma_maestros;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Cronog. Obra"         ON cronograma_obra;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Planos"               ON planos_ingenieria;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Usuarios"             ON usuarios;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Documentos Contables" ON documentos_contables;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Landing Config"       ON landing_config;
DROP POLICY IF EXISTS "Permitir todo a anon (Desarrollo) - Trafico"              ON landing_traffic;

-- Escritura abierta en modelos 3D (docs/fix_policies.sql)
DROP POLICY IF EXISTS "Permitir gestion de modelos a rol anon y authenticated" ON public.modelos_vivienda;

-- 3. Lo único público: LEER el contenido de la portada y los modelos 3D
DROP POLICY IF EXISTS "Permitir lectura publica de modelos" ON modelos_vivienda;
CREATE POLICY "Permitir lectura publica de modelos" ON modelos_vivienda FOR SELECT USING (true);

DROP POLICY IF EXISTS "Lectura publica de landing" ON landing_config;
CREATE POLICY "Lectura publica de landing" ON landing_config FOR SELECT USING (true);

-- 4. Storage: nadie sube, modifica ni borra archivos con la clave pública.
--    (La subida de modelos 3D usa URLs firmadas que entrega la API.)
DROP POLICY IF EXISTS "Public Upload"                                ON storage.objects;
DROP POLICY IF EXISTS "Public Update"                                ON storage.objects;
DROP POLICY IF EXISTS "Permitir subida de modelos (anon/auth)"       ON storage.objects;
DROP POLICY IF EXISTS "Permitir actualización de modelos (anon/auth)" ON storage.objects;
DROP POLICY IF EXISTS "Permitir eliminación de modelos (anon/auth)"  ON storage.objects;

-- 5. Listar archivos del bucket de documentos con la clave pública ya no se permite.
--    (Las URLs públicas que ya existen siguen funcionando mientras el bucket sea público.
--     Para protegerlas del todo hay que pasar a URLs firmadas: ver el informe.)
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "Lectura publica de modelos 3D" ON storage.objects;
CREATE POLICY "Lectura publica de modelos 3D" ON storage.objects FOR SELECT USING (bucket_id = 'modelos-3d');

-- Comprobación: debe devolver solo políticas de SELECT
SELECT schemaname, tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
ORDER BY schemaname, tablename;
