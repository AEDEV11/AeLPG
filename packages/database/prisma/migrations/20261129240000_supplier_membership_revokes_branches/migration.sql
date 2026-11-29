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
      JOIN public.supplier_members supplier_membership
        ON supplier_membership.user_id = actor.id
       AND supplier_membership.supplier_id = bm.supplier_id
       AND supplier_membership.status = 'ACTIVE'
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

CREATE OR REPLACE FUNCTION public.aelpg_revoke_supplier_member(
  p_target_user_id uuid,
  p_supplier_id uuid,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_member_id uuid;
BEGIN
  IF NOT public.aelpg_has_supplier_permission('member.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  SELECT sm.id INTO v_member_id
  FROM public.supplier_members sm
  WHERE sm.supplier_id = p_supplier_id AND sm.user_id = p_target_user_id AND sm.status = 'ACTIVE';
  IF v_member_id IS NULL THEN RETURN false; END IF;

  IF NOT public.aelpg_has_global_permission('role.assign.platform')
    AND EXISTS (
      SELECT 1 FROM public.supplier_member_roles smr
      JOIN public.roles r ON r.id = smr.role_id
      WHERE smr.supplier_member_id = v_member_id AND r.key = 'SUPPLIER_OWNER'
    )
    AND (
      SELECT count(*) FROM public.supplier_members active_member
      JOIN public.supplier_member_roles owner_role ON owner_role.supplier_member_id = active_member.id
      JOIN public.roles owner ON owner.id = owner_role.role_id AND owner.key = 'SUPPLIER_OWNER'
      WHERE active_member.supplier_id = p_supplier_id AND active_member.status = 'ACTIVE'
    ) <= 1 THEN
    RAISE EXCEPTION 'The last active supplier owner cannot be revoked' USING ERRCODE = '42501';
  END IF;

  UPDATE public.supplier_members
  SET status = 'REVOKED', revoked_at = now(), updated_at = now()
  WHERE id = v_member_id;

  WITH revoked_branches AS (
    UPDATE public.branch_members
    SET status = 'REVOKED', revoked_at = now()
    WHERE supplier_id = p_supplier_id
      AND user_id = p_target_user_id
      AND status = 'ACTIVE'
    RETURNING branch_id
  )
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  )
  SELECT
    v_actor_id, p_supplier_id, 'branch.member_revoked', 'branch_member',
    p_target_user_id::text, p_request_id, 'success',
    jsonb_build_object('branch_id', revoked_branches.branch_id, 'source', 'supplier_membership_revoked')
  FROM revoked_branches;

  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.member_revoked', 'supplier_member',
    p_target_user_id::text, p_request_id, 'success', '{}'::jsonb
  );
  RETURN true;
END
$$;

GRANT EXECUTE ON FUNCTION public.aelpg_has_branch_permission(text, uuid, uuid) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_revoke_supplier_member(uuid, uuid, text) TO aelpg_app;
