ALTER TABLE public.compliance_records
  ADD CONSTRAINT compliance_records_id_supplier_unique UNIQUE (id, supplier_id);

CREATE TABLE public.compliance_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL,
  compliance_record_id uuid NOT NULL,
  storage_key varchar(512) NOT NULL UNIQUE,
  content_type varchar(80) NOT NULL,
  size_bytes bigint NOT NULL,
  sha256 varchar(64) NOT NULL,
  status public.compliance_record_status NOT NULL DEFAULT 'PENDING',
  review_note varchar(1000),
  reviewed_at timestamptz(6),
  reviewed_by_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT compliance_documents_record_tenant_fk
    FOREIGN KEY (compliance_record_id, supplier_id)
    REFERENCES public.compliance_records(id, supplier_id) ON DELETE CASCADE,
  CONSTRAINT compliance_documents_file_size CHECK (size_bytes BETWEEN 1 AND 4194304),
  CONSTRAINT compliance_documents_digest_format CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  CONSTRAINT compliance_documents_type_key CHECK (
    (content_type = 'application/pdf' AND storage_key = supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.pdf')
    OR (content_type = 'image/jpeg' AND storage_key = supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.jpg')
    OR (content_type = 'image/png' AND storage_key = supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.png')
  )
);
CREATE INDEX compliance_documents_supplier_status_created_idx
  ON public.compliance_documents (supplier_id, status, created_at DESC);
CREATE INDEX compliance_documents_record_status_idx
  ON public.compliance_documents (compliance_record_id, status);

ALTER TABLE public.compliance_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY compliance_documents_read_authorized
  ON public.compliance_documents FOR SELECT TO aelpg_app
  USING (
    public.aelpg_has_supplier_permission('supplier.read', supplier_id)
    OR public.aelpg_has_global_permission('supplier.verify')
  );

REVOKE ALL ON public.compliance_documents FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.compliance_documents FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.compliance_documents FROM authenticated';
  END IF;
END
$$;
GRANT SELECT ON public.compliance_documents TO aelpg_app;
REVOKE INSERT, UPDATE, DELETE ON public.compliance_documents FROM aelpg_app;

CREATE OR REPLACE FUNCTION public.aelpg_register_compliance_document(
  p_document_id uuid,
  p_supplier_id uuid,
  p_record_id uuid,
  p_storage_key text,
  p_content_type text,
  p_size_bytes bigint,
  p_sha256 text,
  p_request_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_record_status public.compliance_record_status;
BEGIN
  IF NOT public.aelpg_has_supplier_permission('supplier.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  IF p_content_type NOT IN ('application/pdf', 'image/jpeg', 'image/png')
    OR p_size_bytes IS NULL OR p_size_bytes NOT BETWEEN 1 AND 4194304
    OR p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$'
    OR p_storage_key IS DISTINCT FROM (
      p_supplier_id::text || '/' || p_record_id::text || '/' || p_document_id::text ||
      CASE p_content_type
        WHEN 'application/pdf' THEN '.pdf'
        WHEN 'image/jpeg' THEN '.jpg'
        WHEN 'image/png' THEN '.png'
        ELSE ''
      END
    ) THEN
    RAISE EXCEPTION 'Compliance document metadata is invalid' USING ERRCODE = '22023';
  END IF;
  SELECT status INTO v_record_status
    FROM public.compliance_records
   WHERE id = p_record_id AND supplier_id = p_supplier_id
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compliance record not found' USING ERRCODE = 'P0002'; END IF;
  IF v_record_status NOT IN ('PENDING', 'NEEDS_CHANGES') THEN
    RAISE EXCEPTION 'Compliance record is not accepting document uploads' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.compliance_documents (
    id, supplier_id, compliance_record_id, storage_key, content_type, size_bytes, sha256,
    status, created_by_id, created_at, updated_at
  ) VALUES (
    p_document_id, p_supplier_id, p_record_id, p_storage_key, p_content_type, p_size_bytes,
    p_sha256, 'PENDING', v_actor_id, now(), now()
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_uploaded', 'compliance_document',
    p_document_id::text, p_request_id, 'success',
    jsonb_build_object('content_type', p_content_type, 'size_bytes', p_size_bytes)
  );
  RETURN p_document_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_review_compliance_document(
  p_supplier_id uuid,
  p_record_id uuid,
  p_document_id uuid,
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
  v_decision public.compliance_record_status;
BEGIN
  IF NOT public.aelpg_has_global_permission('supplier.verify') THEN
    RAISE EXCEPTION 'Platform supplier verification permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('VERIFIED', 'NEEDS_CHANGES', 'REJECTED')
    OR p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'Document decision and review note are required' USING ERRCODE = '22023';
  END IF;
  v_decision := p_decision::public.compliance_record_status;
  UPDATE public.compliance_documents
     SET status = v_decision, review_note = btrim(p_note), reviewed_at = now(),
         reviewed_by_id = v_actor_id, updated_at = now()
   WHERE id = p_document_id AND supplier_id = p_supplier_id
     AND compliance_record_id = p_record_id
     AND status IN ('PENDING', 'NEEDS_CHANGES');
  IF NOT FOUND THEN RAISE EXCEPTION 'Pending compliance document not found' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.compliance_records
     SET status = v_decision, review_note = btrim(p_note), reviewed_at = now(),
         reviewed_by_id = v_actor_id, updated_at = now()
   WHERE id = p_record_id AND supplier_id = p_supplier_id;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_reviewed', 'compliance_document',
    p_document_id::text, p_request_id, 'success', jsonb_build_object('decision', p_decision)
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.aelpg_register_compliance_document(uuid, uuid, uuid, text, text, bigint, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_review_compliance_document(uuid, uuid, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_register_compliance_document(uuid, uuid, uuid, text, text, bigint, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_review_compliance_document(uuid, uuid, uuid, text, text, text) TO aelpg_app;
