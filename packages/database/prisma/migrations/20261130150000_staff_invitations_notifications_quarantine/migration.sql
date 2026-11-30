CREATE TYPE public.supplier_invitation_status AS ENUM (
  'PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED', 'CANCELLED'
);
CREATE TYPE public.notification_event_type AS ENUM (
  'SUPPLIER_APPLICATION_SUBMITTED', 'SUPPLIER_APPLICATION_UNDER_REVIEW',
  'SUPPLIER_INFORMATION_REQUESTED', 'SUPPLIER_APPLICATION_APPROVED',
  'SUPPLIER_APPLICATION_REJECTED', 'SUPPLIER_ACTIVATED', 'SUPPLIER_SUSPENDED',
  'COMPLIANCE_DOCUMENT_APPROVED', 'COMPLIANCE_DOCUMENT_REJECTED',
  'COMPLIANCE_DOCUMENT_EXPIRING', 'COMPLIANCE_DOCUMENT_EXPIRED',
  'COMPLIANCE_DOCUMENT_REVOKED', 'STAFF_INVITATION_CREATED',
  'STAFF_INVITATION_ACCEPTED', 'STAFF_INVITATION_DECLINED',
  'STAFF_INVITATION_REVOKED', 'STAFF_MEMBERSHIP_REVOKED'
);
CREATE TYPE public.notification_delivery_status AS ENUM (
  'PENDING', 'PROCESSING', 'PROVIDER_ACCEPTED', 'DELIVERED', 'FAILED'
);
CREATE TYPE public.compliance_scan_status AS ENUM (
  'PENDING_SCAN', 'CLEAN', 'INFECTED', 'FAILED'
);
ALTER TYPE public.compliance_record_status ADD VALUE IF NOT EXISTS 'REVOKED';

CREATE TABLE public.supplier_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  branch_id uuid,
  invited_email varchar(320) NOT NULL,
  invited_role_id uuid NOT NULL,
  invited_role_scope public.role_scope NOT NULL,
  invited_by_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  token_hash varchar(64) UNIQUE,
  status public.supplier_invitation_status NOT NULL DEFAULT 'PENDING',
  expires_at timestamptz(6) NOT NULL,
  accepted_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_at timestamptz(6),
  declined_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  declined_at timestamptz(6),
  revoked_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  revoked_at timestamptz(6),
  last_sent_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT supplier_invitations_branch_tenant_fk
    FOREIGN KEY (branch_id, supplier_id) REFERENCES public.branches(id, supplier_id) ON DELETE RESTRICT,
  CONSTRAINT supplier_invitations_role_scope_fk
    FOREIGN KEY (invited_role_id, invited_role_scope) REFERENCES public.roles(id, scope) ON DELETE RESTRICT,
  CONSTRAINT supplier_invitations_id_supplier_unique UNIQUE (id, supplier_id),
  CONSTRAINT supplier_invitations_email_normalized CHECK (
    invited_email = lower(btrim(invited_email))
    AND invited_email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
  ),
  CONSTRAINT supplier_invitations_token_hash_format CHECK (
    token_hash IS NULL OR token_hash ~ '^[a-f0-9]{64}$'
  ),
  CONSTRAINT supplier_invitations_scope_matches_role CHECK (
    (branch_id IS NULL AND invited_role_scope = 'SUPPLIER')
    OR (branch_id IS NOT NULL AND invited_role_scope = 'BRANCH')
  ),
  CONSTRAINT supplier_invitations_expiry_after_creation CHECK (expires_at > created_at),
  CONSTRAINT supplier_invitations_terminal_timestamps CHECK (
    (status <> 'ACCEPTED' OR (accepted_at IS NOT NULL AND accepted_by_user_id IS NOT NULL))
    AND (status <> 'DECLINED' OR (declined_at IS NOT NULL AND declined_by_user_id IS NOT NULL))
    AND (status <> 'REVOKED' OR revoked_at IS NOT NULL)
  )
);
CREATE UNIQUE INDEX supplier_invitations_active_scope_email_unique
  ON public.supplier_invitations (supplier_id, branch_id, invited_email) NULLS NOT DISTINCT
  WHERE status = 'PENDING';
CREATE INDEX supplier_invitations_supplier_status_created_idx
  ON public.supplier_invitations (supplier_id, status, created_at DESC);
CREATE INDEX supplier_invitations_email_status_expiry_idx
  ON public.supplier_invitations (invited_email, status, expires_at);
CREATE INDEX supplier_invitations_branch_supplier_status_idx
  ON public.supplier_invitations (branch_id, supplier_id, status);

CREATE TABLE public.supplier_invitation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type varchar(40) NOT NULL,
  from_status public.supplier_invitation_status,
  to_status public.supplier_invitation_status NOT NULL,
  request_id varchar(100),
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT supplier_invitation_events_invitation_tenant_fk
    FOREIGN KEY (invitation_id, supplier_id)
    REFERENCES public.supplier_invitations(id, supplier_id) ON DELETE RESTRICT,
  CONSTRAINT supplier_invitation_events_type_check CHECK (
    event_type IN ('CREATED', 'RESENT', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED', 'CANCELLED')
  )
);
CREATE INDEX supplier_invitation_events_invitation_created_idx
  ON public.supplier_invitation_events (invitation_id, created_at);
CREATE INDEX supplier_invitation_events_supplier_created_idx
  ON public.supplier_invitation_events (supplier_id, created_at DESC);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  branch_id uuid,
  event_type public.notification_event_type NOT NULL,
  title varchar(160) NOT NULL,
  message varchar(500) NOT NULL,
  resource_type varchar(80),
  resource_id varchar(160),
  read_at timestamptz(6),
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deduplication_key varchar(200) NOT NULL UNIQUE,
  CONSTRAINT notifications_branch_tenant_fk
    FOREIGN KEY (branch_id, supplier_id) REFERENCES public.branches(id, supplier_id) ON DELETE RESTRICT,
  CONSTRAINT notifications_title_length CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  CONSTRAINT notifications_message_length CHECK (length(btrim(message)) BETWEEN 1 AND 500),
  CONSTRAINT notifications_resource_pair CHECK (
    (resource_type IS NULL AND resource_id IS NULL)
    OR (resource_type IS NOT NULL AND resource_id IS NOT NULL)
  )
);
CREATE INDEX notifications_recipient_unread_created_idx
  ON public.notifications (recipient_user_id, read_at, created_at DESC, id DESC);
CREATE INDEX notifications_supplier_created_idx
  ON public.notifications (supplier_id, created_at DESC);

CREATE TABLE public.notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid REFERENCES public.notifications(id) ON DELETE SET NULL,
  invitation_id uuid REFERENCES public.supplier_invitations(id) ON DELETE RESTRICT,
  recipient_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_email varchar(320) NOT NULL,
  template_key varchar(80) NOT NULL,
  status public.notification_delivery_status NOT NULL DEFAULT 'PENDING',
  encrypted_payload bytea,
  deduplication_key varchar(200) NOT NULL UNIQUE,
  attempt_count integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processing_started_at timestamptz(6),
  lease_id uuid,
  provider_accepted_at timestamptz(6),
  delivered_at timestamptz(6),
  failure_class varchar(80),
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT notification_deliveries_email_normalized CHECK (
    recipient_email = lower(btrim(recipient_email))
    AND recipient_email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
  ),
  CONSTRAINT notification_deliveries_attempts_range CHECK (attempt_count BETWEEN 0 AND 100),
  CONSTRAINT notification_deliveries_invitation_or_notification CHECK (
    notification_id IS NOT NULL OR invitation_id IS NOT NULL
  )
);
CREATE INDEX notification_deliveries_due_idx
  ON public.notification_deliveries (status, next_attempt_at, created_at);
CREATE INDEX notification_deliveries_invitation_created_idx
  ON public.notification_deliveries (invitation_id, created_at DESC);

ALTER TABLE public.compliance_documents
  ADD COLUMN scan_status public.compliance_scan_status NOT NULL DEFAULT 'PENDING_SCAN',
  ADD COLUMN scan_engine varchar(80),
  ADD COLUMN scanned_at timestamptz(6);
ALTER TABLE public.compliance_documents
  ADD CONSTRAINT compliance_documents_scan_state_check CHECK (
    (scan_status='PENDING_SCAN' AND scan_engine IS NULL AND scanned_at IS NULL)
    OR (scan_status IN ('CLEAN','INFECTED','FAILED') AND scan_engine IS NOT NULL AND scanned_at IS NOT NULL)
  );
ALTER TABLE public.compliance_documents
  DROP CONSTRAINT compliance_documents_type_key;
ALTER TABLE public.compliance_documents
  ADD CONSTRAINT compliance_documents_type_key CHECK (
    (content_type = 'application/pdf' AND storage_key IN (
      supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.pdf',
      'quarantine/' || supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.pdf'
    ))
    OR (content_type = 'image/jpeg' AND storage_key IN (
      supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.jpg',
      'quarantine/' || supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.jpg'
    ))
    OR (content_type = 'image/png' AND storage_key IN (
      supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.png',
      'quarantine/' || supplier_id::text || '/' || compliance_record_id::text || '/' || id::text || '.png'
    ))
  );
CREATE INDEX compliance_documents_scan_status_created_idx
  ON public.compliance_documents (scan_status, created_at);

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
      'quarantine/' || p_supplier_id::text || '/' || p_record_id::text || '/' || p_document_id::text ||
      CASE p_content_type WHEN 'application/pdf' THEN '.pdf' WHEN 'image/jpeg' THEN '.jpg' WHEN 'image/png' THEN '.png' ELSE '' END
    ) THEN
    RAISE EXCEPTION 'Compliance document metadata is invalid' USING ERRCODE = '22023';
  END IF;
  SELECT status INTO v_record_status FROM public.compliance_records
   WHERE id=p_record_id AND supplier_id=p_supplier_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compliance record not found' USING ERRCODE = 'P0002'; END IF;
  IF v_record_status NOT IN ('PENDING','NEEDS_CHANGES') THEN
    RAISE EXCEPTION 'Compliance record is not accepting document uploads' USING ERRCODE = '55000';
  END IF;
  INSERT INTO public.compliance_documents (
    id, supplier_id, compliance_record_id, storage_key, content_type, size_bytes,
    sha256, status, scan_status, created_by_id, created_at, updated_at
  ) VALUES (
    p_document_id, p_supplier_id, p_record_id, p_storage_key, p_content_type, p_size_bytes,
    p_sha256, 'PENDING', 'PENDING_SCAN', v_actor_id, now(), now()
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_quarantined', 'compliance_document',
    p_document_id::text, p_request_id, 'success',
    jsonb_build_object('content_type', p_content_type, 'size_bytes', p_size_bytes, 'scan_status', 'PENDING_SCAN')
  );
  RETURN p_document_id;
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
    OR p_scan_status NOT IN ('CLEAN','INFECTED','FAILED')
    OR p_scan_engine IS DISTINCT FROM 'clamav' THEN
    RAISE EXCEPTION 'Compliance scan result is invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.compliance_documents
     SET scan_status=p_scan_status::public.compliance_scan_status,
         scan_engine=p_scan_engine, scanned_at=now(), updated_at=now()
   WHERE id=p_document_id AND supplier_id=p_supplier_id AND sha256=p_sha256
     AND scan_status='PENDING_SCAN' AND status='PENDING';
  IF NOT FOUND THEN RAISE EXCEPTION 'Pending quarantined compliance document not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_scanned', 'compliance_document',
    p_document_id::text, p_request_id, 'success',
    jsonb_build_object('scan_status', p_scan_status, 'scan_engine', p_scan_engine)
  );
  RETURN true;
END
$$;

ALTER TABLE public.supplier_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_invitation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY supplier_invitations_read_authorized ON public.supplier_invitations
  FOR SELECT TO aelpg_app
  USING (
    public.aelpg_has_supplier_permission('member.read', supplier_id)
    OR (branch_id IS NOT NULL AND public.aelpg_has_branch_permission('member.read', branch_id, supplier_id))
  );
CREATE POLICY supplier_invitation_events_read_authorized ON public.supplier_invitation_events
  FOR SELECT TO aelpg_app
  USING (
    public.aelpg_has_supplier_permission('member.read', supplier_id)
    OR EXISTS (
      SELECT 1 FROM public.supplier_invitations invitation
      WHERE invitation.id = invitation_id AND invitation.supplier_id = supplier_id
        AND invitation.branch_id IS NOT NULL
        AND public.aelpg_has_branch_permission('member.read', invitation.branch_id, supplier_id)
    )
  );
CREATE POLICY notifications_recipient_read ON public.notifications
  FOR SELECT TO aelpg_app
  USING (recipient_user_id = public.aelpg_current_user_id());
CREATE POLICY notifications_recipient_update ON public.notifications
  FOR UPDATE TO aelpg_app
  USING (recipient_user_id = public.aelpg_current_user_id())
  WITH CHECK (recipient_user_id = public.aelpg_current_user_id());

REVOKE ALL ON public.supplier_invitations, public.supplier_invitation_events,
  public.notifications, public.notification_deliveries FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.supplier_invitations, public.supplier_invitation_events,
      public.notifications, public.notification_deliveries FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.supplier_invitations, public.supplier_invitation_events,
      public.notifications, public.notification_deliveries FROM authenticated;
  END IF;
END
$$;
GRANT SELECT (
  id, supplier_id, branch_id, invited_email, invited_role_id, invited_role_scope,
  invited_by_user_id, status, expires_at, accepted_by_user_id, accepted_at,
  declined_by_user_id, declined_at, revoked_by_user_id, revoked_at, last_sent_at,
  created_at, updated_at
) ON public.supplier_invitations TO aelpg_app;
GRANT SELECT ON public.supplier_invitation_events TO aelpg_app;
GRANT SELECT ON public.notifications TO aelpg_app;
GRANT UPDATE (read_at) ON public.notifications TO aelpg_app;
REVOKE INSERT, UPDATE, DELETE ON public.supplier_invitations,
  public.supplier_invitation_events, public.notifications, public.notification_deliveries FROM aelpg_app;
REVOKE ALL ON public.notification_deliveries FROM aelpg_app;

CREATE OR REPLACE FUNCTION public.aelpg_add_invitation_event(
  p_invitation_id uuid,
  p_supplier_id uuid,
  p_actor_id uuid,
  p_event_type text,
  p_from public.supplier_invitation_status,
  p_to public.supplier_invitation_status,
  p_request_id text,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  INSERT INTO public.supplier_invitation_events (
    invitation_id, supplier_id, actor_user_id, event_type,
    from_status, to_status, request_id, metadata, created_at
  ) VALUES (
    p_invitation_id, p_supplier_id, p_actor_id, p_event_type,
    p_from, p_to, p_request_id, coalesce(p_metadata, '{}'::jsonb), now()
  )
$$;

CREATE OR REPLACE FUNCTION public.aelpg_create_supplier_invitation(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_invited_email text,
  p_role_key text,
  p_token_hash text,
  p_expires_at timestamptz,
  p_encrypted_payload bytea,
  p_request_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_email text := lower(btrim(coalesce(p_invited_email, '')));
  v_role_id uuid;
  v_role_scope public.role_scope;
  v_supplier_name text;
  v_branch_name text;
  v_invitation_id uuid := gen_random_uuid();
  v_recipient_id uuid;
  v_recipient_name text;
  v_actor_name text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_actor_id AND account_status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'An active account is required' USING ERRCODE = '42501';
  END IF;
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
    OR p_expires_at IS NULL OR p_expires_at NOT BETWEEN now() + interval '1 hour' AND now() + interval '30 days'
    OR p_encrypted_payload IS NULL OR octet_length(p_encrypted_payload) > 16384
    OR p_request_id IS NULL OR length(p_request_id) > 100
    OR v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'Invitation details are invalid' USING ERRCODE = '22023';
  END IF;
  SELECT role.id, role.scope INTO v_role_id, v_role_scope
    FROM public.roles role WHERE role.key = p_role_key;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation role is not available' USING ERRCODE = '22023'; END IF;

  SELECT supplier.name INTO v_supplier_name
    FROM public.suppliers supplier
   WHERE supplier.id = p_supplier_id
     AND supplier.status = 'ACTIVE'
     AND supplier.application_status = 'APPROVED';
  IF v_supplier_name IS NULL THEN
    RAISE EXCEPTION 'An active, approved supplier is required' USING ERRCODE = '55000';
  END IF;

  SELECT concat_ws(' ', profile.first_name, profile.last_name)
    INTO v_actor_name FROM public.profiles profile WHERE profile.id = v_actor_id;

  IF p_branch_id IS NULL THEN
    IF v_role_scope <> 'SUPPLIER' OR p_role_key = 'SUPPLIER_OWNER' THEN
      RAISE EXCEPTION 'The selected role is not available for a supplier invitation' USING ERRCODE = '42501';
    END IF;
    IF NOT public.aelpg_has_supplier_permission('member.invite', p_supplier_id)
      OR NOT EXISTS (
        SELECT 1
          FROM public.supplier_members member
          JOIN public.supplier_member_roles member_role
            ON member_role.supplier_member_id = member.id AND member_role.supplier_id = member.supplier_id
          JOIN public.roles role ON role.id = member_role.role_id AND role.scope = member_role.role_scope
         WHERE member.supplier_id = p_supplier_id AND member.user_id = v_actor_id
           AND member.status = 'ACTIVE' AND role.key IN ('SUPPLIER_OWNER', 'SUPPLIER_ADMIN')
      ) THEN
      RAISE EXCEPTION 'Supplier invitation permission is required' USING ERRCODE = '42501';
    END IF;
    IF p_role_key = 'SUPPLIER_ADMIN' AND NOT EXISTS (
      SELECT 1 FROM public.supplier_members member
      JOIN public.supplier_member_roles member_role
        ON member_role.supplier_member_id = member.id AND member_role.supplier_id = member.supplier_id
      JOIN public.roles role ON role.id = member_role.role_id AND role.scope = member_role.role_scope
      WHERE member.supplier_id = p_supplier_id AND member.user_id = v_actor_id
        AND member.status = 'ACTIVE' AND role.key = 'SUPPLIER_OWNER'
    ) THEN
      RAISE EXCEPTION 'Only a supplier owner may invite a supplier administrator' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF v_role_scope <> 'BRANCH' OR p_role_key <> 'BRANCH_MANAGER'
      OR NOT public.aelpg_has_branch_permission('member.manage', p_branch_id, p_supplier_id)
      OR NOT EXISTS (
        SELECT 1 FROM public.branches branch
        WHERE branch.id = p_branch_id AND branch.supplier_id = p_supplier_id AND branch.status = 'ACTIVE'
      ) THEN
      RAISE EXCEPTION 'The selected branch invitation is not authorized' USING ERRCODE = '42501';
    END IF;
    SELECT name INTO v_branch_name FROM public.branches
      WHERE id = p_branch_id AND supplier_id = p_supplier_id;
  END IF;

  UPDATE public.supplier_invitations invitation
     SET status = 'EXPIRED', token_hash = NULL, updated_at = now()
   WHERE invitation.supplier_id = p_supplier_id
     AND invitation.branch_id IS NOT DISTINCT FROM p_branch_id
     AND invitation.invited_email = v_email
     AND invitation.status = 'PENDING' AND invitation.expires_at <= now();

  SELECT profile.id INTO v_recipient_id FROM public.profiles profile
   WHERE lower(btrim(profile.email)) = v_email AND profile.account_status = 'ACTIVE';
  IF v_recipient_id IS NOT NULL AND (
    (p_branch_id IS NULL AND EXISTS (
      SELECT 1 FROM public.supplier_members member
      WHERE member.supplier_id = p_supplier_id AND member.user_id = v_recipient_id AND member.status = 'ACTIVE'
    ))
    OR (p_branch_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.branch_members member
      WHERE member.supplier_id = p_supplier_id AND member.branch_id = p_branch_id
        AND member.user_id = v_recipient_id AND member.status = 'ACTIVE'
    ))
  ) THEN
    RAISE EXCEPTION 'The recipient already has an active membership in this scope' USING ERRCODE = '23505';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.supplier_invitations invitation
    WHERE invitation.supplier_id = p_supplier_id
      AND invitation.branch_id IS NOT DISTINCT FROM p_branch_id
      AND invitation.invited_email = v_email
      AND invitation.status = 'PENDING' AND invitation.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'An active invitation already exists for this scope' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.supplier_invitations (
    id, supplier_id, branch_id, invited_email, invited_role_id, invited_role_scope,
    invited_by_user_id, token_hash, status, expires_at, last_sent_at, created_at, updated_at
  ) VALUES (
    v_invitation_id, p_supplier_id, p_branch_id, v_email, v_role_id, v_role_scope,
    v_actor_id, p_token_hash, 'PENDING', p_expires_at, now(), now(), now()
  );
  PERFORM public.aelpg_add_invitation_event(
    v_invitation_id, p_supplier_id, v_actor_id, 'CREATED', NULL, 'PENDING', p_request_id,
    jsonb_build_object('scope', CASE WHEN p_branch_id IS NULL THEN 'SUPPLIER' ELSE 'BRANCH' END)
  );
  INSERT INTO public.audIt_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'staff.invitation_created', 'supplier_invitation',
    v_invitation_id::text, p_request_id, 'success',
    jsonb_build_object('scope', CASE WHEN p_branch_id IS NULL THEN 'SUPPLIER' ELSE 'BRANCH' END, 'role', p_role_key)
  );

  IF v_recipient_id IS NOT NULL THEN
    SELECT concat_ws(' ', first_name, last_name) INTO v_recipient_name
      FROM public.profiles WHERE id = v_recipient_id;
    INSERT INTO public.notifications (
      recipient_user_id, supplier_id, branch_id, event_type, title, message,
      resource_type, resource_id, deduplication_key
    ) VALUES (
      v_recipient_id, p_supplier_id, p_branch_id, 'STAFF_INVITATION_CREATED',
      'Supplier staff invitation', 'You have an invitation to join a supplier team.',
      'supplier_invitation', v_invitation_id::text, 'staff-invitation-created:' || v_invitation_id::text
    ) ON CONFLICT (deduplication_key) DO NOTHING;
  END IF;
  INSERT INTO public.notification_deliveries (
    invitation_id, recipient_user_id, recipient_email, template_key, encrypted_payload,
    deduplication_key, status, next_attempt_at
  ) VALUES (
    v_invitation_id, v_recipient_id, v_email, 'staff-invitation', p_encrypted_payload,
    'staff-invitation:' || v_invitation_id::text || ':1', 'PENDING', now()
  );
  RETURN v_invitation_id;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_resolve_supplier_invitation(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_invitation public.supplier_invitations%ROWTYPE;
  v_supplier_name text;
  v_branch_name text;
  v_role_name text;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
    RETURN jsonb_build_object('status', 'INVALID');
  END IF;
  SELECT * INTO v_invitation FROM public.supplier_invitations
   WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('status', 'INVALID'); END IF;
  IF v_invitation.status <> 'PENDING' THEN
    RETURN jsonb_build_object('status', 'INVALID');
  END IF;
  IF v_invitation.expires_at <= now() THEN
    UPDATE public.supplier_invitations
       SET status = 'EXPIRED', token_hash = NULL, updated_at = now()
     WHERE id = v_invitation.id;
    PERFORM public.aelpg_add_invitation_event(
      v_invitation.id, v_invitation.supplier_id, NULL, 'EXPIRED', 'PENDING', 'EXPIRED', NULL, '{}'::jsonb
    );
    RETURN jsonb_build_object('status', 'EXPIRED');
  END IF;
  SELECT name INTO v_supplier_name FROM public.suppliers WHERE id = v_invitation.supplier_id;
  SELECT name INTO v_branch_name FROM public.branches
    WHERE id = v_invitation.branch_id AND supplier_id = v_invitation.supplier_id;
  SELECT name INTO v_role_name FROM public.roles
    WHERE id = v_invitation.invited_role_id AND scope = v_invitation.invited_role_scope;
  RETURN jsonb_build_object(
    'status', 'PENDING', 'supplierName', v_supplier_name, 'branchName', v_branch_name,
    'roleName', v_role_name, 'scope', CASE WHEN v_invitation.branch_id IS NULL THEN 'SUPPLIER' ELSE 'BRANCH' END,
    'expiresAt', v_invitation.expires_at
  );
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_resend_supplier_invitation(
  p_supplier_id uuid,
  p_invitation_id uuid,
  p_token_hash text,
  p_expires_at timestamptz,
  p_encrypted_payload bytea,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_invitation public.supplier_invitations%ROWTYPE;
  v_generation integer;
BEGIN
  SELECT * INTO v_invitation FROM public.supplier_invitations
   WHERE id = p_invitation_id AND supplier_id = p_supplier_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT (
    (v_invitation.branch_id IS NULL AND public.aelpg_has_supplier_permission('member.invite', p_supplier_id))
    OR (v_invitation.branch_id IS NOT NULL AND public.aelpg_has_branch_permission('member.manage', v_invitation.branch_id, p_supplier_id))
  ) THEN RAISE EXCEPTION 'Invitation permission is required' USING ERRCODE = '42501'; END IF;
  IF v_invitation.status <> 'PENDING' OR v_invitation.expires_at <= now() THEN
    IF v_invitation.status = 'PENDING' THEN
      UPDATE public.supplier_invitations SET status='EXPIRED', token_hash=NULL, updated_at=now()
       WHERE id=p_invitation_id;
      PERFORM public.aelpg_add_invitation_event(
        p_invitation_id, p_supplier_id, NULL, 'EXPIRED', 'PENDING', 'EXPIRED', p_request_id, '{}'::jsonb
      );
    END IF;
    RETURN false;
  END IF;
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
    OR p_expires_at NOT BETWEEN now() + interval '1 hour' AND now() + interval '30 days'
    OR p_encrypted_payload IS NULL OR octet_length(p_encrypted_payload) > 16384 THEN
    RAISE EXCEPTION 'Invitation resend details are invalid' USING ERRCODE = '22023';
  END IF;
  SELECT count(*)::integer + 1 INTO v_generation
    FROM public.supplier_invitation_events WHERE invitation_id = p_invitation_id;
  UPDATE public.supplier_invitations
     SET token_hash=p_token_hash, expires_at=p_expires_at, last_sent_at=now(), updated_at=now()
   WHERE id=p_invitation_id;
  PERFORM public.aelpg_add_invitation_event(
    p_invitation_id, p_supplier_id, v_actor_id, 'RESENT', 'PENDING', 'PENDING', p_request_id,
    jsonb_build_object('generation', v_generation)
  );
  INSERT INTO public.notification_deliveries (
    invitation_id, recipient_user_id, recipient_email, template_key, encrypted_payload,
    deduplication_key, status, next_attempt_at
  ) VALUES (
    p_invitation_id, NULL, v_invitation.invited_email, 'staff-invitation-resend', p_encrypted_payload,
    'staff-invitation:' || p_invitation_id::text || ':' || v_generation::text, 'PENDING', now()
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'staff.invitation_resent', 'supplier_invitation',
    p_invitation_id::text, p_request_id, 'success', jsonb_build_object('generation', v_generation)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_end_supplier_invitation(
  p_supplier_id uuid,
  p_invitation_id uuid,
  p_transition text,
  p_request_id text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_invitation public.supplier_invitations%ROWTYPE;
  v_next public.supplier_invitation_status;
BEGIN
  SELECT * INTO v_invitation FROM public.supplier_invitations
   WHERE id=p_invitation_id AND supplier_id=p_supplier_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT (
    (v_invitation.branch_id IS NULL AND public.aelpg_has_supplier_permission('member.manage', p_supplier_id))
    OR (v_invitation.branch_id IS NOT NULL AND public.aelpg_has_branch_permission('member.manage', v_invitation.branch_id, p_supplier_id))
  ) THEN RAISE EXCEPTION 'Invitation management permission is required' USING ERRCODE = '42501'; END IF;
  IF v_invitation.status <> 'PENDING' THEN RETURN false; END IF;
  IF p_transition NOT IN ('REVOKED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Invitation transition is invalid' USING ERRCODE = '22023';
  END IF;
  v_next := p_transition::public.supplier_invitation_status;
  UPDATE public.supplier_invitations
     SET status=v_next, token_hash=NULL,
         revoked_by_user_id=CASE WHEN v_next='REVOKED' THEN v_actor_id ELSE NULL END,
         revoked_at=CASE WHEN v_next='REVOKED' THEN now() ELSE NULL END,
         updated_at=now()
   WHERE id=p_invitation_id;
  PERFORM public.aelpg_add_invitation_event(
    p_invitation_id, p_supplier_id, v_actor_id, p_transition, 'PENDING', v_next, p_request_id, '{}'::jsonb
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'staff.invitation_' || lower(p_transition), 'supplier_invitation',
    p_invitation_id::text, p_request_id, 'success', '{}'::jsonb
  );
  IF v_next='REVOKED' THEN
    INSERT INTO public.notifications (
      recipient_user_id, supplier_id, branch_id, event_type, title, message,
      resource_type, resource_id, deduplication_key
    )
    SELECT profile.id, p_supplier_id, v_invitation.branch_id, 'STAFF_INVITATION_REVOKED',
           'Supplier invitation revoked', 'A supplier team invitation was revoked.',
           'supplier_invitation', p_invitation_id::text,
           'staff-invitation-revoked:' || p_invitation_id::text
      FROM public.profiles profile
     WHERE lower(btrim(profile.email))=v_invitation.invited_email
       AND profile.account_status='ACTIVE'
    ON CONFLICT (deduplication_key) DO NOTHING;
  END IF;
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_accept_supplier_invitation(
  p_token_hash text,
  p_request_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_profile public.profiles%ROWTYPE;
  v_invitation public.supplier_invitations%ROWTYPE;
  v_role_key text;
  v_supplier_name text;
  v_branch_name text;
  v_membership_id uuid;
  v_next public.supplier_invitation_status := 'ACCEPTED';
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
    RETURN jsonb_build_object('result', 'INVALID');
  END IF;
  SELECT * INTO v_invitation FROM public.supplier_invitations
   WHERE token_hash=p_token_hash FOR UPDATE;
  IF NOT FOUND OR v_invitation.status <> 'PENDING' THEN
    RETURN jsonb_build_object('result', 'INVALID');
  END IF;
  IF v_invitation.expires_at <= now() THEN
    UPDATE public.supplier_invitations SET status='EXPIRED', token_hash=NULL, updated_at=now()
     WHERE id=v_invitation.id;
    PERFORM public.aelpg_add_invitation_event(
      v_invitation.id, v_invitation.supplier_id, v_actor_id, 'EXPIRED', 'PENDING', 'EXPIRED', p_request_id, '{}'::jsonb
    );
    RETURN jsonb_build_object('result', 'EXPIRED');
  END IF;
  SELECT * INTO v_profile FROM public.profiles
   WHERE id=v_actor_id AND account_status='ACTIVE';
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'ACCOUNT_INELIGIBLE'); END IF;
  IF lower(btrim(v_profile.email)) <> v_invitation.invited_email THEN
    RETURN jsonb_build_object('result', 'EMAIL_MISMATCH');
  END IF;
  IF NOT (
    (v_invitation.branch_id IS NULL AND public.aelpg_has_supplier_permission('member.invite', v_invitation.supplier_id))
    OR (v_invitation.branch_id IS NOT NULL AND public.aelpg_has_branch_permission('member.manage', v_invitation.branch_id, v_invitation.supplier_id))
  ) THEN
    UPDATE public.supplier_invitations SET status='REVOKED', token_hash=NULL,
      revoked_at=now(), updated_at=now() WHERE id=v_invitation.id;
    PERFORM public.aelpg_add_invitation_event(
      v_invitation.id, v_invitation.supplier_id, NULL, 'REVOKED', 'PENDING', 'REVOKED', p_request_id,
      jsonb_build_object('reason', 'inviter_authority_revoked')
    );
    RETURN jsonb_build_object('result', 'INVITER_AUTHORITY_REVOKED');
  END IF;
  SELECT supplier.name INTO v_supplier_name FROM public.suppliers supplier
   WHERE supplier.id=v_invitation.supplier_id AND supplier.status='ACTIVE'
     AND supplier.application_status='APPROVED';
  IF v_supplier_name IS NULL THEN RETURN jsonb_build_object('result', 'SUPPLIER_INELIGIBLE'); END IF;
  SELECT role.key INTO v_role_key FROM public.roles role
   WHERE role.id=v_invitation.invited_role_id AND role.scope=v_invitation.invited_role_scope;
  IF v_role_key IS NULL OR v_role_key='SUPPLIER_OWNER' THEN
    RETURN jsonb_build_object('result', 'ROLE_INELIGIBLE');
  END IF;

  IF v_invitation.branch_id IS NULL THEN
    IF v_invitation.invited_role_scope <> 'SUPPLIER'
      OR EXISTS (
        SELECT 1 FROM public.supplier_members member
        WHERE member.supplier_id=v_invitation.supplier_id AND member.user_id=v_actor_id
          AND member.status IN ('ACTIVE', 'SUSPENDED')
      ) THEN
      RETURN jsonb_build_object('result', 'MEMBERSHIP_CONFLICT');
    END IF;
    INSERT INTO public.supplier_members (
      id, supplier_id, user_id, status, invited_by_id, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), v_invitation.supplier_id, v_actor_id, 'ACTIVE',
      v_invitation.invited_by_user_id, now(), now()
    ) RETURNING id INTO v_membership_id;
    INSERT INTO public.supplier_member_roles (
      supplier_member_id, supplier_id, role_id, role_scope, assigned_by_id, assigned_at
    ) VALUES (
      v_membership_id, v_invitation.supplier_id, v_invitation.invited_role_id,
      'SUPPLIER', v_invitation.invited_by_user_id, now()
    );
  ELSE
    IF v_invitation.invited_role_scope <> 'BRANCH'
      OR NOT EXISTS (
        SELECT 1 FROM public.branches branch
         WHERE branch.id=v_invitation.branch_id AND branch.supplier_id=v_invitation.supplier_id
           AND branch.status='ACTIVE'
      ) THEN
      RETURN jsonb_build_object('result', 'BRANCH_INELIGIBLE');
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.supplier_members member
       WHERE member.supplier_id=v_invitation.supplier_id AND member.user_id=v_actor_id
         AND member.status IN ('REVOKED','SUSPENDED')
    ) OR EXISTS (
      SELECT 1 FROM public.branch_members member
       WHERE member.branch_id=v_invitation.branch_id AND member.supplier_id=v_invitation.supplier_id
         AND member.user_id=v_actor_id AND member.status IN ('ACTIVE','SUSPENDED')
    ) THEN
      RETURN jsonb_build_object('result', 'MEMBERSHIP_CONFLICT');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.supplier_members member
       WHERE member.supplier_id=v_invitation.supplier_id AND member.user_id=v_actor_id AND member.status='ACTIVE'
    ) THEN
      INSERT INTO public.supplier_members (
        id, supplier_id, user_id, status, invited_by_id, created_at, updated_at
      ) VALUES (
        gen_random_uuid(), v_invitation.supplier_id, v_actor_id, 'ACTIVE',
        v_invitation.invited_by_user_id, now(), now()
      );
    END IF;
    INSERT INTO public.branch_members (
      id, supplier_id, branch_id, user_id, role_id, role_scope, status, assigned_by_id, created_at
    ) VALUES (
      gen_random_uuid(), v_invitation.supplier_id, v_invitation.branch_id, v_actor_id,
      v_invitation.invited_role_id, 'BRANCH', 'ACTIVE', v_invitation.invited_by_user_id, now()
    );
    SELECT name INTO v_branch_name FROM public.branches
      WHERE id=v_invitation.branch_id AND supplier_id=v_invitation.supplier_id;
  END IF;

  UPDATE public.supplier_invitations SET status='ACCEPTED', token_hash=NULL,
    accepted_by_user_id=v_actor_id, accepted_at=now(), updated_at=now()
   WHERE id=v_invitation.id;
  PERFORM public.aelpg_add_invitation_event(
    v_invitation.id, v_invitation.supplier_id, v_actor_id, 'ACCEPTED', 'PENDING', v_next, p_request_id,
    jsonb_build_object('scope', CASE WHEN v_invitation.branch_id IS NULL THEN 'SUPPLIER' ELSE 'BRANCH' END)
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, v_invitation.supplier_id, 'staff.invitation_accepted', 'supplier_invitation',
    v_invitation.id::text, p_request_id, 'success', jsonb_build_object('role', v_role_key)
  );
  INSERT INTO public.notifications (
    recipient_user_id, supplier_id, branch_id, event_type, title, message,
    resource_type, resource_id, deduplication_key
  ) VALUES (
    v_invitation.invited_by_user_id, v_invitation.supplier_id, v_invitation.branch_id,
    'STAFF_INVITATION_ACCEPTED', 'Staff invitation accepted',
    'An invited person accepted a supplier team invitation.',
    'supplier_invitation', v_invitation.id::text, 'staff-invitation-accepted:' || v_invitation.id::text
  ) ON CONFLICT (deduplication_key) DO NOTHING;
  RETURN jsonb_build_object(
    'result', 'ACCEPTED', 'supplierId', v_invitation.supplier_id,
    'branchId', v_invitation.branch_id, 'supplierName', v_supplier_name, 'branchName', v_branch_name
  );
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_decline_supplier_invitation(
  p_token_hash text,
  p_request_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_actor_id uuid := public.aelpg_current_user_id();
  v_email text;
  v_invitation public.supplier_invitations%ROWTYPE;
BEGIN
  IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
    RETURN jsonb_build_object('result', 'INVALID');
  END IF;
  SELECT * INTO v_invitation FROM public.supplier_invitations
   WHERE token_hash=p_token_hash FOR UPDATE;
  IF NOT FOUND OR v_invitation.status <> 'PENDING' THEN
    RETURN jsonb_build_object('result', 'INVALID');
  END IF;
  SELECT lower(btrim(email)) INTO v_email FROM public.profiles
   WHERE id=v_actor_id AND account_status='ACTIVE';
  IF v_email IS NULL THEN RETURN jsonb_build_object('result', 'ACCOUNT_INELIGIBLE'); END IF;
  IF v_email <> v_invitation.invited_email THEN RETURN jsonb_build_object('result', 'EMAIL_MISMATCH'); END IF;
  IF v_invitation.expires_at <= now() THEN
    UPDATE public.supplier_invitations SET status='EXPIRED', token_hash=NULL, updated_at=now()
     WHERE id=v_invitation.id;
    PERFORM public.aelpg_add_invitation_event(
      v_invitation.id, v_invitation.supplier_id, v_actor_id, 'EXPIRED', 'PENDING', 'EXPIRED', p_request_id, '{}'::jsonb
    );
    RETURN jsonb_build_object('result', 'EXPIRED');
  END IF;
  UPDATE public.supplier_invitations SET status='DECLINED', token_hash=NULL,
    declined_by_user_id=v_actor_id, declined_at=now(), updated_at=now()
   WHERE id=v_invitation.id;
  PERFORM public.aelpg_add_invitation_event(
    v_invitation.id, v_invitation.supplier_id, v_actor_id, 'DECLINED', 'PENDING', 'DECLINED', p_request_id, '{}'::jsonb
  );
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, v_invitation.supplier_id, 'staff.invitation_declined', 'supplier_invitation',
    v_invitation.id::text, p_request_id, 'success', '{}'::jsonb
  );
  INSERT INTO public.notifications (
    recipient_user_id, supplier_id, branch_id, event_type, title, message,
    resource_type, resource_id, deduplication_key
  ) VALUES (
    v_invitation.invited_by_user_id, v_invitation.supplier_id, v_invitation.branch_id,
    'STAFF_INVITATION_DECLINED', 'Staff invitation declined',
    'An invited person declined a supplier team invitation.',
    'supplier_invitation', v_invitation.id::text, 'staff-invitation-declined:' || v_invitation.id::text
  ) ON CONFLICT (deduplication_key) DO NOTHING;
  RETURN jsonb_build_object('result', 'DECLINED');
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_claim_notification_deliveries(
  p_worker_id uuid,
  p_limit integer
)
RETURNS TABLE (
  id uuid,
  recipient_email text,
  template_key text,
  event_type text,
  supplier_id uuid,
  notification_title text,
  notification_message text,
  resource_type text,
  resource_id text,
  encrypted_payload bytea,
  attempt_count integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  WITH abandoned AS (
    UPDATE public.notification_deliveries delivery
       SET status='FAILED', encrypted_payload=NULL, lease_id=NULL,
           processing_started_at=NULL, failure_class='worker_lease_expired', updated_at=now()
     WHERE delivery.status='PROCESSING' AND delivery.attempt_count >= 5
       AND delivery.processing_started_at < now() - interval '5 minutes'
    RETURNING delivery.id
  ), due AS (
    SELECT delivery.id
      FROM public.notification_deliveries delivery
     WHERE delivery.attempt_count < 5
       AND ((delivery.status='PENDING' AND delivery.next_attempt_at <= now())
         OR (delivery.status='PROCESSING' AND delivery.processing_started_at < now() - interval '5 minutes'))
     ORDER BY delivery.next_attempt_at, delivery.created_at
     FOR UPDATE SKIP LOCKED
     LIMIT greatest(1, least(coalesce(p_limit, 1), 25))
  ), claimed AS (
    UPDATE public.notification_deliveries delivery
       SET status='PROCESSING', processing_started_at=now(), lease_id=p_worker_id,
           attempt_count=delivery.attempt_count + 1, updated_at=now()
      FROM due
     WHERE delivery.id=due.id
    RETURNING delivery.*
  )
  SELECT claimed.id, claimed.recipient_email::text, claimed.template_key::text,
         notification.event_type::text, notification.supplier_id,
         notification.title::text, notification.message::text,
         notification.resource_type::text, notification.resource_id::text,
         claimed.encrypted_payload, claimed.attempt_count
    FROM claimed
    LEFT JOIN public.notifications notification ON notification.id=claimed.notification_id
$$;

CREATE OR REPLACE FUNCTION public.aelpg_complete_notification_delivery(
  p_delivery_id uuid,
  p_worker_id uuid,
  p_provider_accepted boolean,
  p_retryable boolean,
  p_failure_class text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_attempt integer;
BEGIN
  IF p_failure_class IS NOT NULL AND p_failure_class !~ '^[a-z0-9_-]{1,80}$' THEN
    RAISE EXCEPTION 'Delivery failure classification is invalid' USING ERRCODE = '22023';
  END IF;
  SELECT attempt_count INTO v_attempt FROM public.notification_deliveries
   WHERE id=p_delivery_id AND status='PROCESSING' AND lease_id=p_worker_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_provider_accepted THEN
    UPDATE public.notification_deliveries
       SET status='PROVIDER_ACCEPTED', provider_accepted_at=now(), processing_started_at=NULL,
           lease_id=NULL, encrypted_payload=NULL, failure_class=NULL, updated_at=now()
     WHERE id=p_delivery_id;
  ELSIF p_retryable AND v_attempt < 5 THEN
    UPDATE public.notification_deliveries
       SET status='PENDING', processing_started_at=NULL, lease_id=NULL,
           next_attempt_at=now() + make_interval(mins => least(60, (2 ^ v_attempt)::integer)),
           failure_class=p_failure_class, updated_at=now()
     WHERE id=p_delivery_id;
  ELSE
    UPDATE public.notification_deliveries
       SET status='FAILED', processing_started_at=NULL, lease_id=NULL,
           encrypted_payload=NULL, failure_class=p_failure_class, updated_at=now()
     WHERE id=p_delivery_id;
  END IF;
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_mark_notification_read(p_notification_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  UPDATE public.notifications notification SET read_at=coalesce(read_at, now())
   WHERE notification.id=p_notification_id
     AND notification.recipient_user_id=public.aelpg_current_user_id()
   RETURNING true
$$;

CREATE OR REPLACE FUNCTION public.aelpg_mark_all_notifications_read()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  WITH changed AS (
    UPDATE public.notifications notification SET read_at=now()
     WHERE notification.recipient_user_id=public.aelpg_current_user_id() AND read_at IS NULL
     RETURNING 1
  ) SELECT count(*)::integer FROM changed
$$;

CREATE OR REPLACE FUNCTION public.aelpg_set_supplier_member_role(
  p_supplier_id uuid,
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
  v_member_id uuid;
  v_role_id uuid;
  v_actor_is_owner boolean;
BEGIN
  IF p_target_user_id = v_actor_id OR p_role_key = 'SUPPLIER_OWNER' THEN
    RAISE EXCEPTION 'This supplier role change is not permitted' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aelpg_has_supplier_permission('member.manage', p_supplier_id) THEN
    RAISE EXCEPTION 'Permission denied for this supplier' USING ERRCODE = '42501';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM public.supplier_members member
    JOIN public.supplier_member_roles member_role
      ON member_role.supplier_member_id=member.id AND member_role.supplier_id=member.supplier_id
    JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
    WHERE member.supplier_id=p_supplier_id AND member.user_id=v_actor_id
      AND member.status='ACTIVE' AND role.key='SUPPLIER_OWNER'
  ) INTO v_actor_is_owner;
  IF p_role_key='SUPPLIER_ADMIN' AND NOT v_actor_is_owner THEN
    RAISE EXCEPTION 'Only a supplier owner may assign the administrator role' USING ERRCODE = '42501';
  END IF;
  SELECT id INTO v_role_id FROM public.roles
   WHERE key=p_role_key AND scope='SUPPLIER'
     AND key IN ('SUPPLIER_ADMIN','INVENTORY_MANAGER','SALES_PERSONNEL','DISPATCHER','DELIVERY_PERSONNEL','ACCOUNTANT');
  IF v_role_id IS NULL THEN RAISE EXCEPTION 'Supplier role is not available' USING ERRCODE = '22023'; END IF;
  SELECT id INTO v_member_id FROM public.supplier_members
   WHERE supplier_id=p_supplier_id AND user_id=p_target_user_id AND status='ACTIVE' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active supplier membership not found' USING ERRCODE = 'P0002'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.supplier_member_roles member_role
    JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
    WHERE member_role.supplier_member_id=v_member_id AND role.key='SUPPLIER_OWNER'
  ) THEN
    RAISE EXCEPTION 'Supplier owner role changes require the separate ownership workflow' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.supplier_member_roles member_role
     WHERE member_role.supplier_member_id=v_member_id AND member_role.role_id=v_role_id
  ) AND (SELECT count(*) FROM public.supplier_member_roles WHERE supplier_member_id=v_member_id)=1 THEN
    RETURN false;
  END IF;
  DELETE FROM public.supplier_member_roles WHERE supplier_member_id=v_member_id;
  INSERT INTO public.supplier_member_roles (
    supplier_member_id, supplier_id, role_id, role_scope, assigned_by_id, assigned_at
  ) VALUES (v_member_id, p_supplier_id, v_role_id, 'SUPPLIER', v_actor_id, now());
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.member_role_changed', 'supplier_member',
    p_target_user_id::text, p_request_id, 'success', jsonb_build_object('role_key', p_role_key)
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_emit_compliance_expiry_notifications()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_created integer;
BEGIN
  WITH expiring AS (
    SELECT record.id AS record_id, record.supplier_id,
           CASE WHEN record.expires_at < current_date THEN 'COMPLIANCE_DOCUMENT_EXPIRED'::public.notification_event_type
                ELSE 'COMPLIANCE_DOCUMENT_EXPIRING'::public.notification_event_type END AS event_type,
           CASE WHEN record.expires_at < current_date THEN 'Compliance document expired'
                ELSE 'Compliance document expiring soon' END AS title,
           CASE WHEN record.expires_at < current_date THEN 'A supplier compliance record needs attention.'
                ELSE 'A supplier compliance record expires within 30 days.' END AS message
      FROM public.compliance_records record
      JOIN public.suppliers supplier ON supplier.id=record.supplier_id
     WHERE record.status='VERIFIED' AND record.expires_at IS NOT NULL
       AND record.expires_at <= current_date + 30
       AND supplier.status='ACTIVE' AND supplier.application_status='APPROVED'
       AND EXISTS (
         SELECT 1 FROM public.compliance_documents document
          WHERE document.compliance_record_id=record.id AND document.supplier_id=record.supplier_id
            AND document.status='VERIFIED' AND document.scan_status='CLEAN'
       )
  ), recipients AS (
    SELECT DISTINCT expiring.record_id, expiring.supplier_id, expiring.event_type,
           expiring.title, expiring.message, member.user_id, profile.email
      FROM expiring
      JOIN public.supplier_members member ON member.supplier_id=expiring.supplier_id AND member.status='ACTIVE'
      JOIN public.supplier_member_roles member_role
        ON member_role.supplier_member_id=member.id AND member_role.supplier_id=member.supplier_id
      JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
      JOIN public.profiles profile ON profile.id=member.user_id AND profile.account_status='ACTIVE'
     WHERE role.key IN ('SUPPLIER_OWNER','SUPPLIER_ADMIN')
  ), inserted AS (
    INSERT INTO public.notifications (
      recipient_user_id, supplier_id, event_type, title, message,
      resource_type, resource_id, deduplication_key
    )
    SELECT user_id, supplier_id, event_type, title, message, 'compliance_record', record_id::text,
           'compliance-expiry:' || event_type::text || ':' || user_id::text || ':' || record_id::text
      FROM recipients
    ON CONFLICT (deduplication_key) DO NOTHING
    RETURNING id, recipient_user_id
  ), deliveries AS (
    INSERT INTO public.notification_deliveries (
      notification_id, recipient_user_id, recipient_email, template_key, deduplication_key
    )
    SELECT inserted.id, inserted.recipient_user_id, profile.email,
           CASE WHEN notification.event_type='COMPLIANCE_DOCUMENT_EXPIRED'
             THEN 'compliance-document-expired' ELSE 'compliance-document-expiring' END,
           'notification:' || inserted.id::text
      FROM inserted
      JOIN public.profiles profile ON profile.id=inserted.recipient_user_id
      JOIN public.notifications notification ON notification.id=inserted.id
    ON CONFLICT (deduplication_key) DO NOTHING
    RETURNING id
  ) SELECT count(*) INTO v_created FROM inserted;
  RETURN v_created;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_notify_supplier_state_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_event public.notification_event_type;
  v_title text;
  v_message text;
  v_template text;
BEGIN
  IF NEW.application_status IS DISTINCT FROM OLD.application_status THEN
    v_event := CASE NEW.application_status::text
      WHEN 'SUBMITTED' THEN 'SUPPLIER_APPLICATION_SUBMITTED'::public.notification_event_type
      WHEN 'NEEDS_CHANGES' THEN 'SUPPLIER_INFORMATION_REQUESTED'::public.notification_event_type
      WHEN 'APPROVED' THEN 'SUPPLIER_APPLICATION_APPROVED'::public.notification_event_type
      WHEN 'REJECTED' THEN 'SUPPLIER_APPLICATION_REJECTED'::public.notification_event_type
      ELSE NULL END;
    IF v_event IS NOT NULL THEN
      v_title := CASE v_event
        WHEN 'SUPPLIER_APPLICATION_SUBMITTED' THEN 'Supplier application submitted'
        WHEN 'SUPPLIER_INFORMATION_REQUESTED' THEN 'Supplier information requested'
        WHEN 'SUPPLIER_APPLICATION_APPROVED' THEN 'Supplier application approved'
        ELSE 'Supplier application update' END;
      v_message := CASE v_event
        WHEN 'SUPPLIER_APPLICATION_SUBMITTED' THEN 'A supplier application is ready for review.'
        WHEN 'SUPPLIER_INFORMATION_REQUESTED' THEN 'Review the requested changes to your supplier application.'
        WHEN 'SUPPLIER_APPLICATION_APPROVED' THEN 'Your supplier application has been approved.'
        ELSE 'Your supplier application has a review update.' END;
      IF v_event='SUPPLIER_APPLICATION_SUBMITTED' THEN
        INSERT INTO public.notifications (
          recipient_user_id, supplier_id, event_type, title, message,
          resource_type, resource_id, deduplication_key
        )
        SELECT DISTINCT user_role.user_id, NEW.id, v_event, v_title, v_message,
               'supplier_application', NEW.id::text,
               'supplier-state:' || NEW.id::text || ':' || v_event::text || ':' || NEW.application_status::text
          FROM public.user_roles user_role
          JOIN public.roles role ON role.id=user_role.role_id AND role.scope='PLATFORM'
          JOIN public.role_permissions role_permission ON role_permission.role_id=role.id
          JOIN public.permissions permission ON permission.id=role_permission.permission_id AND permission.key='supplier.verify'
          JOIN public.profiles profile ON profile.id=user_role.user_id AND profile.account_status='ACTIVE'
         WHERE user_role.role_scope='PLATFORM'
        ON CONFLICT (deduplication_key) DO NOTHING;
        INSERT INTO public.notification_deliveries (
          notification_id, recipient_user_id, recipient_email, template_key, deduplication_key
        )
        SELECT notification.id, notification.recipient_user_id, profile.email, 'supplier-application-submitted',
               'notification:' || notification.id::text
          FROM public.notifications notification
          JOIN public.profiles profile ON profile.id=notification.recipient_user_id
         WHERE notification.supplier_id=NEW.id AND notification.event_type=v_event
           AND notification.deduplication_key LIKE 'supplier-state:' || NEW.id::text || ':' || v_event::text || '%'
        ON CONFLICT (deduplication_key) DO NOTHING;
      ELSE
        INSERT INTO public.notifications (
          recipient_user_id, supplier_id, event_type, title, message,
          resource_type, resource_id, deduplication_key
        )
        SELECT DISTINCT member.user_id, NEW.id, v_event, v_title, v_message,
               'supplier_application', NEW.id::text,
               'supplier-state:' || NEW.id::text || ':' || v_event::text || ':' || NEW.application_status::text
          FROM public.supplier_members member
          JOIN public.supplier_member_roles member_role
            ON member_role.supplier_member_id=member.id AND member_role.supplier_id=member.supplier_id
          JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
          JOIN public.profiles profile ON profile.id=member.user_id AND profile.account_status='ACTIVE'
         WHERE member.supplier_id=NEW.id AND member.status='ACTIVE'
           AND role.key IN ('SUPPLIER_OWNER','SUPPLIER_ADMIN')
        ON CONFLICT (deduplication_key) DO NOTHING;
        INSERT INTO public.notification_deliveries (
          notification_id, recipient_user_id, recipient_email, template_key, deduplication_key
        )
        SELECT notification.id, notification.recipient_user_id, profile.email,
               CASE v_event
                 WHEN 'SUPPLIER_APPLICATION_APPROVED' THEN 'supplier-application-approved'
                 WHEN 'SUPPLIER_APPLICATION_REJECTED' THEN 'supplier-application-rejected'
                 ELSE 'supplier-application-requested'
               END,
               'notification:' || notification.id::text
          FROM public.notifications notification
          JOIN public.profiles profile ON profile.id=notification.recipient_user_id
         WHERE notification.supplier_id=NEW.id AND notification.event_type=v_event
           AND notification.deduplication_key LIKE 'supplier-state:' || NEW.id::text || ':' || v_event::text || '%'
        ON CONFLICT (deduplication_key) DO NOTHING;
      END IF;
    END IF;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status::text IN ('ACTIVE','SUSPENDED') THEN
    v_event := CASE NEW.status::text
      WHEN 'ACTIVE' THEN 'SUPPLIER_ACTIVATED'::public.notification_event_type
      ELSE 'SUPPLIER_SUSPENDED'::public.notification_event_type END;
    v_title := CASE NEW.status::text WHEN 'ACTIVE' THEN 'Supplier activated' ELSE 'Supplier suspended' END;
    v_message := CASE NEW.status::text
      WHEN 'ACTIVE' THEN 'Your supplier account is active.'
      ELSE 'Your supplier account status changed and requires attention.' END;
    INSERT INTO public.notifications (
      recipient_user_id, supplier_id, event_type, title, message,
      resource_type, resource_id, deduplication_key
    )
    SELECT DISTINCT member.user_id, NEW.id, v_event, v_title, v_message,
           'supplier', NEW.id::text, 'supplier-state:' || NEW.id::text || ':' || v_event::text || ':' || now()::text
      FROM public.supplier_members member
      JOIN public.supplier_member_roles member_role
        ON member_role.supplier_member_id=member.id AND member_role.supplier_id=member.supplier_id
      JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
     WHERE member.supplier_id=NEW.id AND member.status='ACTIVE' AND role.key IN ('SUPPLIER_OWNER','SUPPLIER_ADMIN');
    INSERT INTO public.notification_deliveries (
      notification_id, recipient_user_id, recipient_email, template_key, deduplication_key
    )
    SELECT notification.id, notification.recipient_user_id, profile.email,
           CASE v_event WHEN 'SUPPLIER_ACTIVATED' THEN 'supplier-application-approved' ELSE 'supplier-application-rejected' END,
           'notification:' || notification.id::text
      FROM public.notifications notification
      JOIN public.profiles profile ON profile.id=notification.recipient_user_id
     WHERE notification.supplier_id=NEW.id AND notification.event_type=v_event
       AND notification.created_at >= now() - interval '1 second'
    ON CONFLICT (deduplication_key) DO NOTHING;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_notify_compliance_document_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_event public.notification_event_type;
  v_title text;
  v_message text;
  v_template text;
BEGIN
  IF NEW.status::text IS NOT DISTINCT FROM OLD.status::text THEN RETURN NEW; END IF;
  v_event := CASE NEW.status::text
    WHEN 'VERIFIED' THEN 'COMPLIANCE_DOCUMENT_APPROVED'::public.notification_event_type
    WHEN 'REJECTED' THEN 'COMPLIANCE_DOCUMENT_REJECTED'::public.notification_event_type
    WHEN 'REVOKED' THEN 'COMPLIANCE_DOCUMENT_REVOKED'::public.notification_event_type
    ELSE NULL END;
  IF v_event IS NULL THEN RETURN NEW; END IF;
  v_title := CASE v_event
    WHEN 'COMPLIANCE_DOCUMENT_APPROVED' THEN 'Compliance document reviewed'
    WHEN 'COMPLIANCE_DOCUMENT_REVOKED' THEN 'Compliance document status changed'
    ELSE 'Compliance document needs attention' END;
  v_message := CASE v_event
    WHEN 'COMPLIANCE_DOCUMENT_APPROVED' THEN 'A supplier compliance document was reviewed.'
    WHEN 'COMPLIANCE_DOCUMENT_REVOKED' THEN 'A supplier compliance document status changed.'
    ELSE 'A supplier compliance document needs attention.' END;
  INSERT INTO public.notifications (
    recipient_user_id, supplier_id, event_type, title, message,
    resource_type, resource_id, deduplication_key
  )
  SELECT DISTINCT member.user_id, NEW.supplier_id, v_event, v_title, v_message,
         'compliance_record', NEW.compliance_record_id::text,
         'compliance-document:' || NEW.id::text || ':' || v_event::text || ':' || NEW.updated_at::text
    FROM public.supplier_members member
    JOIN public.supplier_member_roles member_role
      ON member_role.supplier_member_id=member.id AND member_role.supplier_id=member.supplier_id
    JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
   WHERE member.supplier_id=NEW.supplier_id AND member.status='ACTIVE'
     AND role.key IN ('SUPPLIER_OWNER','SUPPLIER_ADMIN')
  ON CONFLICT (deduplication_key) DO NOTHING;
  INSERT INTO public.notification_deliveries (
    notification_id, recipient_user_id, recipient_email, template_key, deduplication_key
  )
  SELECT notification.id, notification.recipient_user_id, profile.email,
         CASE v_event
           WHEN 'COMPLIANCE_DOCUMENT_APPROVED' THEN 'compliance-document-approved'
           WHEN 'COMPLIANCE_DOCUMENT_REVOKED' THEN 'compliance-document-revoked'
           ELSE 'compliance-document-rejected'
         END,
         'notification:' || notification.id::text
    FROM public.notifications notification
    JOIN public.profiles profile ON profile.id=notification.recipient_user_id
   WHERE notification.resource_id=NEW.compliance_record_id::text
     AND notification.supplier_id=NEW.supplier_id AND notification.event_type=v_event
     AND notification.created_at >= now() - interval '1 second'
  ON CONFLICT (deduplication_key) DO NOTHING;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_queue_notification_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_email text;
  v_template text;
BEGIN
  -- Invitation creation uses an encrypted, link-bearing outbox row inserted by its transaction.
  IF NEW.event_type='STAFF_INVITATION_CREATED' THEN RETURN NEW; END IF;
  SELECT profile.email INTO v_email FROM public.profiles profile
   WHERE profile.id=NEW.recipient_user_id AND profile.account_status='ACTIVE';
  IF v_email IS NULL THEN RETURN NEW; END IF;
  v_template := CASE NEW.event_type
    WHEN 'SUPPLIER_APPLICATION_SUBMITTED' THEN 'supplier-application-submitted'
    WHEN 'SUPPLIER_APPLICATION_UNDER_REVIEW' THEN 'supplier-application-submitted'
    WHEN 'SUPPLIER_INFORMATION_REQUESTED' THEN 'supplier-application-requested'
    WHEN 'SUPPLIER_APPLICATION_APPROVED' THEN 'supplier-application-approved'
    WHEN 'SUPPLIER_APPLICATION_REJECTED' THEN 'supplier-application-rejected'
    WHEN 'SUPPLIER_ACTIVATED' THEN 'supplier-application-approved'
    WHEN 'SUPPLIER_SUSPENDED' THEN 'supplier-application-rejected'
    WHEN 'COMPLIANCE_DOCUMENT_APPROVED' THEN 'compliance-document-approved'
    WHEN 'COMPLIANCE_DOCUMENT_REJECTED' THEN 'compliance-document-rejected'
    WHEN 'COMPLIANCE_DOCUMENT_EXPIRING' THEN 'compliance-document-expiring'
    WHEN 'COMPLIANCE_DOCUMENT_EXPIRED' THEN 'compliance-document-expired'
    WHEN 'COMPLIANCE_DOCUMENT_REVOKED' THEN 'compliance-document-revoked'
    WHEN 'STAFF_INVITATION_ACCEPTED' THEN 'staff-invitation-accepted'
    WHEN 'STAFF_INVITATION_DECLINED' THEN 'staff-invitation-declined'
    WHEN 'STAFF_INVITATION_REVOKED' THEN 'staff-invitation-revoked'
    WHEN 'STAFF_MEMBERSHIP_REVOKED' THEN 'staff-membership-revoked'
  END;
  INSERT INTO public.notification_deliveries (
    notification_id, recipient_user_id, recipient_email, template_key, deduplication_key
  ) VALUES (
    NEW.id, NEW.recipient_user_id, lower(btrim(v_email)), v_template,
    'notification:' || NEW.id::text
  ) ON CONFLICT (deduplication_key) DO NOTHING;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_notify_supplier_membership_revoked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF OLD.status='ACTIVE' AND NEW.status='REVOKED' THEN
    INSERT INTO public.notifications (
      recipient_user_id, supplier_id, event_type, title, message,
      resource_type, resource_id, deduplication_key
    ) VALUES (
      NEW.user_id, NEW.supplier_id, 'STAFF_MEMBERSHIP_REVOKED',
      'Supplier membership revoked', 'Your supplier staff access was revoked.',
      'supplier', NEW.supplier_id::text, 'staff-membership-revoked:supplier:' || NEW.id::text
    ) ON CONFLICT (deduplication_key) DO NOTHING;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_notify_branch_membership_revoked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF OLD.status='ACTIVE' AND NEW.status='REVOKED' AND EXISTS (
    SELECT 1 FROM public.supplier_members member
     WHERE member.supplier_id=NEW.supplier_id AND member.user_id=NEW.user_id AND member.status='ACTIVE'
  ) THEN
    INSERT INTO public.notifications (
      recipient_user_id, supplier_id, branch_id, event_type, title, message,
      resource_type, resource_id, deduplication_key
    ) VALUES (
      NEW.user_id, NEW.supplier_id, NEW.branch_id, 'STAFF_MEMBERSHIP_REVOKED',
      'Branch membership revoked', 'Your staff access to a supplier branch was revoked.',
      'supplier', NEW.supplier_id::text, 'staff-membership-revoked:branch:' || NEW.id::text
    ) ON CONFLICT (deduplication_key) DO NOTHING;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER suppliers_notification_state_change
  AFTER UPDATE OF application_status, status ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.aelpg_notify_supplier_state_change();
CREATE TRIGGER compliance_documents_notification_state_change
  AFTER UPDATE OF status ON public.compliance_documents
  FOR EACH ROW EXECUTE FUNCTION public.aelpg_notify_compliance_document_change();
CREATE TRIGGER notifications_queue_email
  AFTER INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.aelpg_queue_notification_email();
CREATE TRIGGER supplier_memberships_notification_revoked
  AFTER UPDATE OF status ON public.supplier_members
  FOR EACH ROW EXECUTE FUNCTION public.aelpg_notify_supplier_membership_revoked();
CREATE TRIGGER branch_memberships_notification_revoked
  AFTER UPDATE OF status ON public.branch_members
  FOR EACH ROW EXECUTE FUNCTION public.aelpg_notify_branch_membership_revoked();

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
  SELECT record.status INTO v_record_status FROM public.compliance_records record
   WHERE record.id=p_record_id AND record.supplier_id=p_supplier_id FOR UPDATE;
  IF NOT FOUND OR v_record_status NOT IN ('PENDING','NEEDS_CHANGES') THEN
    RAISE EXCEPTION 'Compliance record is not accepting document review' USING ERRCODE = '55000';
  END IF;
  UPDATE public.compliance_documents document
     SET status=v_decision, review_note=btrim(p_note), reviewed_at=now(),
         reviewed_by_id=v_actor_id, updated_at=now()
   WHERE document.id=p_document_id AND document.supplier_id=p_supplier_id
     AND document.compliance_record_id=p_record_id
     AND document.status IN ('PENDING','NEEDS_CHANGES')
     AND document.scan_status='CLEAN';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A clean, pending compliance document is required for review' USING ERRCODE = '55000';
  END IF;
  UPDATE public.compliance_records SET status=v_decision, review_note=btrim(p_note),
    reviewed_at=now(), reviewed_by_id=v_actor_id, updated_at=now()
   WHERE id=p_record_id AND supplier_id=p_supplier_id AND status IN ('PENDING','NEEDS_CHANGES');
  IF NOT FOUND THEN RAISE EXCEPTION 'Compliance record state changed during document review' USING ERRCODE = '55000'; END IF;
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_reviewed', 'compliance_document',
    p_document_id::text, p_request_id, 'success', jsonb_build_object('decision', p_decision, 'scan_status', 'CLEAN')
  );
  RETURN true;
END
$$;

CREATE OR REPLACE FUNCTION public.aelpg_revoke_compliance_document(
  p_supplier_id uuid,
  p_record_id uuid,
  p_document_id uuid,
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
BEGIN
  IF NOT public.aelpg_has_global_permission('supplier.verify') THEN
    RAISE EXCEPTION 'Platform supplier verification permission is required' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'A document revocation reason is required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.compliance_documents SET status='REVOKED', review_note=btrim(p_reason),
    reviewed_at=now(), reviewed_by_id=v_actor_id, updated_at=now()
   WHERE id=p_document_id AND supplier_id=p_supplier_id AND compliance_record_id=p_record_id
     AND status='VERIFIED';
  IF NOT FOUND THEN RAISE EXCEPTION 'Verified compliance document not found' USING ERRCODE = 'P0002'; END IF;
  UPDATE public.compliance_records SET status='REVOKED', review_note=btrim(p_reason),
    reviewed_at=now(), reviewed_by_id=v_actor_id, updated_at=now()
   WHERE id=p_record_id AND supplier_id=p_supplier_id AND status='VERIFIED';
  INSERT INTO public.audit_logs (
    actor_user_id, supplier_id, action, resource_type, resource_id, request_id, outcome, metadata
  ) VALUES (
    v_actor_id, p_supplier_id, 'supplier.compliance_document_revoked', 'compliance_document',
    p_document_id::text, p_request_id, 'success', jsonb_build_object('reason', btrim(p_reason))
  );
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.aelpg_add_invitation_event(uuid, uuid, uuid, text, public.supplier_invitation_status, public.supplier_invitation_status, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_create_supplier_invitation(uuid, uuid, text, text, text, timestamptz, bytea, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_resolve_supplier_invitation(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_resend_supplier_invitation(uuid, uuid, text, timestamptz, bytea, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_end_supplier_invitation(uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_accept_supplier_invitation(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_decline_supplier_invitation(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_claim_notification_deliveries(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_complete_notification_delivery(uuid, uuid, boolean, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_mark_notification_read(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_mark_all_notifications_read() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_set_supplier_member_role(uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_emit_compliance_expiry_notifications() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_notify_supplier_state_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_notify_compliance_document_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_queue_notification_email() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_notify_supplier_membership_revoked() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_notify_branch_membership_revoked() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aelpg_revoke_compliance_document(uuid, uuid, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_create_supplier_invitation(uuid, uuid, text, text, text, timestamptz, bytea, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_resolve_supplier_invitation(text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_resend_supplier_invitation(uuid, uuid, text, timestamptz, bytea, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_end_supplier_invitation(uuid, uuid, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_accept_supplier_invitation(text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_decline_supplier_invitation(text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_claim_notification_deliveries(uuid, integer) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_complete_notification_delivery(uuid, uuid, boolean, boolean, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_mark_notification_read(uuid) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_mark_all_notifications_read() TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_set_supplier_member_role(uuid, uuid, text, text) TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_emit_compliance_expiry_notifications() TO aelpg_app;
GRANT EXECUTE ON FUNCTION public.aelpg_revoke_compliance_document(uuid, uuid, uuid, text, text) TO aelpg_app;
REVOKE ALL ON FUNCTION public.aelpg_review_compliance_document(uuid, uuid, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_review_compliance_document(uuid, uuid, uuid, text, text, text) TO aelpg_app;
