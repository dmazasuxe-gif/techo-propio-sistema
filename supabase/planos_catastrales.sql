-- =====================================================================
-- MÓDULO UBICACIONES: tabla de planos catastrales
-- Ejecutar UNA vez en Supabase → SQL Editor. Es seguro ejecutarlo de nuevo.
--
-- Guarda cada plano ya convertido a mapa (lotes y manzanas en lat/lng).
-- El navegador nunca lee esta tabla directo: pasa por /api/planos-catastrales,
-- que exige sesión y usa la service role key. Por eso RLS queda activado
-- y SIN políticas para el rol anon.
-- =====================================================================

CREATE TABLE IF NOT EXISTS planos_catastrales (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre         text NOT NULL,
  centro_poblado text NOT NULL,
  distrito       text,
  utm_zona       integer,
  resumen        jsonb,
  geojson        jsonb NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE planos_catastrales ENABLE ROW LEVEL SECURITY;
