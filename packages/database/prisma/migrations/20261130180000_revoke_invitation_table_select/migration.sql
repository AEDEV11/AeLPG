REVOKE SELECT ON public.supplier_invitations FROM aelpg_app;
GRANT SELECT (
  id, supplier_id, branch_id, invited_email, invited_role_id, invited_role_scope,
  invited_by_user_id, status, expires_at, accepted_by_user_id, accepted_at,
  declined_by_user_id, declined_at, revoked_by_user_id, revoked_at, last_sent_at,
  created_at, updated_at
) ON public.supplier_invitations TO aelpg_app;
