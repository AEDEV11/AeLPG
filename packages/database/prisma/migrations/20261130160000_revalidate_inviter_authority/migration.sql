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

  SELECT role.key INTO v_role_key FROM public.roles role
   WHERE role.id=v_invitation.invited_role_id AND role.scope=v_invitation.invited_role_scope;
  IF v_role_key IS NULL OR v_role_key='SUPPLIER_OWNER' THEN
    RETURN jsonb_build_object('result', 'ROLE_INELIGIBLE');
  END IF;

  SELECT supplier.name INTO v_supplier_name FROM public.suppliers supplier
   WHERE supplier.id=v_invitation.supplier_id AND supplier.status='ACTIVE'
     AND supplier.application_status='APPROVED';
  IF v_supplier_name IS NULL THEN RETURN jsonb_build_object('result', 'SUPPLIER_INELIGIBLE'); END IF;

  -- Recheck the inviter, not the recipient, inside the acceptance transaction.
  IF NOT (
    (v_invitation.branch_id IS NULL AND EXISTS (
      SELECT 1
        FROM public.supplier_members member
        JOIN public.supplier_member_roles member_role
          ON member_role.supplier_member_id=member.id AND member_role.supplier_id=member.supplier_id
        JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
       WHERE member.supplier_id=v_invitation.supplier_id
         AND member.user_id=v_invitation.invited_by_user_id
         AND member.status='ACTIVE'
         AND role.key IN ('SUPPLIER_OWNER','SUPPLIER_ADMIN')
         AND (v_role_key <> 'SUPPLIER_ADMIN' OR role.key='SUPPLIER_OWNER')
    ))
    OR (v_invitation.branch_id IS NOT NULL AND EXISTS (
      SELECT 1
        FROM public.branch_members member
        JOIN public.roles role ON role.id=member.role_id AND role.scope=member.role_scope
        JOIN public.branches branch ON branch.id=member.branch_id AND branch.supplier_id=member.supplier_id
       WHERE member.supplier_id=v_invitation.supplier_id
         AND member.branch_id=v_invitation.branch_id
         AND member.user_id=v_invitation.invited_by_user_id
         AND member.status='ACTIVE' AND role.key='BRANCH_MANAGER'
         AND branch.status='ACTIVE'
    ))
  ) THEN
    UPDATE public.supplier_invitations SET status='REVOKED', token_hash=NULL,
      revoked_at=now(), updated_at=now() WHERE id=v_invitation.id;
    PERFORM public.aelpg_add_invitation_event(
      v_invitation.id, v_invitation.supplier_id, NULL, 'REVOKED', 'PENDING', 'REVOKED', p_request_id,
      jsonb_build_object('reason', 'inviter_authority_revoked')
    );
    RETURN jsonb_build_object('result', 'INVITER_AUTHORITY_REVOKED');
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
    v_invitation.id, v_invitation.supplier_id, v_actor_id, 'ACCEPTED', 'PENDING', 'ACCEPTED', p_request_id,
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

REVOKE ALL ON FUNCTION public.aelpg_accept_supplier_invitation(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aelpg_accept_supplier_invitation(text, text) TO aelpg_app;
