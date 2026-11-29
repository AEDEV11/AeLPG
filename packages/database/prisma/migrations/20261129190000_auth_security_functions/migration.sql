-- The runtime role is deliberately unable to write roles, memberships, or audit rows
-- directly. These narrowly-scoped functions enforce the actor and tenant checks.

CREATE OR REPLACE FUNCTION public.aelpg_has_global_permission(p_permission_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles actor
    JOIN public.user_roles ur ON ur.user_id = actor.id AND ur.role_scope = 'PLATFORM'
    JOIN public.roles r ON r.id = ur.role_id AND r.scope = ur.role_scope
    JOIN public.role_permissions rp ON rp.role_id = r.id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE actor.id = public.aelpg_current_user_id()
      AND actor.account_status = 'ACTIVE'
      AND p.key = p_permission_key
  )
$$;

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

CREATE OR REPLACE FUNCTION public.aelpg_register_profile(
  p_user_id uuid,
  p_email text,
  p_first_name text,
  p_last_name text
)
RETURNS void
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
    p_user_id,
    lower(btrim(p_email)),
    btrim(p_first_name),
    btrim(p_last_name),
    'PENDING_VERIFICATION',
    'en',
    now(),
    now()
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
  )
  VALUES (
    p_user_id, 'account.registration_requested', 'profile', p_user_id::text, 'success',
    jsonb_build_object('source', 'supabase_auth')
  );
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_activate_profile(p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_user_id uuid := public.aelpg_current_user_id();
  v_previous_status public.account_status;
  v_previous_email text;
BEGIN
  SELECT account_status, email INTO v_previous_status, v_previous_email
  FROM public.profiles
  WHERE id = v_user_id;
  IF NOT FOUND OR v_previous_status IN ('SUSPENDED', 'DEACTIVATED') THEN
    RETURN false;
  END IF;

  UPDATE public.profiles
  SET email = lower(btrim(p_email)),
      account_status = 'ACTIVE',
      updated_at = now()
  WHERE id = v_user_id;

  IF v_previous_status = 'PENDING_VERIFICATION' THEN
    INSERT INTO public.audit_logs (
      actor_user_id, action, resource_type, resource_id, outcome, metadata
    ) VALUES (
      v_user_id, 'account.email_verified', 'profile', v_user_id::text, 'success',
      jsonb_build_object('source', 'supabase_auth')
    );
  ELSIF v_previous_email IS DISTINCT FROM lower(btrim(p_email)) THEN
    INSERT INTO public.audit_logs (
      actor_user_id, action, resource_type, resource_id, outcome, metadata
    ) VALUES (
      v_user_id, 'account.email_updated', 'profile', v_user_id::text, 'success',
      jsonb_build_object('source', 'supabase_auth')
    );
  END IF;
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_assign_user_role(
  p_target_user_id uuid,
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
  v_role_scope public.role_scope;
  v_permission text;
BEGIN
  IF p_target_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Users cannot assign roles to themselves' USING ERRCODE = '42501';
  END IF;
  SELECT id, scope INTO v_role_id, v_role_scope FROM public.roles WHERE key = p_role_key;
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Unknown role' USING ERRCODE = 'P0002'; END IF;
  IF p_role_key = 'SUPER_ADMIN' THEN
    RAISE EXCEPTION 'SUPER_ADMIN can only be provisioned by the restricted CLI' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_target_user_id AND account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Target user is not active' USING ERRCODE = 'P0002';
  END IF;

  v_permission := CASE
    WHEN v_role_scope = 'PLATFORM' THEN 'role.assign.platform'
    WHEN v_role_scope = 'CUSTOMER' THEN 'role.assign'
    ELSE NULL
  END;
  IF v_permission IS NULL OR NOT public.aelpg_has_global_permission(v_permission) THEN
    RAISE EXCEPTION 'Role assignment is outside the actor permission scope' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.user_roles (user_id, role_id, role_scope, assigned_by_id)
  VALUES (p_target_user_id, v_role_id, v_role_scope, v_actor_id)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, 'user.role_assigned', 'user_role', p_target_user_id::text, p_request_id, 'success',
    jsonb_build_object('role_key', p_role_key)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_remove_user_role(
  p_target_user_id uuid,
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
  v_role_scope public.role_scope;
  v_permission text;
BEGIN
  IF p_target_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Users cannot remove their own roles' USING ERRCODE = '42501';
  END IF;
  SELECT id, scope INTO v_role_id, v_role_scope FROM public.roles WHERE key = p_role_key;
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Unknown role' USING ERRCODE = 'P0002'; END IF;
  IF p_role_key = 'SUPER_ADMIN' THEN
    RAISE EXCEPTION 'SUPER_ADMIN can only be changed by the restricted CLI' USING ERRCODE = '42501';
  END IF;
  v_permission := CASE
    WHEN v_role_scope = 'PLATFORM' THEN 'role.assign.platform'
    WHEN v_role_scope = 'CUSTOMER' THEN 'role.assign'
    ELSE NULL
  END;
  IF v_permission IS NULL OR NOT public.aelpg_has_global_permission(v_permission) THEN
    RAISE EXCEPTION 'Role removal is outside the actor permission scope' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.user_roles WHERE user_id = p_target_user_id AND role_id = v_role_id;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, 'user.role_removed', 'user_role', p_target_user_id::text, p_request_id, 'success',
    jsonb_build_object('role_key', p_role_key)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_assign_supplier_member(
  p_target_user_id uuid,
  p_supplier_id uuid,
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
  v_member_id uuid;
  v_membership_changed boolean := false;
  v_role_added boolean := false;
BEGIN
  IF p_target_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Users cannot assign supplier roles to themselves' USING ERRCODE = '42501';
  END IF;
  SELECT id INTO v_role_id FROM public.roles WHERE key = p_role_key AND scope = 'SUPPLIER';
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Unknown supplier role' USING ERRCODE = 'P0002'; END IF;
  IF p_role_key = 'SUPPLIER_OWNER'
    AND NOT public.aelpg_has_global_permission('role.assign.platform') THEN
    RAISE EXCEPTION 'Supplier owner assignment requires platform provisioning' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aelpg_has_supplier_permission('member.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.suppliers WHERE id = p_supplier_id AND status = 'ACTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_target_user_id AND account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Supplier or target user is not active' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.supplier_members (
    id, supplier_id, user_id, status, invited_by_id, created_at, updated_at, revoked_at
  ) VALUES (
    gen_random_uuid(), p_supplier_id, p_target_user_id, 'ACTIVE', v_actor_id, now(), now(), NULL
  )
  ON CONFLICT (supplier_id, user_id) DO UPDATE SET
    status = 'ACTIVE', invited_by_id = EXCLUDED.invited_by_id,
    updated_at = now(), revoked_at = NULL
  WHERE public.supplier_members.status <> 'ACTIVE'
  RETURNING id INTO v_member_id;
  v_membership_changed := FOUND;
  IF v_member_id IS NULL THEN
    SELECT id INTO v_member_id FROM public.supplier_members
    WHERE supplier_id = p_supplier_id AND user_id = p_target_user_id;
  END IF;

  INSERT INTO public.supplier_member_roles (
    supplier_member_id, supplier_id, role_id, role_scope, assigned_by_id, assigned_at
  ) VALUES (v_member_id, p_supplier_id, v_role_id, 'SUPPLIER', v_actor_id, now())
  ON CONFLICT DO NOTHING;
  v_role_added := FOUND;
  IF NOT v_membership_changed AND NOT v_role_added THEN RETURN false; END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.member_role_assigned', 'supplier_member',
    p_target_user_id::text, p_request_id, 'success', jsonb_build_object('role_key', p_role_key)
  );
  RETURN true;
END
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
    SELECT 1 FROM public.branches
    WHERE id = p_branch_id AND supplier_id = p_supplier_id AND status = 'ACTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_target_user_id AND account_status = 'ACTIVE'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.supplier_members
    WHERE supplier_id = p_supplier_id AND user_id = p_target_user_id AND status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Branch, supplier membership, or target user is not active' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.branch_members (
    id, supplier_id, branch_id, user_id, role_id, role_scope, status, assigned_by_id, created_at, revoked_at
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
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.member_revoked', 'supplier_member',
    p_target_user_id::text, p_request_id, 'success', '{}'::jsonb
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_revoke_branch_member(
  p_target_user_id uuid,
  p_supplier_id uuid,
  p_branch_id uuid,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
BEGIN
  IF NOT public.aelpg_has_branch_permission('member.manage', p_branch_id, p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this branch' USING ERRCODE = '42501';
  END IF;
  UPDATE public.branch_members
  SET status = 'REVOKED', revoked_at = now()
  WHERE user_id = p_target_user_id AND supplier_id = p_supplier_id
    AND branch_id = p_branch_id AND status = 'ACTIVE';
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'branch.member_revoked', 'branch_member',
    p_target_user_id::text, p_request_id, 'success', jsonb_build_object('branch_id', p_branch_id)
  );
  RETURN true;
END
$$;

DROP FUNCTION IF EXISTS public.aelpg_remove_user_role(uuid, text);
REVOKE ALL ON FUNCTION public.aelpg_remove_user_role(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_assign_supplier_member(uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_assign_branch_member(uuid, uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_revoke_supplier_member(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_revoke_branch_member(uuid, uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_assign_user_role(uuid, text) FROM PUBLIC;
DROP FUNCTION public.aelpg_assign_user_role(uuid, text);
REVOKE ALL ON FUNCTION public.aelpg_assign_user_role(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_assign_user_role(uuid, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_remove_user_role(uuid, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_assign_supplier_member(uuid, uuid, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_assign_branch_member(uuid, uuid, uuid, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_revoke_supplier_member(uuid, uuid, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_revoke_branch_member(uuid, uuid, uuid, text) TO aelpg_app;
