CREATE FUNCTION public.aelpg_record_authz_denial(
  p_action text,
  p_detail text,
  p_request_id text,
  p_supplier_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_resource_type text;
  v_resource_id text;
  v_supplier_id uuid := p_supplier_id;
  v_metadata jsonb := '{}'::jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_actor_id AND account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Active actor identity is required' USING ERRCODE = '42501';
  END IF;
  IF v_supplier_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.suppliers WHERE id = v_supplier_id
  ) THEN
    v_supplier_id := NULL;
  END IF;

  IF p_action = 'authorization.permission_denied' THEN
    IF NOT EXISTS (SELECT 1 FROM public.permissions WHERE key = p_detail) THEN
      RAISE EXCEPTION 'Unknown permission audit detail' USING ERRCODE = '22023';
    END IF;
    v_resource_type := 'permission';
    v_resource_id := p_detail;
    v_metadata := jsonb_build_object('permission', p_detail);
  ELSIF p_action = 'authorization.mfa_denied' THEN
    v_resource_type := 'admin_operation';
  ELSIF p_action = 'authorization.operation_denied'
    AND p_detail IN (
      'account.suspend',
      'user.role_assigned',
      'user.role_removed',
      'supplier.member_role_assigned',
      'branch.member_role_assigned',
      'supplier.member_revoked',
      'branch.member_revoked'
    ) THEN
    v_resource_type := 'security_operation';
    v_resource_id := p_detail;
    v_metadata := jsonb_build_object('operation', p_detail);
  ELSE
    RAISE EXCEPTION 'Unsupported authorization audit event' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, v_supplier_id, p_action, v_resource_type, v_resource_id,
    p_request_id, 'denied', v_metadata
  );
  RETURN true;
END
$$;

REVOKE INSERT ON public.audit_logs FROM aelpg_app;
REVOKE ALL ON FUNCTION public.aelpg_record_authz_denial(text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_record_authz_denial(text, text, text, uuid) TO aelpg_app;
