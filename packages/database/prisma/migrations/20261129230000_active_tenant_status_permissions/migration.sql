CREATE OR REPLACE FUNCTION public.aelpg_has_supplier_permission(
  p_permission_key text,
  p_supplier_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT public.aelpg_has_global_permission(p_permission_key)
    OR EXISTS (
      SELECT 1
      FROM public.profiles actor
      JOIN public.supplier_members sm ON sm.user_id = actor.id
      JOIN public.suppliers supplier
        ON supplier.id = sm.supplier_id AND supplier.status = 'ACTIVE'
      JOIN public.supplier_member_roles smr
        ON smr.supplier_member_id = sm.id
       AND smr.supplier_id = sm.supplier_id
      JOIN public.roles r ON r.id = smr.role_id AND r.scope = smr.role_scope
      JOIN public.role_permissions rp ON rp.role_id = r.id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE actor.id = public.aelpg_current_user_id()
        AND actor.account_status = 'ACTIVE'
        AND sm.supplier_id = p_supplier_id
        AND sm.status = 'ACTIVE'
        AND p.key = p_permission_key
    )
$$;

CREATE OR REPLACE FUNCTION public.aelpg_has_branch_permission(
  p_permission_key text,
  p_branch_id uuid,
  p_supplier_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT public.aelpg_has_supplier_permission(p_permission_key, p_supplier_id)
    OR EXISTS (
      SELECT 1
      FROM public.profiles actor
      JOIN public.branch_members bm ON bm.user_id = actor.id
      JOIN public.branches branch
        ON branch.id = bm.branch_id
       AND branch.supplier_id = bm.supplier_id
       AND branch.status = 'ACTIVE'
      JOIN public.suppliers supplier
        ON supplier.id = bm.supplier_id AND supplier.status = 'ACTIVE'
      JOIN public.roles r ON r.id = bm.role_id AND r.scope = bm.role_scope
      JOIN public.role_permissions rp ON rp.role_id = r.id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE actor.id = public.aelpg_current_user_id()
        AND actor.account_status = 'ACTIVE'
        AND bm.branch_id = p_branch_id
        AND bm.supplier_id = p_supplier_id
        AND bm.status = 'ACTIVE'
        AND p.key = p_permission_key
    )
$$;

CREATE OR REPLACE FUNCTION public.aelpg_assign_branch_member(
  p_target_user_id uuid,
  p_supplier_id uuid,
  p_branch_id uuid,
  p_role_key text,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_role_id uuid;
  v_changed boolean := false;
BEGIN
  IF p_target_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Users cannot assign branch roles to themselves' USING ERRCODE = '42501';
  END IF;
  SELECT id INTO v_role_id FROM public.roles WHERE key = p_role_key AND scope = 'BRANCH';
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Unknown branch role' USING ERRCODE = 'P0002'; END IF;
  IF NOT public.aelpg_has_branch_permission('member.manage', p_branch_id, p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this branch' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.suppliers WHERE id = p_supplier_id AND status = 'ACTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.branches
    WHERE id = p_branch_id AND supplier_id = p_supplier_id AND status = 'ACTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_target_user_id AND account_status = 'ACTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.supplier_members
    WHERE supplier_id = p_supplier_id AND user_id = p_target_user_id AND status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Branch, supplier, supplier membership, or target user is not active' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.branch_members (
    id, supplier_id, branch_id, user_id, role_id, role_scope, status,
    assigned_by_id, created_at, revoked_at
  ) VALUES (
    gen_random_uuid(), p_supplier_id, p_branch_id, p_target_user_id, v_role_id,
    'BRANCH', 'ACTIVE', v_actor_id, now(), NULL
  )
  ON CONFLICT (branch_id, user_id) DO UPDATE SET
    role_id = EXCLUDED.role_id, role_scope = 'BRANCH', status = 'ACTIVE',
    assigned_by_id = EXCLUDED.assigned_by_id, revoked_at = NULL
  WHERE branch_members.role_id <> EXCLUDED.role_id OR branch_members.status <> 'ACTIVE'
  RETURNING true INTO v_changed;
  IF NOT COALESCE(v_changed, false) THEN RETURN false; END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'branch.member_role_assigned', 'branch_member',
    p_target_user_id::text, p_request_id, 'success',
    jsonb_build_object('branch_id', p_branch_id, 'role_key', p_role_key)
  );
  RETURN true;
END
$$;

GRANT EXECUTE ON FUNCTION public.aelpg_has_supplier_permission(text, uuid) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_has_branch_permission(text, uuid, uuid) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_assign_branch_member(uuid, uuid, uuid, text, text) TO aelpg_app;
