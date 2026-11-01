-- AGROtrack / Tempero v2.1 · Cuaderno de explotación completo según normativa
-- (RD 1311/2012 art. 16 y anexo III; RD 1051/2022; modelo oficial de cuaderno)
-- Pegar en Supabase → SQL Editor → New query → Run. Se puede ejecutar más de una vez.

-- 1.1 Datos generales de la explotación y 1.4 Asesor
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS localidad      TEXT;
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS codigo_postal  TEXT;
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS provincia      TEXT;
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS telefono       TEXT;
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS email          TEXT;
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS asesor_nombre  TEXT;
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS asesor_nif     TEXT;
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS asesor_num     TEXT;   -- nº de inscripción (ROPO) del asesor
ALTER TABLE explotacion ADD COLUMN IF NOT EXISTS tipo_gip       TEXT;   -- AE, PI, CP, ATRIA, AS o NO

-- 1.2 Personas que aplican
ALTER TABLE personal ADD COLUMN IF NOT EXISTS ropo        TEXT;     -- nº de inscripción ROPO / nº de carné
ALTER TABLE personal ADD COLUMN IF NOT EXISTS tipo_carne  TEXT;     -- Básico, Cualificado, Fumigador, Piloto

-- 1.3 Equipos de aplicación
ALTER TABLE maquinaria ADD COLUMN IF NOT EXISTS roma               TEXT;   -- nº de inscripción en el ROMA
ALTER TABLE maquinaria ADD COLUMN IF NOT EXISTS fecha_adquisicion  DATE;
ALTER TABLE maquinaria ADD COLUMN IF NOT EXISTS fecha_inspeccion   DATE;   -- última inspección del equipo (ITEAF)

-- 2.1 Parcelas: referencia SIGPAC completa y datos agronómicos
ALTER TABLE fincas ADD COLUMN IF NOT EXISTS provincia          TEXT;
ALTER TABLE fincas ADD COLUMN IF NOT EXISTS agregado           TEXT;
ALTER TABLE fincas ADD COLUMN IF NOT EXISTS zona               TEXT;
ALTER TABLE fincas ADD COLUMN IF NOT EXISTS recinto            TEXT;
ALTER TABLE fincas ADD COLUMN IF NOT EXISTS uso_sigpac         TEXT;
ALTER TABLE fincas ADD COLUMN IF NOT EXISTS superficie_sigpac  NUMERIC(10,4);
ALTER TABLE fincas ADD COLUMN IF NOT EXISTS regadio            TEXT;   -- Secano o Regadío

-- 3.1 Tratamientos y 6 Fertilización
ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS eficacia             TEXT;   -- Buena, Regular o Mala
ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS fecha_fin            DATE;   -- si el tratamiento dura varios días
ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS unidad_dosis         TEXT;   -- l/ha, kg/ha (y t/ha en abonos)
ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS num_albaran          TEXT;
ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS tipo_abonado         TEXT;   -- AF fondo, AC cobertera, F fertirrigación
ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS codigo_organico      TEXT;   -- EB, EP, PP, G, L, EA, O
ALTER TABLE aplicaciones ADD COLUMN IF NOT EXISTS produccion_estimada  NUMERIC(12,2);  -- kg/ha

-- 5 Cosecha comercializada
ALTER TABLE cosechas ADD COLUMN IF NOT EXISTS num_albaran TEXT;
ALTER TABLE cosechas ADD COLUMN IF NOT EXISTS num_lote    TEXT;
ALTER TABLE destinos ADD COLUMN IF NOT EXISTS nif         TEXT;
ALTER TABLE destinos ADD COLUMN IF NOT EXISTS direccion   TEXT;

NOTIFY pgrst, 'reload schema';
