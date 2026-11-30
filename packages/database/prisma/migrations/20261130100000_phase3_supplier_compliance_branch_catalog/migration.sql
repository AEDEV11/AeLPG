CREATE TYPE public.supplier_application_status AS ENUM (
  'DRAFT', 'SUBMITTED', 'NEEDS_CHANGES', 'APPROVED', 'REJECTED'
);
CREATE TYPE public.compliance_record_status AS ENUM (
  'PENDING', 'VERIFIED', 'NEEDS_CHANGES', 'REJECTED'
);
CREATE TYPE public.product_status AS ENUM ('ACTIVE', 'ARCHIVED');

ALTER TABLE public.suppliers
  ADD COLUMN legal_name varchar(200),
  ADD COLUMN contact_email varchar(320),
  ADD COLUMN contact_phone varchar(32),
  ADD COLUMN registered_address varchar(500),
  ADD COLUMN application_status public.supplier_application_status NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN submitted_at timestamptz(6),
  ADD COLUMN reviewed_at timestamptz(6),
  ADD COLUMN reviewed_by_id uuid,
  ADD COLUMN review_reason varchar(1000);

UPDATE public.suppliers
SET application_status = CASE
  WHEN status = 'PENDING_VERIFICATION' THEN 'SUBMITTED'::public.supplier_application_status
  WHEN status = 'SUSPENDED' THEN 'REJECTED'::public.supplier_application_status
  ELSE 'APPROVED'::public.supplier_application_status
END,
submitted_at = CASE WHEN status = 'PENDING_VERIFICATION' THEN created_at ELSE NULL END;

ALTER TABLE public.suppliers ALTER COLUMN application_status SET DEFAULT 'DRAFT';
ALTER TABLE public.suppliers
  ADD CONSTRAINT suppliers_reviewed_by_id_fkey
  FOREIGN KEY (reviewed_by_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.branches
  ADD COLUMN address_line varchar(240),
  ADD COLUMN barangay varchar(120),
  ADD COLUMN city varchar(120),
  ADD COLUMN province varchar(120),
  ADD COLUMN postal_code varchar(16),
  ADD COLUMN phone_number varchar(32);

CREATE TABLE public.compliance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  category varchar(80) NOT NULL,
  display_name varchar(160) NOT NULL,
  reference_number varchar(120),
  issued_at date,
  expires_at date,
  status public.compliance_record_status NOT NULL DEFAULT 'PENDING',
  review_note varchar(1000),
  reviewed_at timestamptz(6),
  reviewed_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT compliance_records_category_nonempty CHECK (length(btrim(category)) > 0),
  CONSTRAINT compliance_records_name_nonempty CHECK (length(btrim(display_name)) > 0),
  CONSTRAINT compliance_records_dates_ordered CHECK (
    issued_at IS NULL OR expires_at IS NULL OR expires_at >= issued_at
  )
);
CREATE INDEX compliance_records_supplier_status_expiry_idx
  ON public.compliance_records (supplier_id, status, expires_at);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku varchar(80) NOT NULL UNIQUE,
  brand varchar(120) NOT NULL,
  display_name varchar(160) NOT NULL,
  capacity_kg numeric(6, 2) NOT NULL CHECK (capacity_kg > 0),
  status public.product_status NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT products_sku_nonempty CHECK (length(btrim(sku)) > 0),
  CONSTRAINT products_brand_nonempty CHECK (length(btrim(brand)) > 0),
  CONSTRAINT products_name_nonempty CHECK (length(btrim(display_name)) > 0)
);
CREATE INDEX products_status_brand_name_idx ON public.products (status, brand, display_name);

CREATE TABLE public.supplier_products (
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (supplier_id, product_id)
);
CREATE INDEX supplier_products_product_active_idx
  ON public.supplier_products (product_id, is_active);

INSERT INTO public.permissions (id, key, description)
VALUES (gen_random_uuid(), 'catalog.manage', 'Manage the shared catalog or a supplier catalog')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'catalog.manage'
WHERE r.key IN ('SUPER_ADMIN', 'PLATFORM_ADMIN', 'SUPPLIER_OWNER', 'SUPPLIER_ADMIN')
ON CONFLICT DO NOTHING;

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
      JOIN public.suppliers supplier ON supplier.id = sm.supplier_id
      JOIN public.supplier_member_roles smr
        ON smr.supplier_member_id = sm.id AND smr.supplier_id = sm.supplier_id
      JOIN public.roles r ON r.id = smr.role_id AND r.scope = smr.role_scope
      JOIN public.role_permissions rp ON rp.role_id = r.id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE actor.id = public.aelpg_current_user_id()
        AND actor.account_status = 'ACTIVE'
        AND sm.supplier_id = p_supplier_id
        AND sm.status = 'ACTIVE'
        AND p.key = p_permission_key
        AND (
          supplier.status = 'ACTIVE'
          OR (
            supplier.status = 'PENDING_VERIFICATION'
            AND supplier.application_status IN ('DRAFT', 'SUBMITTED', 'NEEDS_CHANGES')
            AND p_permission_key IN (
              'supplier.read', 'supplier.manage', 'branch.read', 'branch.manage',
              'member.read', 'member.invite', 'member.manage', 'catalog.manage'
            )
          )
        )
    )
$$;

ALTER TABLE public.compliance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY compliance_records_read_authorized
  ON public.compliance_records FOR SELECT TO aelpg_app
  USING (public.aelpg_has_supplier_permission('supplier.read', supplier_id));
CREATE POLICY products_read_active_or_catalog_admin
  ON public.products FOR SELECT TO aelpg_app
  USING (
    (status = 'ACTIVE' AND public.aelpg_current_user_id() IS NOT NULL)
    OR public.aelpg_has_global_permission('catalog.manage')
  );
CREATE POLICY supplier_products_read_authorized
  ON public.supplier_products FOR SELECT TO aelpg_app
  USING (
    public.aelpg_has_supplier_permission('supplier.read', supplier_id)
    OR public.aelpg_has_global_permission('catalog.manage')
  );

REVOKE ALL ON public.compliance_records, public.products, public.supplier_products FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.compliance_records, public.products, public.supplier_products FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.compliance_records, public.products, public.supplier_products FROM authenticated';
  END IF;
END
$$;
GRANT SELECT ON public.compliance_records, public.products, public.supplier_products TO aelpg_app;
REVOKE INSERT, UPDATE, DELETE ON public.compliance_records, public.products, public.supplier_products FROM aelpg_app;

CREATE OR REPLACE FUNCTION public.aelpg_create_supplier_application(
  p_name text,
  p_request_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_supplier_id uuid := gen_random_uuid();
  v_owner_role_id uuid;
  v_member_id uuid := gen_random_uuid();
BEGIN
  -- This function is the sole self-service path for granting SUPPLIER_OWNER. The tenant remains
  -- pending until platform review, and the permission helper limits pending access to onboarding.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_actor_id AND account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'An active verified account is required' USING ERRCODE = '42501';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160 THEN
    RAISE EXCEPTION 'Supplier name is invalid' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO v_owner_role_id FROM public.roles WHERE key = 'SUPPLIER_OWNER' AND scope = 'SUPPLIER';
  IF v_owner_role_id IS NULL THEN RAISE EXCEPTION 'Supplier owner role is not configured'; END IF;

  INSERT INTO public.suppliers (id, name, status, application_status, created_at, updated_at)
  VALUES (v_supplier_id, btrim(p_name), 'PENDING_VERIFICATION', 'DRAFT', now(), now());
  INSERT INTO public.supplier_members (
    id, supplier_id, user_id, status, invited_by_id, created_at, updated_at
  ) VALUES (v_member_id, v_supplier_id, v_actor_id, 'ACTIVE', v_actor_id, now(), now());
  INSERT INTO public.supplier_member_roles (
    supplier_member_id, supplier_id, role_id, role_scope, assigned_by_id, assigned_at
  ) VALUES (v_member_id, v_supplier_id, v_owner_role_id, 'SUPPLIER', v_actor_id, now());
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, v_supplier_id, 'supplier.application_created', 'supplier',
    v_supplier_id::text, p_request_id, 'success', '{}'::jsonb
  );
  RETURN v_supplier_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_update_supplier_application(
  p_supplier_id uuid,
  p_name text,
  p_legal_name text,
  p_contact_email text,
  p_contact_phone text,
  p_registered_address text,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_status public.supplier_application_status;
BEGIN
  IF NOT public.aelpg_has_supplier_permission('supplier.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160
    OR p_legal_name IS NULL OR length(btrim(p_legal_name)) NOT BETWEEN 2 AND 200
    OR p_contact_email IS NULL OR length(btrim(p_contact_email)) > 320
    OR btrim(p_contact_email) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
    OR (p_contact_phone IS NOT NULL AND length(btrim(p_contact_phone)) > 32)
    OR p_registered_address IS NULL OR length(btrim(p_registered_address)) NOT BETWEEN 5 AND 500 THEN
    RAISE EXCEPTION 'Supplier application details are invalid' USING ERRCODE = '22023';
  END IF;
  SELECT application_status INTO v_status FROM public.suppliers WHERE id = p_supplier_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Supplier application not found' USING ERRCODE = 'P0002'; END IF;
  IF v_status NOT IN ('DRAFT', 'NEEDS_CHANGES') THEN
    RAISE EXCEPTION 'Supplier application is not editable in its current state' USING ERRCODE = '55000';
  END IF;
  UPDATE public.suppliers
  SET name = btrim(p_name), legal_name = btrim(p_legal_name),
      contact_email = lower(btrim(p_contact_email)),
      contact_phone = nullif(btrim(coalesce(p_contact_phone, '')), ''),
      registered_address = btrim(p_registered_address), updated_at = now()
  WHERE id = p_supplier_id;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.application_updated', 'supplier',
    p_supplier_id::text, p_request_id, 'success', '{}'::jsonb
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_submit_supplier_application(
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
  v_status public.supplier_application_status;
BEGIN
  IF NOT public.aelpg_has_supplier_permission('supplier.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  SELECT application_status INTO v_status FROM public.suppliers WHERE id = p_supplier_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Supplier application not found' USING ERRCODE = 'P0002'; END IF;
  IF v_status NOT IN ('DRAFT', 'NEEDS_CHANGES') THEN
    RAISE EXCEPTION 'Supplier application cannot be submitted in its current state' USING ERRCODE = '55000';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.suppliers
    WHERE id = p_supplier_id
      AND legal_name IS NOT NULL AND length(btrim(legal_name)) >= 2
      AND contact_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
      AND registered_address IS NOT NULL AND length(btrim(registered_address)) >= 5
  ) THEN
    RAISE EXCEPTION 'Complete the legal name, contact email, and registered address before submitting'
      USING ERRCODE = '22023';
  END IF;
  UPDATE public.suppliers SET application_status = 'SUBMITTED', submitted_at = now(),
    reviewed_at = NULL, reviewed_by_id = NULL, review_reason = NULL, updated_at = now()
  WHERE id = p_supplier_id;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.application_submitted', 'supplier',
    p_supplier_id::text, p_request_id, 'success', '{}'::jsonb
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_review_supplier_application(
  p_supplier_id uuid,
  p_decision text,
  p_reason text,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_status public.supplier_application_status;
  v_next public.supplier_application_status;
  v_supplier_status public.supplier_status;
BEGIN
  IF NOT public.aelpg_has_global_permission('supplier.verify') THEN
    RAISE EXCEPTION 'Platform supplier verification permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('APPROVED', 'NEEDS_CHANGES', 'REJECTED')
    OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'Review decision and reason are required' USING ERRCODE = '22023';
  END IF;
  SELECT application_status INTO v_status FROM public.suppliers WHERE id = p_supplier_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Supplier application not found' USING ERRCODE = 'P0002'; END IF;
  IF v_status <> 'SUBMITTED' THEN
    RAISE EXCEPTION 'Only submitted supplier applications can be reviewed' USING ERRCODE = '55000';
  END IF;
  IF p_decision = 'APPROVED' AND NOT EXISTS (
    SELECT 1 FROM public.suppliers
    WHERE id = p_supplier_id AND legal_name IS NOT NULL AND length(btrim(legal_name)) >= 2
      AND contact_email IS NOT NULL
      AND contact_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
      AND registered_address IS NOT NULL AND length(btrim(registered_address)) >= 5
  ) THEN
    RAISE EXCEPTION 'Supplier application details are incomplete' USING ERRCODE = '22023';
  END IF;
  v_next := p_decision::public.supplier_application_status;
  v_supplier_status := CASE p_decision
    WHEN 'APPROVED' THEN 'ACTIVE'::public.supplier_status
    WHEN 'REJECTED' THEN 'SUSPENDED'::public.supplier_status
    ELSE 'PENDING_VERIFICATION'::public.supplier_status
  END;
  UPDATE public.suppliers
  SET application_status = v_next, status = v_supplier_status,
      reviewed_at = now(), reviewed_by_id = v_actor_id,
      review_reason = btrim(p_reason), updated_at = now()
  WHERE id = p_supplier_id;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.application_reviewed', 'supplier',
    p_supplier_id::text, p_request_id, 'success',
    jsonb_build_object('decision', p_decision)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_create_branch(
  p_supplier_id uuid,
  p_name text,
  p_address_line text,
  p_barangay text,
  p_city text,
  p_province text,
  p_postal_code text,
  p_phone_number text,
  p_request_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_branch_id uuid := gen_random_uuid();
BEGIN
  IF NOT public.aelpg_has_supplier_permission('branch.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160
    OR p_address_line IS NULL OR length(btrim(p_address_line)) NOT BETWEEN 3 AND 240
    OR p_city IS NULL OR length(btrim(p_city)) NOT BETWEEN 2 AND 120
    OR p_province IS NULL OR length(btrim(p_province)) NOT BETWEEN 2 AND 120
    OR (p_barangay IS NOT NULL AND length(btrim(p_barangay)) > 120)
    OR (p_postal_code IS NOT NULL AND length(btrim(p_postal_code)) > 16)
    OR (p_phone_number IS NOT NULL AND length(btrim(p_phone_number)) > 32) THEN
    RAISE EXCEPTION 'Branch details are invalid' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.branches (
    id, supplier_id, name, address_line, barangay, city, province, postal_code,
    phone_number, status, created_at, updated_at
  ) VALUES (
    v_branch_id, p_supplier_id, btrim(p_name), btrim(p_address_line),
    nullif(btrim(coalesce(p_barangay, '')), ''), btrim(p_city), btrim(p_province),
    nullif(btrim(coalesce(p_postal_code, '')), ''),
    nullif(btrim(coalesce(p_phone_number, '')), ''), 'ACTIVE', now(), now()
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'branch.created', 'branch', v_branch_id::text,
    p_request_id, 'success', '{}'::jsonb
  );
  RETURN v_branch_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_update_branch(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_name text,
  p_address_line text,
  p_barangay text,
  p_city text,
  p_province text,
  p_postal_code text,
  p_phone_number text,
  p_status text,
  p_request_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_branch public.branches%ROWTYPE;
BEGIN
  IF NOT public.aelpg_has_branch_permission('branch.manage', p_branch_id, p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this branch' USING ERRCODE = '42501';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160
    OR p_address_line IS NULL OR length(btrim(p_address_line)) NOT BETWEEN 3 AND 240
    OR p_city IS NULL OR length(btrim(p_city)) NOT BETWEEN 2 AND 120
    OR p_province IS NULL OR length(btrim(p_province)) NOT BETWEEN 2 AND 120
    OR (p_barangay IS NOT NULL AND length(btrim(p_barangay)) > 120)
    OR (p_postal_code IS NOT NULL AND length(btrim(p_postal_code)) > 16)
    OR (p_phone_number IS NOT NULL AND length(btrim(p_phone_number)) > 32)
    OR p_status NOT IN ('ACTIVE', 'SUSPENDED') THEN
    RAISE EXCEPTION 'Branch details are invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.branches SET
    name = btrim(p_name), address_line = btrim(p_address_line),
    barangay = nullif(btrim(coalesce(p_barangay, '')), ''), city = btrim(p_city),
    province = btrim(p_province), postal_code = nullif(btrim(coalesce(p_postal_code, '')), ''),
    phone_number = nullif(btrim(coalesce(p_phone_number, '')), ''),
    status = p_status::public.branch_status, updated_at = now()
  WHERE id = p_branch_id AND supplier_id = p_supplier_id
  RETURNING * INTO v_branch;
  IF NOT FOUND THEN RAISE EXCEPTION 'Branch not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'branch.updated', 'branch', p_branch_id::text,
    p_request_id, 'success', jsonb_build_object('status', p_status)
  );
  RETURN jsonb_build_object(
    'id', v_branch.id,
    'supplierId', v_branch.supplier_id,
    'name', v_branch.name,
    'addressLine', v_branch.address_line,
    'barangay', v_branch.barangay,
    'city', v_branch.city,
    'province', v_branch.province,
    'postalCode', v_branch.postal_code,
    'phoneNumber', v_branch.phone_number,
    'status', v_branch.status
  );
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_create_compliance_record(
  p_supplier_id uuid,
  p_category text,
  p_display_name text,
  p_reference_number text,
  p_issued_at date,
  p_expires_at date,
  p_request_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_id uuid := gen_random_uuid();
BEGIN
  IF NOT public.aelpg_has_supplier_permission('supplier.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  IF p_category IS NULL OR length(btrim(p_category)) NOT BETWEEN 2 AND 80
    OR p_display_name IS NULL OR length(btrim(p_display_name)) NOT BETWEEN 2 AND 160
    OR (p_reference_number IS NOT NULL AND length(btrim(p_reference_number)) > 120)
    OR (p_issued_at IS NOT NULL AND p_expires_at IS NOT NULL AND p_expires_at < p_issued_at) THEN
    RAISE EXCEPTION 'Compliance record details are invalid' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.compliance_records (
    id, supplier_id, category, display_name, reference_number, issued_at, expires_at,
    status, created_at, updated_at
  ) VALUES (
    v_id, p_supplier_id, btrim(p_category), btrim(p_display_name),
    nullif(btrim(coalesce(p_reference_number, '')), ''), p_issued_at, p_expires_at,
    'PENDING', now(), now()
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_record_added', 'compliance_record',
    v_id::text, p_request_id, 'success', jsonb_build_object('category', btrim(p_category))
  );
  RETURN v_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_update_compliance_record(
  p_supplier_id uuid,
  p_record_id uuid,
  p_category text,
  p_display_name text,
  p_reference_number text,
  p_issued_at date,
  p_expires_at date,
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
  IF NOT public.aelpg_has_supplier_permission('supplier.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  IF p_category IS NULL OR length(btrim(p_category)) NOT BETWEEN 2 AND 80
    OR p_display_name IS NULL OR length(btrim(p_display_name)) NOT BETWEEN 2 AND 160
    OR (p_reference_number IS NOT NULL AND length(btrim(p_reference_number)) > 120)
    OR (p_issued_at IS NOT NULL AND p_expires_at IS NOT NULL AND p_expires_at < p_issued_at) THEN
    RAISE EXCEPTION 'Compliance record details are invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.compliance_records SET
    category = btrim(p_category), display_name = btrim(p_display_name),
    reference_number = nullif(btrim(coalesce(p_reference_number, '')), ''),
    issued_at = p_issued_at, expires_at = p_expires_at, status = 'PENDING',
    review_note = NULL, reviewed_at = NULL, reviewed_by_id = NULL, updated_at = now()
  WHERE id = p_record_id AND supplier_id = p_supplier_id
    AND status IN ('PENDING', 'NEEDS_CHANGES');
  IF NOT FOUND THEN RAISE EXCEPTION 'Editable compliance record not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_record_updated', 'compliance_record',
    p_record_id::text, p_request_id, 'success', jsonb_build_object('category', btrim(p_category))
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_review_compliance_record(
  p_supplier_id uuid,
  p_record_id uuid,
  p_decision text,
  p_note text,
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
  IF NOT public.aelpg_has_global_permission('supplier.verify') THEN
    RAISE EXCEPTION 'Platform supplier verification permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('VERIFIED', 'NEEDS_CHANGES', 'REJECTED')
    OR p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'Review decision and note are required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.compliance_records SET
    status = p_decision::public.compliance_record_status,
    review_note = btrim(p_note), reviewed_at = now(), reviewed_by_id = v_actor_id, updated_at = now()
  WHERE id = p_record_id AND supplier_id = p_supplier_id
    AND status IN ('PENDING', 'NEEDS_CHANGES');
  IF NOT FOUND THEN RAISE EXCEPTION 'Compliance record not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_record_reviewed', 'compliance_record',
    p_record_id::text, p_request_id, 'success', jsonb_build_object('decision', p_decision)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_create_product(
  p_sku text,
  p_brand text,
  p_display_name text,
  p_capacity_kg numeric,
  p_request_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_id uuid := gen_random_uuid();
BEGIN
  IF NOT public.aelpg_has_global_permission('catalog.manage') THEN
    RAISE EXCEPTION 'Platform catalog management permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_sku IS NULL OR length(btrim(p_sku)) NOT BETWEEN 2 AND 80
    OR p_brand IS NULL OR length(btrim(p_brand)) NOT BETWEEN 2 AND 120
    OR p_display_name IS NULL OR length(btrim(p_display_name)) NOT BETWEEN 2 AND 160
    OR p_capacity_kg IS NULL OR p_capacity_kg <= 0 OR p_capacity_kg > 1000 THEN
    RAISE EXCEPTION 'Product details are invalid' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.products (id, sku, brand, display_name, capacity_kg, status, created_at, updated_at)
  VALUES (v_id, upper(btrim(p_sku)), btrim(p_brand), btrim(p_display_name), p_capacity_kg, 'ACTIVE', now(), now());
  INSERT INTO public.audit_logs (
    actor_user_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, 'catalog.product_created', 'product', v_id::text,
    p_request_id, 'success', jsonb_build_object('sku', upper(btrim(p_sku)))
  );
  RETURN v_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_set_supplier_product(
  p_supplier_id uuid,
  p_product_id uuid,
  p_is_active boolean,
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
  IF NOT public.aelpg_has_supplier_permission('catalog.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier catalog' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id AND status = 'ACTIVE') THEN
    RAISE EXCEPTION 'Active catalog product not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.supplier_products (supplier_id, product_id, is_active, created_at, updated_at)
  VALUES (p_supplier_id, p_product_id, p_is_active, now(), now())
  ON CONFLICT (supplier_id, product_id) DO UPDATE
  SET is_active = EXCLUDED.is_active, updated_at = now();
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.catalog_product_updated', 'product',
    p_product_id::text, p_request_id, 'success', jsonb_build_object('is_active', p_is_active)
  );
  RETURN true;
END
$$;

DO $$
BEGIN
  REVOKE ALL ON FUNCTION public.aelpg_create_supplier_application(text, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_update_supplier_application(uuid, text, text, text, text, text, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_submit_supplier_application(uuid, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_review_supplier_application(uuid, text, text, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_create_branch(uuid, text, text, text, text, text, text, text, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_update_branch(uuid, uuid, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_create_compliance_record(uuid, text, text, text, date, date, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_update_compliance_record(uuid, uuid, text, text, text, date, date, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_review_compliance_record(uuid, uuid, text, text, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_create_product(text, text, text, numeric, text) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.aelpg_set_supplier_product(uuid, uuid, boolean, text) FROM PUBLIC;
END
$$;

GRANT EXECUTE ON FUNCTION public.aelpg_create_supplier_application(text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_update_supplier_application(uuid, text, text, text, text, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_submit_supplier_application(uuid, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_review_supplier_application(uuid, text, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_create_branch(uuid, text, text, text, text, text, text, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_update_branch(uuid, uuid, text, text, text, text, text, text, text, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_create_compliance_record(uuid, text, text, text, date, date, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_update_compliance_record(uuid, uuid, text, text, text, date, date, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_review_compliance_record(uuid, uuid, text, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_create_product(text, text, text, numeric, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_set_supplier_product(uuid, uuid, boolean, text) TO aelpg_app;
