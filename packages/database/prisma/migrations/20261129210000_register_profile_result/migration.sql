DROP FUNCTION public.aelpg_register_profile(uuid, text, text, text);

CREATE FUNCTION public.aelpg_register_profile(
  p_user_id uuid,
  p_email text,
  p_first_name text,
  p_last_name text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_customer_role_id uuid;
BEGIN
  IF p_user_id IS DISTINCT FROM public.aelpg_current_user_id() THEN
    RAISE EXCEPTION 'Profile identity must match the verified request identity'
      USING ERRCODE = '42501';
  END IF;
  IF p_email IS NULL OR length(btrim(p_email)) > 320
    OR p_first_name IS NULL OR length(btrim(p_first_name)) NOT BETWEEN 1 AND 80
    OR p_last_name IS NULL OR length(btrim(p_last_name)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Profile data is invalid' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_customer_role_id
  FROM public.roles
  WHERE key = 'CUSTOMER' AND scope = 'CUSTOMER';
  IF v_customer_role_id IS NULL THEN
    RAISE EXCEPTION 'Default customer role is not seeded';
  END IF;

  INSERT INTO public.profiles (
    id, email, first_name, last_name, account_status, preferred_language, created_at, updated_at
  )
  VALUES (
    p_user_id, lower(btrim(p_email)), btrim(p_first_name), btrim(p_last_name),
    'PENDING_VERIFICATION', 'en', now(), now()
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role_id, role_scope, assigned_by_id)
  VALUES (p_user_id, v_customer_role_id, 'CUSTOMER', p_user_id)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.user_preferences (user_id, updated_at)
  VALUES (p_user_id, now())
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.audit_logs (
    actor_user_id, action, resource_type, resource_id, outcome, metadata
  ) VALUES (
    p_user_id, 'account.registration_requested', 'profile', p_user_id::text, 'success',
    jsonb_build_object('source', 'supabase_auth')
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.aelpg_register_profile(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_register_profile(uuid, text, text, text) TO aelpg_app;
