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
  v_record_status public.compliance_record_status;
BEGIN
  IF NOT public.aelpg_has_global_permission('supplier.verify') THEN
    RAISE EXCEPTION 'Platform supplier verification permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('VERIFIED', 'NEEDS_CHANGES', 'REJECTED')
    OR p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'Document decision and review note are required' USING ERRCODE = '22023';
  END IF;
  v_decision := p_decision::public.compliance_record_status;

  SELECT status INTO v_record_status
    FROM public.compliance_records
   WHERE id = p_record_id AND supplier_id = p_supplier_id
   FOR UPDATE;
  IF NOT FOUND OR v_record_status NOT IN ('PENDING', 'NEEDS_CHANGES') THEN
    RAISE EXCEPTION 'Compliance record is not accepting document review' USING ERRCODE = '55000';
  END IF;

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
   WHERE id = p_record_id AND supplier_id = p_supplier_id
     AND status IN ('PENDING', 'NEEDS_CHANGES');
  IF NOT FOUND THEN RAISE EXCEPTION 'Compliance record state changed during document review' USING ERRCODE = '55000'; END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_reviewed', 'compliance_document',
    p_document_id::text, p_request_id, 'success', jsonb_build_object('decision', p_decision)
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.aelpg_review_compliance_document(uuid, uuid, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_review_compliance_document(uuid, uuid, uuid, text, text, text) TO aelpg_app;
