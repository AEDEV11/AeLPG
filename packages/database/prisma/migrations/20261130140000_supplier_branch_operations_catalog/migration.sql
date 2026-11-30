CREATE TABLE public.compliance_requirements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(80) NOT NULL UNIQUE,
  display_name varchar(160) NOT NULL,
  description varchar(1000),
  is_required boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT compliance_requirements_code_format CHECK (code ~ '^[a-z][a-z0-9_]{1,79}$'),
  CONSTRAINT compliance_requirements_display_name_length CHECK (length(btrim(display_name)) BETWEEN 2 AND 160)
);

CREATE TABLE public.branch_operating_hours (
  supplier_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  day_of_week smallint NOT NULL,
  opens_at time,
  closes_at time,
  is_closed boolean NOT NULL DEFAULT false,
  updated_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (branch_id, day_of_week),
  CONSTRAINT branch_operating_hours_branch_fk
    FOREIGN KEY (branch_id, supplier_id) REFERENCES public.branches(id, supplier_id) ON DELETE CASCADE,
  CONSTRAINT branch_operating_hours_day CHECK (day_of_week BETWEEN 0 AND 6),
  CONSTRAINT branch_operating_hours_range CHECK (
    (is_closed AND opens_at IS NULL AND closes_at IS NULL)
    OR (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL AND opens_at < closes_at)
  )
);
CREATE INDEX branch_operating_hours_supplier_branch_idx
  ON public.branch_operating_hours (supplier_id, branch_id, day_of_week);

CREATE TABLE public.branch_schedule_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  override_date date NOT NULL,
  opens_at time,
  closes_at time,
  is_closed boolean NOT NULL DEFAULT false,
  reason varchar(500) NOT NULL,
  created_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT branch_schedule_overrides_branch_date_unique UNIQUE (branch_id, override_date),
  CONSTRAINT branch_schedule_overrides_branch_fk
    FOREIGN KEY (branch_id, supplier_id) REFERENCES public.branches(id, supplier_id) ON DELETE CASCADE,
  CONSTRAINT branch_schedule_overrides_reason CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  CONSTRAINT branch_schedule_overrides_range CHECK (
    (is_closed AND opens_at IS NULL AND closes_at IS NULL)
    OR (NOT is_closed AND opens_at IS NOT NULL AND closes_at IS NOT NULL AND opens_at < closes_at)
  )
);
CREATE INDEX branch_schedule_overrides_supplier_date_idx
  ON public.branch_schedule_overrides (supplier_id, override_date);

CREATE TABLE public.branch_service_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  name varchar(120) NOT NULL,
  area geography(MultiPolygon, 4326) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT branch_service_areas_name_length CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  CONSTRAINT branch_service_areas_branch_name_unique UNIQUE (branch_id, name),
  CONSTRAINT branch_service_areas_branch_fk
    FOREIGN KEY (branch_id, supplier_id) REFERENCES public.branches(id, supplier_id) ON DELETE CASCADE
);
CREATE INDEX branch_service_areas_supplier_branch_active_idx
  ON public.branch_service_areas (supplier_id, branch_id, is_active);
CREATE INDEX branch_service_areas_geography_gix
  ON public.branch_service_areas USING gist (area);

CREATE TABLE public.branch_products (
  supplier_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  unit_price numeric(10,2) NOT NULL,
  exchange_required boolean NOT NULL DEFAULT false,
  empty_cylinder_discount numeric(10,2) NOT NULL DEFAULT 0,
  exchange_notes varchar(500),
  updated_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (supplier_id, branch_id, product_id),
  CONSTRAINT branch_products_branch_fk
    FOREIGN KEY (branch_id, supplier_id) REFERENCES public.branches(id, supplier_id) ON DELETE CASCADE,
  CONSTRAINT branch_products_price CHECK (unit_price BETWEEN 0.01 AND 999999.99),
  CONSTRAINT branch_products_exchange_discount CHECK (
    empty_cylinder_discount BETWEEN 0 AND unit_price
    AND (exchange_required OR empty_cylinder_discount = 0)
  )
);
CREATE INDEX branch_products_branch_active_idx
  ON public.branch_products (supplier_id, branch_id, is_active);

CREATE TABLE public.branch_product_price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  product_id uuid NOT NULL,
  previous_price numeric(10,2),
  new_price numeric(10,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'PHP',
  changed_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  request_id text,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT branch_product_price_history_listing_fk
    FOREIGN KEY (supplier_id, branch_id, product_id)
    REFERENCES public.branch_products(supplier_id, branch_id, product_id) ON DELETE RESTRICT,
  CONSTRAINT branch_product_price_history_price CHECK (
    (previous_price IS NULL OR previous_price BETWEEN 0.01 AND 999999.99)
    AND new_price BETWEEN 0.01 AND 999999.99
  ),
  CONSTRAINT branch_product_price_history_currency CHECK (currency = 'PHP')
);
CREATE INDEX branch_product_price_history_listing_time_idx
  ON public.branch_product_price_history (supplier_id, branch_id, product_id, created_at DESC);

CREATE FUNCTION public.aelpg_reject_price_history_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Branch product price history is immutable' USING ERRCODE = '55000';
END
$$;
CREATE TRIGGER branch_product_price_history_immutable
  BEFORE UPDATE ON public.branch_product_price_history
  FOR EACH ROW EXECUTE FUNCTION public.aelpg_reject_price_history_mutation();

ALTER TABLE public.compliance_requirements ENABLE ROW LEVEL SECURITY;
CREATE POLICY compliance_requirements_authenticated_read ON public.compliance_requirements
  FOR SELECT TO aelpg_app USING (true);
ALTER TABLE public.branch_operating_hours ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_operating_hours_read_authorized ON public.branch_operating_hours
  FOR SELECT TO aelpg_app USING (
    public.aelpg_has_supplier_permission('branch.read', supplier_id)
    OR public.aelpg_has_branch_permission('branch.read', branch_id, supplier_id)
  );
ALTER TABLE public.branch_schedule_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_schedule_overrides_read_authorized ON public.branch_schedule_overrides
  FOR SELECT TO aelpg_app USING (
    public.aelpg_has_supplier_permission('branch.read', supplier_id)
    OR public.aelpg_has_branch_permission('branch.read', branch_id, supplier_id)
  );
ALTER TABLE public.branch_service_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_service_areas_read_authorized ON public.branch_service_areas
  FOR SELECT TO aelpg_app USING (
    public.aelpg_has_supplier_permission('branch.read', supplier_id)
    OR public.aelpg_has_branch_permission('branch.read', branch_id, supplier_id)
  );
ALTER TABLE public.branch_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_products_read_authorized ON public.branch_products
  FOR SELECT TO aelpg_app USING (
    public.aelpg_has_supplier_permission('catalog.manage', supplier_id)
    OR public.aelpg_has_branch_permission('catalog.manage', branch_id, supplier_id)
  );
ALTER TABLE public.branch_product_price_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_product_price_history_read_authorized ON public.branch_product_price_history
  FOR SELECT TO aelpg_app USING (
    public.aelpg_has_supplier_permission('catalog.manage', supplier_id)
    OR public.aelpg_has_branch_permission('catalog.manage', branch_id, supplier_id)
  );

REVOKE ALL ON public.compliance_requirements, public.branch_operating_hours,
  public.branch_schedule_overrides, public.branch_service_areas, public.branch_products,
  public.branch_product_price_history FROM PUBLIC;
GRANT SELECT ON public.compliance_requirements, public.branch_operating_hours,
  public.branch_schedule_overrides, public.branch_service_areas, public.branch_products,
  public.branch_product_price_history TO aelpg_app;
REVOKE INSERT, UPDATE, DELETE ON public.compliance_requirements, public.branch_operating_hours,
  public.branch_schedule_overrides, public.branch_service_areas, public.branch_products,
  public.branch_product_price_history FROM aelpg_app;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.compliance_requirements, public.branch_operating_hours,
      public.branch_schedule_overrides, public.branch_service_areas, public.branch_products,
      public.branch_product_price_history FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.compliance_requirements, public.branch_operating_hours,
      public.branch_schedule_overrides, public.branch_service_areas, public.branch_products,
      public.branch_product_price_history FROM authenticated;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_set_branch_operating_hours(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_hours jsonb,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_item jsonb;
BEGIN
  IF NOT (
    public.aelpg_has_supplier_permission('branch.manage', p_supplier_id)
    OR public.aelpg_has_branch_permission('branch.manage', p_branch_id, p_supplier_id)
  ) THEN
    RAISE EXCEPTION 'Branch management permission is required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_hours) IS DISTINCT FROM 'array' OR jsonb_array_length(p_hours) <> 7 THEN
    RAISE EXCEPTION 'A complete seven-day schedule is required' USING ERRCODE = '22023';
  END IF;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_hours) LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
      OR coalesce(v_item->>'dayOfWeek', '') !~ '^[0-6]$'
      OR coalesce(v_item->>'isClosed', '') NOT IN ('true', 'false') THEN
      RAISE EXCEPTION 'Operating-hour input is invalid' USING ERRCODE = '22023';
    END IF;
    IF v_item->>'isClosed' = 'false' AND (
      coalesce(v_item->>'opensAt', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      OR coalesce(v_item->>'closesAt', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      OR (v_item->>'opensAt')::time >= (v_item->>'closesAt')::time
    ) THEN
      RAISE EXCEPTION 'Open and close times must form a valid same-day interval' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF (SELECT count(DISTINCT (value->>'dayOfWeek')) FROM jsonb_array_elements(p_hours)) <> 7 THEN
    RAISE EXCEPTION 'Each day of week must appear exactly once' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id=p_branch_id AND supplier_id=p_supplier_id) THEN
    RAISE EXCEPTION 'Branch not found' USING ERRCODE = 'P0002';
  END IF;
  DELETE FROM public.branch_operating_hours WHERE branch_id=p_branch_id AND supplier_id=p_supplier_id;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_hours) LOOP
    INSERT INTO public.branch_operating_hours (
      supplier_id, branch_id, day_of_week, opens_at, closes_at, is_closed, updated_by_id, updated_at
    ) VALUES (
      p_supplier_id, p_branch_id, (v_item->>'dayOfWeek')::smallint,
      CASE WHEN v_item->>'isClosed'='true' THEN NULL ELSE (v_item->>'opensAt')::time END,
      CASE WHEN v_item->>'isClosed'='true' THEN NULL ELSE (v_item->>'closesAt')::time END,
      (v_item->>'isClosed')::boolean, v_actor_id, now()
    );
  END LOOP;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.branch_hours_updated', 'branch', p_branch_id::text,
    p_request_id, 'success', jsonb_build_object('days', 7)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_set_branch_schedule_override(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_override_date date,
  p_opens_at time,
  p_closes_at time,
  p_is_closed boolean,
  p_reason text,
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
  IF NOT (
    public.aelpg_has_supplier_permission('branch.manage', p_supplier_id)
    OR public.aelpg_has_branch_permission('branch.manage', p_branch_id, p_supplier_id)
  ) THEN
    RAISE EXCEPTION 'Branch management permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_override_date IS NULL OR p_override_date < CURRENT_DATE OR p_is_closed IS NULL
    OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 500
    OR (p_is_closed AND (p_opens_at IS NOT NULL OR p_closes_at IS NOT NULL))
    OR (NOT p_is_closed AND (p_opens_at IS NULL OR p_closes_at IS NULL OR p_opens_at >= p_closes_at)) THEN
    RAISE EXCEPTION 'Schedule override is invalid' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id=p_branch_id AND supplier_id=p_supplier_id) THEN
    RAISE EXCEPTION 'Branch not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.branch_schedule_overrides (
    supplier_id, branch_id, override_date, opens_at, closes_at, is_closed,
    reason, created_by_id, created_at, updated_at
  ) VALUES (
    p_supplier_id, p_branch_id, p_override_date, p_opens_at, p_closes_at, p_is_closed,
    btrim(p_reason), v_actor_id, now(), now()
  ) ON CONFLICT (branch_id, override_date) DO UPDATE SET
    opens_at=EXCLUDED.opens_at, closes_at=EXCLUDED.closes_at, is_closed=EXCLUDED.is_closed,
    reason=EXCLUDED.reason, created_by_id=v_actor_id, updated_at=now()
  RETURNING id INTO v_id;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.branch_schedule_override_set', 'branch_schedule_override',
    v_id::text, p_request_id, 'success', jsonb_build_object('date', p_override_date, 'closed', p_is_closed)
  );
  RETURN v_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_set_branch_service_area(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_name text,
  p_geojson jsonb,
  p_is_active boolean,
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
  v_geometry geometry;
BEGIN
  IF NOT (
    public.aelpg_has_supplier_permission('branch.manage', p_supplier_id)
    OR public.aelpg_has_branch_permission('branch.manage', p_branch_id, p_supplier_id)
  ) THEN
    RAISE EXCEPTION 'Branch management permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 120
    OR p_geojson IS NULL OR p_is_active IS NULL OR octet_length(p_geojson::text) > 100000 THEN
    RAISE EXCEPTION 'Service area is invalid' USING ERRCODE = '22023';
  END IF;
  BEGIN
    v_geometry := ST_SetSRID(ST_GeomFromGeoJSON(p_geojson::text), 4326);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Service area GeoJSON is invalid' USING ERRCODE = '22023';
  END;
  IF v_geometry IS NULL OR GeometryType(v_geometry) NOT IN ('POLYGON', 'MULTIPOLYGON')
    OR ST_IsEmpty(v_geometry) OR NOT ST_IsValid(v_geometry)
    OR NOT ST_CoveredBy(v_geometry, ST_MakeEnvelope(116, 4, 127, 22, 4326))
    OR ST_Area(v_geometry::geography) <= 0 OR ST_Area(v_geometry::geography) > 100000000000 THEN
    RAISE EXCEPTION 'Service area must be a valid Philippine coverage polygon' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id=p_branch_id AND supplier_id=p_supplier_id) THEN
    RAISE EXCEPTION 'Branch not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.branch_service_areas (
    supplier_id, branch_id, name, area, is_active, created_by_id, created_at, updated_at
  ) VALUES (
    p_supplier_id, p_branch_id, btrim(p_name), ST_Multi(v_geometry)::geography,
    p_is_active, v_actor_id, now(), now()
  ) ON CONFLICT (branch_id, name) DO UPDATE SET
    area=EXCLUDED.area, is_active=EXCLUDED.is_active, created_by_id=v_actor_id, updated_at=now()
  RETURNING id INTO v_id;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.branch_service_area_updated', 'branch_service_area',
    v_id::text, p_request_id, 'success', jsonb_build_object('name', btrim(p_name), 'is_active', p_is_active)
  );
  RETURN v_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_set_branch_product_listing(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_product_id uuid,
  p_is_active boolean,
  p_unit_price numeric,
  p_exchange_required boolean,
  p_empty_cylinder_discount numeric,
  p_exchange_notes text,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_previous_price numeric(10,2);
  v_found boolean := false;
BEGIN
  IF NOT (
    public.aelpg_has_supplier_permission('catalog.manage', p_supplier_id)
    OR public.aelpg_has_branch_permission('catalog.manage', p_branch_id, p_supplier_id)
  ) THEN
    RAISE EXCEPTION 'Branch catalog management permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_is_active IS NULL OR p_unit_price IS NULL OR p_unit_price NOT BETWEEN 0.01 AND 999999.99
    OR p_exchange_required IS NULL OR p_empty_cylinder_discount IS NULL
    OR p_empty_cylinder_discount NOT BETWEEN 0 AND p_unit_price
    OR (NOT p_exchange_required AND p_empty_cylinder_discount <> 0)
    OR (p_exchange_notes IS NOT NULL AND length(btrim(p_exchange_notes)) > 500) THEN
    RAISE EXCEPTION 'Branch product listing is invalid' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.branches b JOIN public.suppliers s ON s.id=b.supplier_id
     WHERE b.id=p_branch_id AND b.supplier_id=p_supplier_id
       AND b.status='ACTIVE' AND s.status='ACTIVE' AND s.application_status='APPROVED'
  ) THEN
    RAISE EXCEPTION 'Approved supplier and active branch are required for product listings' USING ERRCODE = '55000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id=p_product_id AND status='ACTIVE') THEN
    RAISE EXCEPTION 'Active catalog product not found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_supplier_id::text || ':' || p_branch_id::text || ':' || p_product_id::text, 0)
  );
  SELECT unit_price INTO v_previous_price FROM public.branch_products
   WHERE supplier_id=p_supplier_id AND branch_id=p_branch_id AND product_id=p_product_id
   FOR UPDATE;
  v_found := FOUND;
  INSERT INTO public.branch_products (
    supplier_id, branch_id, product_id, is_active, unit_price, exchange_required,
    empty_cylinder_discount, exchange_notes, updated_by_id, created_at, updated_at
  ) VALUES (
    p_supplier_id, p_branch_id, p_product_id, p_is_active, p_unit_price, p_exchange_required,
    p_empty_cylinder_discount, nullif(btrim(coalesce(p_exchange_notes, '')), ''),
    v_actor_id, now(), now()
  ) ON CONFLICT (supplier_id, branch_id, product_id) DO UPDATE SET
    is_active=EXCLUDED.is_active, unit_price=EXCLUDED.unit_price,
    exchange_required=EXCLUDED.exchange_required,
    empty_cylinder_discount=EXCLUDED.empty_cylinder_discount,
    exchange_notes=EXCLUDED.exchange_notes, updated_by_id=v_actor_id, updated_at=now();
  IF NOT v_found OR v_previous_price IS DISTINCT FROM p_unit_price THEN
    INSERT INTO public.branch_product_price_history (
      supplier_id, branch_id, product_id, previous_price, new_price, currency,
      changed_by_id, request_id, created_at
    ) VALUES (
      p_supplier_id, p_branch_id, p_product_id, v_previous_price, p_unit_price, 'PHP',
      v_actor_id, p_request_id, now()
    );
  END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.branch_product_listing_updated', 'branch_product',
    p_branch_id::text || ':' || p_product_id::text, p_request_id, 'success',
    jsonb_build_object('active', p_is_active, 'unit_price', p_unit_price, 'exchange_required', p_exchange_required)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_create_compliance_requirement(
  p_code text,
  p_display_name text,
  p_description text,
  p_is_required boolean,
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
  IF NOT public.aelpg_has_global_permission('supplier.verify') THEN
    RAISE EXCEPTION 'Platform supplier verification permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_code IS NULL OR p_code !~ '^[a-z][a-z0-9_]{1,79}$'
    OR p_display_name IS NULL OR length(btrim(p_display_name)) NOT BETWEEN 2 AND 160
    OR (p_description IS NOT NULL AND length(btrim(p_description)) > 1000)
    OR p_is_required IS NULL THEN
    RAISE EXCEPTION 'Compliance requirement is invalid' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.compliance_requirements (
    id, code, display_name, description, is_required, is_active,
    created_by_id, created_at, updated_at
  ) VALUES (
    v_id, p_code, btrim(p_display_name), nullif(btrim(coalesce(p_description, '')), ''),
    p_is_required, true, v_actor_id, now(), now()
  );
  INSERT INTO public.audit_logs (
    actor_user_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, 'supplier.compliance_requirement_created', 'compliance_requirement',
    v_id::text, p_request_id, 'success', jsonb_build_object('code', p_code, 'required', p_is_required)
  );
  RETURN v_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_update_compliance_requirement(
  p_requirement_id uuid,
  p_display_name text,
  p_description text,
  p_is_required boolean,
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
  v_code text;
BEGIN
  IF NOT public.aelpg_has_global_permission('supplier.verify') THEN
    RAISE EXCEPTION 'Platform supplier verification permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_display_name IS NULL OR length(btrim(p_display_name)) NOT BETWEEN 2 AND 160
    OR (p_description IS NOT NULL AND length(btrim(p_description)) > 1000)
    OR p_is_required IS NULL OR p_is_active IS NULL THEN
    RAISE EXCEPTION 'Compliance requirement is invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.compliance_requirements SET
    display_name=btrim(p_display_name), description=nullif(btrim(coalesce(p_description, '')), ''),
    is_required=p_is_required, is_active=p_is_active, updated_at=now()
   WHERE id=p_requirement_id RETURNING code INTO v_code;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compliance requirement not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, 'supplier.compliance_requirement_updated', 'compliance_requirement',
    p_requirement_id::text, p_request_id, 'success',
    jsonb_build_object('code', v_code, 'required', p_is_required, 'active', p_is_active)
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.aelpg_reject_price_history_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_set_branch_operating_hours(uuid, uuid, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_set_branch_schedule_override(uuid, uuid, date, time, time, boolean, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_set_branch_service_area(uuid, uuid, text, jsonb, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_set_branch_product_listing(uuid, uuid, uuid, boolean, numeric, boolean, numeric, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_create_compliance_requirement(text, text, text, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_update_compliance_requirement(uuid, text, text, boolean, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_set_branch_operating_hours(uuid, uuid, jsonb, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_set_branch_schedule_override(uuid, uuid, date, time, time, boolean, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_set_branch_service_area(uuid, uuid, text, jsonb, boolean, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_set_branch_product_listing(uuid, uuid, uuid, boolean, numeric, boolean, numeric, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_create_compliance_requirement(text, text, text, boolean, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_update_compliance_requirement(uuid, text, text, boolean, boolean, text) TO aelpg_app;
