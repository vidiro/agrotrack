-- Tempero v2.2 · Modo trabajador
-- Los trabajadores entran con su propio usuario y solo pueden apuntar (jornadas, tratamientos,
-- recordatorios) y ver sus horas. No pueden leer gastos, facturas, ingresos, inversiones ni ayudas.
-- Pegar en Supabase → SQL Editor → New query → Run. Se puede ejecutar más de una vez.
-- Para deshacerlo: ver el final de este archivo.

-- 1) Quién es trabajador
CREATE TABLE IF NOT EXISTS usuarios_app (
  email       TEXT PRIMARY KEY,
  rol         TEXT NOT NULL DEFAULT 'trabajador',
  id_operario TEXT,
  nombre      TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- 2) ¿Quien pregunta es titular? (todo el que no esté apuntado como trabajador)
CREATE OR REPLACE FUNCTION es_titular() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM usuarios_app
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) AND rol = 'trabajador'
  );
$$;

ALTER TABLE usuarios_app ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "usuarios_app_leer" ON usuarios_app;
CREATE POLICY "usuarios_app_leer" ON usuarios_app FOR SELECT TO authenticated
  USING (es_titular() OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
DROP POLICY IF EXISTS "usuarios_app_gestionar" ON usuarios_app;
CREATE POLICY "usuarios_app_gestionar" ON usuarios_app FOR ALL TO authenticated
  USING (es_titular()) WITH CHECK (es_titular());

-- 3) Límites para los trabajadores (políticas restrictivas: se suman a las que ya hay)
DO $$
DECLARE
  t TEXT;
  op TEXT;
  -- Nada: ni leer ni escribir
  cerradas TEXT[] := ARRAY['ingresos','amortizaciones','precios_destino','proveedores','expedientes','expediente_requisitos','expediente_gastos','vencimientos','cosechas','inventario','explotacion'];
  -- Solo leer (hacen falta para apuntar: fincas, compañeros, máquinas, precio del gasoil)
  solo_lectura TEXT[] := ARRAY['fincas','personal','maquinaria','params','destinos'];
  -- Leer y añadir, pero no cambiar ni borrar
  solo_anadir TEXT[] := ARRAY['labores','aplicaciones'];
BEGIN
  FOREACH t IN ARRAY cerradas || solo_lectura || solo_anadir || ARRAY['gastos_manual','notas_campo'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    -- Si la tabla no tenía seguridad por filas, se activa dejando el acceso que ya tenían los usuarios con sesión
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.' || t)) THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_con_sesion', t);
      EXECUTE format('CREATE POLICY %I ON %I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t || '_con_sesion', t);
    END IF;
    FOREACH op IN ARRAY ARRAY['select','insert','update','delete'] LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_titular_' || op, t);
    END LOOP;
  END LOOP;

  FOREACH t IN ARRAY cerradas LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR SELECT TO authenticated USING (es_titular())', t || '_titular_select', t);
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (es_titular())', t || '_titular_insert', t);
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR UPDATE TO authenticated USING (es_titular()) WITH CHECK (es_titular())', t || '_titular_update', t);
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR DELETE TO authenticated USING (es_titular())', t || '_titular_delete', t);
  END LOOP;

  FOREACH t IN ARRAY solo_lectura LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (es_titular())', t || '_titular_insert', t);
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR UPDATE TO authenticated USING (es_titular()) WITH CHECK (es_titular())', t || '_titular_update', t);
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR DELETE TO authenticated USING (es_titular())', t || '_titular_delete', t);
  END LOOP;

  FOREACH t IN ARRAY solo_anadir LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR UPDATE TO authenticated USING (es_titular()) WITH CHECK (es_titular())', t || '_titular_update', t);
    EXECUTE format('CREATE POLICY %I ON %I AS RESTRICTIVE FOR DELETE TO authenticated USING (es_titular())', t || '_titular_delete', t);
  END LOOP;

  -- Gastos y facturas: un trabajador no los ve ni los toca
  IF to_regclass('public.gastos_manual') IS NOT NULL THEN
    CREATE POLICY "gastos_manual_titular_select" ON gastos_manual AS RESTRICTIVE FOR SELECT TO authenticated USING (es_titular());
    CREATE POLICY "gastos_manual_titular_insert" ON gastos_manual AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (es_titular());
    CREATE POLICY "gastos_manual_titular_update" ON gastos_manual AS RESTRICTIVE FOR UPDATE TO authenticated USING (es_titular()) WITH CHECK (es_titular());
    CREATE POLICY "gastos_manual_titular_delete" ON gastos_manual AS RESTRICTIVE FOR DELETE TO authenticated USING (es_titular());
  END IF;
  -- Recordatorios (notas_campo): los trabajadores pueden verlos, añadirlos y marcarlos como hechos; no borrarlos
  IF to_regclass('public.notas_campo') IS NOT NULL THEN
    CREATE POLICY "notas_campo_titular_delete" ON notas_campo AS RESTRICTIVE FOR DELETE TO authenticated USING (es_titular());
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- PARA DESHACERLO (si algo no va): ejecutar solo estas dos líneas.
-- Al no haber nadie apuntado como trabajador, todos vuelven a tener acceso completo.
--   DELETE FROM usuarios_app;
--   NOTIFY pgrst, 'reload schema';
