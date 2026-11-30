ALTER TABLE public.compliance_documents
  ADD COLUMN scan_started_at timestamptz(6),
  ADD COLUMN scan_attempt_count smallint NOT NULL DEFAULT 0;

UPDATE public.compliance_documents
   SET scan_started_at=COALESCE(scanned_at, created_at), scan_attempt_count=1
 WHERE scan_status IN ('CLEAN','INFECTED','FAILED');

ALTER TABLE public.compliance_documents
  DROP CONSTRAINT compliance_documents_scan_state_check,
  ADD CONSTRAINT compliance_documents_scan_attempt_count_check
    CHECK (scan_attempt_count BETWEEN 0 AND 3),
  ADD CONSTRAINT compliance_documents_scan_state_check CHECK (
    (scan_status = 'PENDING_SCAN' AND scan_engine IS NULL AND scanned_at IS NULL AND scan_started_at IS NULL AND scan_attempt_count = 0)
    OR (scan_status = 'SCANNING' AND scan_engine IS NULL AND scanned_at IS NULL AND scan_started_at IS NOT NULL AND scan_attempt_count > 0)
    OR (scan_status IN ('CLEAN','INFECTED','FAILED','SCANNER_UNAVAILABLE','TIMED_OUT')
        AND scan_engine = 'clamav' AND scanned_at IS NOT NULL AND scan_started_at IS NOT NULL AND scan_attempt_count > 0)
  );

CREATE OR REPLACE FUNCTION public.aelpg_begin_compliance_scan(
  p_supplier_id uuid,
  p_document_id uuid,
  p_sha256 text,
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
  IF p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Compliance scan checksum is invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.compliance_documents
     SET scan_status='SCANNING', scan_started_at=now(),
         scan_attempt_count=scan_attempt_count + 1, updated_at=now()
   WHERE id=p_document_id AND supplier_id=p_supplier_id AND sha256=p_sha256
     AND scan_status='PENDING_SCAN' AND status='PENDING' AND scan_attempt_count < 3;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending quarantined compliance document not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_scan_started', 'compliance_document',
    p_document_id::text, p_request_id, 'success', jsonb_build_object('attempt', 1)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_record_compliance_scan(
  p_supplier_id uuid,
  p_document_id uuid,
  p_sha256 text,
  p_scan_status text,
  p_scan_engine text,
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
  IF p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$'
    OR p_scan_status NOT IN ('CLEAN','INFECTED','FAILED','SCANNER_UNAVAILABLE','TIMED_OUT')
    OR p_scan_engine IS DISTINCT FROM 'clamav' THEN
    RAISE EXCEPTION 'Compliance scan result is invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.compliance_documents
     SET scan_status=p_scan_status::public.compliance_scan_status,
         scan_engine=p_scan_engine, scanned_at=now(), updated_at=now()
   WHERE id=p_document_id AND supplier_id=p_supplier_id AND sha256=p_sha256
     AND scan_status='SCANNING' AND scan_started_at IS NOT NULL AND status='PENDING';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Scanning quarantined compliance document not found' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_scan_completed', 'compliance_document',
    p_document_id::text, p_request_id, 'success',
    jsonb_build_object('scan_status', p_scan_status, 'scan_engine', p_scan_engine)
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.aelpg_begin_compliance_scan(uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_record_compliance_scan(uuid, uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_begin_compliance_scan(uuid, uuid, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_record_compliance_scan(uuid, uuid, text, text, text, text) TO aelpg_app;
