INSERT INTO permissions (id, key, description)
VALUES
  (gen_random_uuid(), 'profile.read.own', 'Read the authenticated user profile'),
  (gen_random_uuid(), 'profile.update.own', 'Update the authenticated user profile'),
  (gen_random_uuid(), 'user.read', 'Read user account records'),
  (gen_random_uuid(), 'user.manage', 'Manage user account status'),
  (gen_random_uuid(), 'role.read', 'Read role assignments and role definitions'),
  (gen_random_uuid(), 'role.assign', 'Assign customer and scoped membership roles'),
  (gen_random_uuid(), 'role.assign.platform', 'Assign platform roles except SUPER_ADMIN'),
  (gen_random_uuid(), 'permission.read', 'Read permission definitions'),
  (gen_random_uuid(), 'supplier.read', 'Read an authorized supplier'),
  (gen_random_uuid(), 'supplier.manage', 'Manage an authorized supplier'),
  (gen_random_uuid(), 'supplier.verify', 'Review supplier verification'),
  (gen_random_uuid(), 'branch.read', 'Read an authorized branch'),
  (gen_random_uuid(), 'branch.manage', 'Manage an authorized branch'),
  (gen_random_uuid(), 'member.read', 'Read authorized supplier or branch memberships'),
  (gen_random_uuid(), 'member.invite', 'Invite a supplier member'),
  (gen_random_uuid(), 'member.manage', 'Manage authorized supplier or branch memberships'),
  (gen_random_uuid(), 'audit.read', 'Read authorized audit records'),
  (gen_random_uuid(), 'settings.manage', 'Manage platform or supplier settings')
ON CONFLICT (key) DO NOTHING;

INSERT INTO roles (id, key, name, scope, description)
VALUES
  (gen_random_uuid(), 'SUPER_ADMIN', 'Super administrator', 'PLATFORM', 'Platform-wide emergency and bootstrap administration'),
  (gen_random_uuid(), 'PLATFORM_ADMIN', 'Platform administrator', 'PLATFORM', 'Platform operations administrator'),
  (gen_random_uuid(), 'FINANCE_ADMIN', 'Finance administrator', 'PLATFORM', 'Finance administration'),
  (gen_random_uuid(), 'COMPLIANCE_OFFICER', 'Compliance officer', 'PLATFORM', 'Supplier compliance review'),
  (gen_random_uuid(), 'SUPPORT_ADMIN', 'Support administrator', 'PLATFORM', 'Customer and supplier support'),
  (gen_random_uuid(), 'MARKETING_ADMIN', 'Marketing administrator', 'PLATFORM', 'Platform marketing operations'),
  (gen_random_uuid(), 'AUDITOR', 'Auditor', 'PLATFORM', 'Read-only audit access'),
  (gen_random_uuid(), 'SUPPLIER_OWNER', 'Supplier owner', 'SUPPLIER', 'Owner of one supplier tenant'),
  (gen_random_uuid(), 'SUPPLIER_ADMIN', 'Supplier administrator', 'SUPPLIER', 'Administrator for one supplier tenant'),
  (gen_random_uuid(), 'INVENTORY_MANAGER', 'Inventory manager', 'SUPPLIER', 'Supplier inventory role reserved for Phase 4'),
  (gen_random_uuid(), 'SALES_PERSONNEL', 'Sales personnel', 'SUPPLIER', 'Supplier sales role reserved for later phases'),
  (gen_random_uuid(), 'DISPATCHER', 'Dispatcher', 'SUPPLIER', 'Supplier dispatch role reserved for Phase 7'),
  (gen_random_uuid(), 'DELIVERY_PERSONNEL', 'Delivery personnel', 'SUPPLIER', 'Supplier delivery role reserved for Phase 7'),
  (gen_random_uuid(), 'ACCOUNTANT', 'Accountant', 'SUPPLIER', 'Supplier accounting role reserved for Phase 8'),
  (gen_random_uuid(), 'BRANCH_MANAGER', 'Branch manager', 'BRANCH', 'Manager scoped to one branch'),
  (gen_random_uuid(), 'CUSTOMER', 'Customer', 'CUSTOMER', 'Default customer role'),
  (gen_random_uuid(), 'BUSINESS_CUSTOMER', 'Business customer', 'CUSTOMER', 'Business customer role reserved for later phases'),
  (gen_random_uuid(), 'BUSINESS_ACCOUNT_MANAGER', 'Business account manager', 'CUSTOMER', 'Business account role reserved for later phases')
ON CONFLICT (key) DO NOTHING;

WITH role_grants(role_key, permission_key) AS (
  VALUES
    ('PLATFORM_ADMIN', 'user.read'),
    ('PLATFORM_ADMIN', 'user.manage'),
    ('PLATFORM_ADMIN', 'role.read'),
    ('PLATFORM_ADMIN', 'role.assign'),
    ('PLATFORM_ADMIN', 'permission.read'),
    ('PLATFORM_ADMIN', 'supplier.read'),
    ('PLATFORM_ADMIN', 'supplier.manage'),
    ('PLATFORM_ADMIN', 'supplier.verify'),
    ('PLATFORM_ADMIN', 'branch.read'),
    ('PLATFORM_ADMIN', 'branch.manage'),
    ('PLATFORM_ADMIN', 'member.read'),
    ('PLATFORM_ADMIN', 'member.invite'),
    ('PLATFORM_ADMIN', 'member.manage'),
    ('PLATFORM_ADMIN', 'audit.read'),
    ('PLATFORM_ADMIN', 'settings.manage'),
    ('FINANCE_ADMIN', 'user.read'),
    ('FINANCE_ADMIN', 'audit.read'),
    ('COMPLIANCE_OFFICER', 'supplier.read'),
    ('COMPLIANCE_OFFICER', 'supplier.verify'),
    ('COMPLIANCE_OFFICER', 'branch.read'),
    ('COMPLIANCE_OFFICER', 'member.read'),
    ('COMPLIANCE_OFFICER', 'audit.read'),
    ('SUPPORT_ADMIN', 'user.read'),
    ('SUPPORT_ADMIN', 'supplier.read'),
    ('SUPPORT_ADMIN', 'branch.read'),
    ('SUPPORT_ADMIN', 'member.read'),
    ('SUPPORT_ADMIN', 'audit.read'),
    ('MARKETING_ADMIN', 'supplier.read'),
    ('MARKETING_ADMIN', 'branch.read'),
    ('AUDITOR', 'user.read'),
    ('AUDITOR', 'role.read'),
    ('AUDITOR', 'permission.read'),
    ('AUDITOR', 'supplier.read'),
    ('AUDITOR', 'branch.read'),
    ('AUDITOR', 'member.read'),
    ('AUDITOR', 'audit.read'),
    ('SUPPLIER_OWNER', 'supplier.read'),
    ('SUPPLIER_OWNER', 'supplier.manage'),
    ('SUPPLIER_OWNER', 'branch.read'),
    ('SUPPLIER_OWNER', 'branch.manage'),
    ('SUPPLIER_OWNER', 'member.read'),
    ('SUPPLIER_OWNER', 'member.invite'),
    ('SUPPLIER_OWNER', 'member.manage'),
    ('SUPPLIER_OWNER', 'settings.manage'),
    ('SUPPLIER_ADMIN', 'supplier.read'),
    ('SUPPLIER_ADMIN', 'branch.read'),
    ('SUPPLIER_ADMIN', 'branch.manage'),
    ('SUPPLIER_ADMIN', 'member.read'),
    ('SUPPLIER_ADMIN', 'member.invite'),
    ('SUPPLIER_ADMIN', 'member.manage'),
    ('INVENTORY_MANAGER', 'supplier.read'),
    ('INVENTORY_MANAGER', 'branch.read'),
    ('SALES_PERSONNEL', 'supplier.read'),
    ('SALES_PERSONNEL', 'branch.read'),
    ('DISPATCHER', 'supplier.read'),
    ('DISPATCHER', 'branch.read'),
    ('DELIVERY_PERSONNEL', 'supplier.read'),
    ('ACCOUNTANT', 'supplier.read'),
    ('BRANCH_MANAGER', 'branch.read'),
    ('BRANCH_MANAGER', 'branch.manage'),
    ('BRANCH_MANAGER', 'member.read'),
    ('BRANCH_MANAGER', 'member.manage'),
    ('CUSTOMER', 'profile.read.own'),
    ('CUSTOMER', 'profile.update.own'),
    ('BUSINESS_CUSTOMER', 'profile.read.own'),
    ('BUSINESS_CUSTOMER', 'profile.update.own'),
    ('BUSINESS_ACCOUNT_MANAGER', 'profile.read.own'),
    ('BUSINESS_ACCOUNT_MANAGER', 'profile.update.own')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT role_row.id, permission_row.id
FROM role_grants grant_row
JOIN roles role_row ON role_row.key = grant_row.role_key
JOIN permissions permission_row ON permission_row.key = grant_row.permission_key
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT role_row.id, permission_row.id
FROM roles role_row
CROSS JOIN permissions permission_row
WHERE role_row.key = 'SUPER_ADMIN'
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.aelpg_current_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
PARALLEL SAFE
AS $$
  SELECT NULLIF(current_setting('aelpg.user_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION public.aelpg_has_global_permission(p_permission_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id AND r.scope = ur.role_scope
    JOIN public.role_permissions rp ON rp.role_id = r.id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE ur.user_id = public.aelpg_current_user_id()
      AND ur.role_scope = 'PLATFORM'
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
      FROM public.supplier_members sm
      JOIN public.supplier_member_roles smr
        ON smr.supplier_member_id = sm.id
       AND smr.supplier_id = sm.supplier_id
      JOIN public.roles r ON r.id = smr.role_id AND r.scope = smr.role_scope
      JOIN public.role_permissions rp ON rp.role_id = r.id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE sm.user_id = public.aelpg_current_user_id()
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
      FROM public.branch_members bm
      JOIN public.roles r ON r.id = bm.role_id AND r.scope = bm.role_scope
      JOIN public.role_permissions rp ON rp.role_id = r.id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE bm.user_id = public.aelpg_current_user_id()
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

  SELECT id INTO v_customer_role_id
  FROM public.roles
  WHERE key = 'CUSTOMER' AND scope = 'CUSTOMER';

  IF v_customer_role_id IS NULL THEN
    RAISE EXCEPTION 'Default customer role is not seeded';
  END IF;

  INSERT INTO public.profiles (
    id, email, first_name, last_name, account_status, preferred_language
  )
  VALUES (
    p_user_id,
    lower(btrim(p_email)),
    btrim(p_first_name),
    btrim(p_last_name),
    'PENDING_VERIFICATION',
    'en'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role_id, role_scope, assigned_by_id)
  VALUES (p_user_id, v_customer_role_id, 'CUSTOMER', p_user_id)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (p_user_id)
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
BEGIN
  UPDATE public.profiles
  SET email = lower(btrim(p_email)),
      account_status = 'ACTIVE',
      updated_at = now()
  WHERE id = v_user_id
    AND account_status = 'PENDING_VERIFICATION';

  IF FOUND THEN
    INSERT INTO public.audit_logs (
      actor_user_id, action, resource_type, resource_id, outcome, metadata
    )
    VALUES (
      v_user_id, 'account.email_verified', 'profile', v_user_id::text, 'success',
      jsonb_build_object('source', 'supabase_auth')
    );
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = v_user_id
      AND account_status = 'ACTIVE'
      AND email = lower(btrim(p_email))
  );
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_assign_user_role(
  p_target_user_id uuid,
  p_role_key text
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
    RAISE EXCEPTION 'Users cannot assign roles to themselves'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, scope INTO v_role_id, v_role_scope
  FROM public.roles
  WHERE key = p_role_key;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Unknown role';
  END IF;

  IF p_role_key = 'SUPER_ADMIN' THEN
    RAISE EXCEPTION 'SUPER_ADMIN can only be provisioned by the restricted CLI'
      USING ERRCODE = '42501';
  END IF;

  v_permission := CASE
    WHEN v_role_scope = 'PLATFORM' THEN 'role.assign.platform'
    WHEN v_role_scope = 'CUSTOMER' THEN 'role.assign'
    ELSE NULL
  END;

  IF v_permission IS NULL OR NOT public.aelpg_has_global_permission(v_permission) THEN
    RAISE EXCEPTION 'Role assignment is outside the actor permission scope'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.user_roles (user_id, role_id, role_scope, assigned_by_id)
  VALUES (p_target_user_id, v_role_id, v_role_scope, v_actor_id)
  ON CONFLICT DO NOTHING;

  IF FOUND THEN
    INSERT INTO public.audit_logs (
      actor_user_id, action, resource_type, resource_id, outcome, metadata
    )
    VALUES (
      v_actor_id, 'user.role_assigned', 'user_role', p_target_user_id::text, 'success',
      jsonb_build_object('role_key', p_role_key)
    );
    RETURN true;
  END IF;

  RETURN false;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_suspend_profile(
  p_target_user_id uuid,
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
  IF p_target_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Users cannot suspend their own account'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.aelpg_has_global_permission('user.manage') THEN
    RAISE EXCEPTION 'Permission denied'
      USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id AND r.scope = ur.role_scope
    WHERE ur.user_id = p_target_user_id
      AND r.key = 'SUPER_ADMIN'
  ) AND NOT public.aelpg_has_global_permission('role.assign.platform') THEN
    RAISE EXCEPTION 'Only SUPER_ADMIN can suspend a SUPER_ADMIN account'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
  SET account_status = 'SUSPENDED',
      updated_at = now()
  WHERE id = p_target_user_id
    AND account_status <> 'DEACTIVATED';

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, action, resource_type, resource_id, request_id, outcome, metadata
  )
  VALUES (
    v_actor_id, 'user.account_suspended', 'profile', p_target_user_id::text, p_request_id, 'success',
    '{}'::jsonb
  );

  RETURN true;
END
$$;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE supplier_member_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branch_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_read_own_or_admin
  ON profiles FOR SELECT TO aelpg_app
  USING (id = public.aelpg_current_user_id() OR public.aelpg_has_global_permission('user.read'));
CREATE POLICY profiles_insert_pending_self
  ON profiles FOR INSERT TO aelpg_app
  WITH CHECK (
    id = public.aelpg_current_user_id()
    AND account_status = 'PENDING_VERIFICATION'
  );
CREATE POLICY profiles_update_own
  ON profiles FOR UPDATE TO aelpg_app
  USING (id = public.aelpg_current_user_id())
  WITH CHECK (id = public.aelpg_current_user_id());

CREATE POLICY roles_read
  ON roles FOR SELECT TO aelpg_app USING (true);
CREATE POLICY permissions_read
  ON permissions FOR SELECT TO aelpg_app USING (true);
CREATE POLICY role_permissions_read
  ON role_permissions FOR SELECT TO aelpg_app USING (true);
CREATE POLICY user_roles_read_own_or_authorized
  ON user_roles FOR SELECT TO aelpg_app
  USING (
    user_id = public.aelpg_current_user_id()
    OR public.aelpg_has_global_permission('role.read')
  );
CREATE POLICY user_preferences_own
  ON user_preferences FOR ALL TO aelpg_app
  USING (user_id = public.aelpg_current_user_id())
  WITH CHECK (user_id = public.aelpg_current_user_id());

CREATE POLICY suppliers_read_authorized
  ON suppliers FOR SELECT TO aelpg_app
  USING (public.aelpg_has_supplier_permission('supplier.read', id));
CREATE POLICY supplier_members_read_authorized
  ON supplier_members FOR SELECT TO aelpg_app
  USING (
    user_id = public.aelpg_current_user_id()
    OR public.aelpg_has_supplier_permission('member.read', supplier_id)
  );
CREATE POLICY supplier_member_roles_read_authorized
  ON supplier_member_roles FOR SELECT TO aelpg_app
  USING (
    EXISTS (
      SELECT 1
      FROM public.supplier_members sm
      WHERE sm.id = supplier_member_id
        AND sm.supplier_id = supplier_id
        AND sm.user_id = public.aelpg_current_user_id()
    )
    OR public.aelpg_has_supplier_permission('member.read', supplier_id)
  );
CREATE POLICY branches_read_authorized
  ON branches FOR SELECT TO aelpg_app
  USING (public.aelpg_has_branch_permission('branch.read', id, supplier_id));
CREATE POLICY branch_members_read_authorized
  ON branch_members FOR SELECT TO aelpg_app
  USING (
    user_id = public.aelpg_current_user_id()
    OR public.aelpg_has_branch_permission('member.read', branch_id, supplier_id)
  );

CREATE POLICY audit_logs_read_authorized
  ON audit_logs FOR SELECT TO aelpg_app
  USING (
    public.aelpg_has_global_permission('audit.read')
    OR (supplier_id IS NOT NULL AND public.aelpg_has_supplier_permission('audit.read', supplier_id))
  );
CREATE POLICY audit_logs_insert_own_actor
  ON audit_logs FOR INSERT TO aelpg_app
  WITH CHECK (actor_user_id = public.aelpg_current_user_id());

REVOKE INSERT, UPDATE, DELETE ON profiles FROM aelpg_app;
GRANT INSERT ON profiles TO aelpg_app;
GRANT UPDATE (first_name, last_name, phone_number, avatar_url, preferred_language, updated_at)
  ON profiles TO aelpg_app;
REVOKE INSERT, UPDATE, DELETE ON roles, permissions, role_permissions, user_roles,
  suppliers, supplier_members, supplier_member_roles, branches, branch_members
  FROM aelpg_app;
REVOKE UPDATE, DELETE ON user_preferences FROM aelpg_app;
GRANT INSERT, UPDATE ON user_preferences TO aelpg_app;
REVOKE UPDATE, DELETE ON audit_logs FROM aelpg_app;
GRANT INSERT ON audit_logs TO aelpg_app;

REVOKE ALL ON FUNCTION public.aelpg_current_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_has_global_permission(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_has_supplier_permission(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_has_branch_permission(text, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_register_profile(uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_activate_profile(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_assign_user_role(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_suspend_profile(uuid, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.aelpg_current_user_id() TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_has_global_permission(text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_has_supplier_permission(text, uuid) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_has_branch_permission(text, uuid, uuid) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_register_profile(uuid, text, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_activate_profile(text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_assign_user_role(uuid, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_suspend_profile(uuid, text) TO aelpg_app;
