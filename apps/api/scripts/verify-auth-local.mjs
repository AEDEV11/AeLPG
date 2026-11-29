import dotenv from "dotenv";
import { createHmac, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { AelpgDatabase } from "@aelpg/database";
import { environmentSchema } from "@aelpg/validation";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });
const environment = environmentSchema.parse(process.env);
const supabaseUrl = environment.SUPABASE_URL;
const publishableKey = environment.SUPABASE_PUBLISHABLE_KEY;
const secretKey = environment.SUPABASE_SECRET_KEY;
const apiUrl = process.env.API_TEST_URL ?? "http://127.0.0.1:4101";
if (!publishableKey || !secretKey) throw new Error("Local Supabase keys are not configured.");

const password = "AeLpgLocalTest2026!";
const newPassword = "AeLpgRecoveryTest2026!";
const email = `aelpg.integration.${randomUUID()}@example.test`;
const testName = `Integration${randomUUID().slice(0, 8)}`;
const admin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const signupClient = createClient(supabaseUrl, publishableKey, {
  auth: {
    flowType: "pkce",
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
const directDatabase = environment.DIRECT_DATABASE_URL
  ? new AelpgDatabase(environment.DIRECT_DATABASE_URL)
  : undefined;
let userId;
let targetUserId;
let tenantFixtureSupplierId;
let currentSession;
let stage = "API readiness";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function api(path, token, init = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body) headers.set("Content-Type", "application/json");
  return fetch(new URL(`/api/v1${path}`, apiUrl), {
    ...init,
    headers,
    cache: "no-store",
  });
}

function base32Decode(value) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of value.toUpperCase().replace(/=+$/, "")) {
    const index = alphabet.indexOf(character);
    if (index < 0) throw new Error("Local TOTP secret could not be decoded.");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
}

function totp(secret, time = Date.now()) {
  const counter = BigInt(Math.floor(time / 30_000));
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", base32Decode(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

async function localSignupConfirmationLink(emailAddress) {
  const inbucketUrl = new URL(environment.SUPABASE_URL);
  inbucketUrl.port = "54424";
  const inboxResponse = await fetch(new URL("/api/v1/messages", inbucketUrl));
  if (!inboxResponse.ok) throw new Error("Local email catcher is unavailable.");
  const inbox = await inboxResponse.json();
  const message = inbox.messages?.find((candidate) =>
    candidate.To?.some(
      (recipient) => recipient.Address?.toLowerCase() === emailAddress.toLowerCase(),
    ),
  );
  if (!message) throw new Error("The local verification message was not received.");

  const detailResponse = await fetch(
    new URL(`/api/v1/message/${encodeURIComponent(message.ID)}`, inbucketUrl),
  );
  if (!detailResponse.ok) throw new Error("The local verification message could not be read.");
  const detail = await detailResponse.json();
  const content = `${detail.Text ?? ""}\n${detail.HTML ?? ""}`.replaceAll("&amp;", "&");
  for (const match of content.matchAll(/https?:\/\/[^\s"<>]+/g)) {
    try {
      const link = new URL(match[0]);
      if (link.origin === environment.SUPABASE_URL && link.pathname === "/auth/v1/verify") {
        return link;
      }
    } catch {
      // Ignore non-URL text adjacent to links in the email body.
    }
  }
  throw new Error("The local verification message did not contain an Auth verification link.");
}

try {
  const health = await fetch(`${apiUrl}/health/ready`, { cache: "no-store" });
  assert(health.ok, "The test API must report ready before auth integration checks start.");

  const missingAuth = await api("/auth/me");
  assert(missingAuth.status === 401, "Missing access tokens must be rejected.");
  const invalidAuth = await api("/auth/me", "not-a-valid-access-token");
  assert(invalidAuth.status === 401, "Invalid access tokens must be rejected.");

  stage = "email signup and confirmation";
  const { data: signupData, error: signupError } = await signupClient.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: "http://localhost:3000/auth/callback?next=/account",
      data: { first_name: testName, last_name: "Customer" },
    },
  });
  assert(!signupError && signupData.user, "Provider email signup must create an identity.");
  assert(
    !signupData.session,
    "Email confirmation must be required before a provider session is issued.",
  );
  userId = signupData.user.id;
  const confirmationLink = await localSignupConfirmationLink(email);
  const confirmationResponse = await fetch(confirmationLink, { redirect: "manual" });
  const callbackLocation = confirmationResponse.headers.get("location");
  assert(
    confirmationResponse.status >= 300 && confirmationResponse.status < 400 && callbackLocation,
    "The provider verification link must redirect to the configured callback.",
  );
  const callbackUrl = new URL(callbackLocation);
  const authorizationCode = callbackUrl.searchParams.get("code");
  assert(
    authorizationCode,
    "The verification callback must contain a one-time authorization code.",
  );
  const confirmation = await signupClient.auth.exchangeCodeForSession(authorizationCode);
  assert(
    !confirmation.error && confirmation.data.session && confirmation.data.user.email_confirmed_at,
    "The email verification code must establish a confirmed provider session.",
  );

  const userClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  stage = "password login and JWT validation";
  const { data: loginData, error: loginError } = await userClient.auth.signInWithPassword({
    email,
    password,
  });
  assert(
    !loginError && loginData.session,
    "Provider password login must succeed after email confirmation.",
  );
  currentSession = loginData.session;

  const tokenParts = currentSession.access_token.split(".");
  assert(tokenParts.length === 3, "Provider access token must be a JWT.");
  const tamperedToken = `${tokenParts[0]}.${tokenParts[1]}.${tokenParts[2][0] === "A" ? "B" : "A"}${tokenParts[2].slice(1)}`;
  const tamperedAuth = await api("/auth/me", tamperedToken);
  assert(tamperedAuth.status === 401, "Tampered access token signatures must be rejected.");

  stage = "authenticated account API";
  const meResponse = await api("/auth/me", currentSession.access_token);
  assert(meResponse.ok, "A provider-verified access token must authenticate the API.");
  const me = await meResponse.json();
  assert(
    me.user.id === userId && me.profile.accountStatus === "ACTIVE",
    "The verified identity must map to an active application profile.",
  );

  const profileResponse = await api("/profile", currentSession.access_token);
  assert(profileResponse.ok, "The user must be able to read their own profile.");
  const updateResponse = await api("/profile", currentSession.access_token, {
    method: "PATCH",
    body: JSON.stringify({ firstName: testName, lastName: "Updated", preferredLanguage: "fil" }),
  });
  assert(updateResponse.ok, "The user must be able to update permitted profile fields.");
  const membershipsResponse = await api("/memberships", currentSession.access_token);
  const memberships = await membershipsResponse.json();
  assert(
    membershipsResponse.ok &&
      memberships.suppliers.length === 0 &&
      memberships.branches.length === 0,
    "A customer must see only their own memberships.",
  );

  const aal1AdminAttempt = await api("/admin/users", currentSession.access_token);
  assert(aal1AdminAttempt.status === 403, "Sensitive operations must reject an AAL1 session.");

  stage = "password recovery";
  const recovery = await admin.auth.admin.generateLink({ type: "recovery", email });
  const recoveryHash = recovery.data.properties?.hashed_token;
  assert(!recovery.error && recoveryHash, "Local password recovery link generation must succeed.");
  const recoveryClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const recovered = await recoveryClient.auth.verifyOtp({
    token_hash: recoveryHash,
    type: "recovery",
  });
  assert(!recovered.error, "Password recovery verification must establish a provider session.");
  const passwordUpdate = await recoveryClient.auth.updateUser({ password: newPassword });
  assert(!passwordUpdate.error, "Password recovery must allow the user to set a new password.");

  stage = "session refresh";
  const refreshed = await userClient.auth.signInWithPassword({ email, password: newPassword });
  assert(
    !refreshed.error && refreshed.data.session,
    "The recovered password must work for sign in.",
  );
  currentSession = refreshed.data.session;
  const refreshedSession = await userClient.auth.refreshSession(currentSession);
  assert(
    !refreshedSession.error && refreshedSession.data.session,
    "Provider refresh-token rotation must succeed.",
  );
  currentSession = refreshedSession.data.session;

  stage = "TOTP enrollment and verification";
  const enrolled = await userClient.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Local verification",
  });
  assert(!enrolled.error, "A user must be able to enroll a TOTP factor.");
  const challenge = await userClient.auth.mfa.challenge({ factorId: enrolled.data.id });
  assert(!challenge.error, "A TOTP factor must accept a challenge.");
  const verified = await userClient.auth.mfa.verify({
    factorId: enrolled.data.id,
    challengeId: challenge.data.id,
    code: totp(enrolled.data.totp.secret),
  });
  assert(!verified.error, "A current TOTP code must verify successfully.");
  const assurance = await userClient.auth.mfa.getAuthenticatorAssuranceLevel();
  assert(
    assurance.data?.currentLevel === "aal2",
    "Verified TOTP must upgrade the session to AAL2.",
  );
  currentSession = (await userClient.auth.getSession()).data.session;
  assert(currentSession, "The verified MFA session must remain available.");

  stage = "permission denial and audit";
  const noPermission = await api("/admin/users", currentSession.access_token);
  assert(
    noPermission.status === 403,
    "A customer with AAL2 must still be denied administrative permissions.",
  );

  stage = "super administrator bootstrap";
  const bootstrapScript = resolve(process.cwd(), "scripts/bootstrap-super-admin.mjs");
  const bootstrap = spawnSync(
    process.execPath,
    [bootstrapScript, "--user-id", userId, "--confirm"],
    {
      cwd: process.cwd(),
      env: process.env,
      encoding: "utf8",
      timeout: 30_000,
    },
  );
  if (bootstrap.status !== 0) {
    process.stderr.write(
      `Local bootstrap diagnostic: status=${String(bootstrap.status)}, signal=${String(bootstrap.signal)}, error=${bootstrap.error?.message ?? "none"}\n${String(bootstrap.stderr ?? "").slice(-1600)}\n`,
    );
  }
  assert(
    bootstrap.status === 0 && bootstrap.stdout.includes("Super administrator provisioned"),
    "The restricted CLI must provision only a provider-confirmed TOTP account.",
  );
  const bootstrapAgain = spawnSync(
    process.execPath,
    [bootstrapScript, "--user-id", userId, "--confirm"],
    {
      cwd: process.cwd(),
      env: process.env,
      encoding: "utf8",
      timeout: 30_000,
    },
  );
  assert(
    bootstrapAgain.status === 0 && bootstrapAgain.stdout.includes("already assigned"),
    "Super administrator provisioning must be idempotent.",
  );

  const permissions = await api("/auth/permissions", currentSession.access_token);
  const permissionData = await permissions.json();
  assert(
    permissions.ok && permissionData.roles.some((role) => role.key === "SUPER_ADMIN"),
    "Bootstrap must persist the platform role.",
  );
  assert(
    permissionData.permissions.includes("role.assign.platform"),
    "SUPER_ADMIN must receive the platform assignment permission.",
  );

  stage = "tenant-scoped permission contract";
  tenantFixtureSupplierId = randomUUID();
  const branchId = randomUUID();
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.suppliers (id,name,status,created_at,updated_at)
     VALUES ($1::uuid,'Local integration supplier','ACTIVE',now(),now())`,
    tenantFixtureSupplierId,
  );
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.supplier_members (id,supplier_id,user_id,status,invited_by_id,created_at,updated_at)
     VALUES (gen_random_uuid(),$1::uuid,$2::uuid,'ACTIVE',$2::uuid,now(),now())`,
    tenantFixtureSupplierId,
    userId,
  );
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.supplier_member_roles (supplier_member_id,supplier_id,role_id,role_scope,assigned_by_id,assigned_at)
     SELECT sm.id,$1::uuid,r.id,'SUPPLIER',$2::uuid,now()
     FROM public.supplier_members sm CROSS JOIN public.roles r
     WHERE sm.supplier_id=$1::uuid AND sm.user_id=$2::uuid AND r.key='SUPPLIER_OWNER'`,
    tenantFixtureSupplierId,
    userId,
  );
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.branches (id,supplier_id,name,status,created_at,updated_at)
     VALUES ($1::uuid,$2::uuid,'Local integration branch','ACTIVE',now(),now())`,
    branchId,
    tenantFixtureSupplierId,
  );
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.branch_members
       (id,supplier_id,branch_id,user_id,role_id,role_scope,status,assigned_by_id,created_at)
     SELECT gen_random_uuid(),$1::uuid,$2::uuid,$3::uuid,r.id,'BRANCH','ACTIVE',$3::uuid,now()
     FROM public.roles r WHERE r.key='BRANCH_MANAGER'`,
    tenantFixtureSupplierId,
    branchId,
    userId,
  );
  const scopedPermissionsResponse = await api("/auth/permissions", currentSession.access_token);
  const scopedPermissionData = await scopedPermissionsResponse.json();
  assert(
    scopedPermissionsResponse.ok &&
      scopedPermissionData.roles.some(
        (role) => role.scope === "SUPPLIER" && role.supplierId === tenantFixtureSupplierId,
      ) &&
      scopedPermissionData.roles.some(
        (role) => role.scope === "BRANCH" && role.branchId === branchId,
      ) &&
      scopedPermissionData.scopedPermissions.some(
        (entry) => entry.supplierId === tenantFixtureSupplierId,
      ),
    "The permission response must preserve supplier and branch scopes.",
  );
  const ownMembershipsResponse = await api("/memberships", currentSession.access_token);
  const ownMemberships = await ownMembershipsResponse.json();
  assert(
    ownMembershipsResponse.ok &&
      ownMemberships.suppliers.length === 1 &&
      ownMemberships.branches.length === 1,
    "The user must read only their own scoped memberships.",
  );

  stage = "administrator access and listing";
  const adminUsers = await api("/admin/users?limit=10", currentSession.access_token);
  assert(
    adminUsers.ok && Array.isArray(await adminUsers.json()),
    "AAL2 SUPER_ADMIN must access authorized user records.",
  );

  stage = "self-assignment protection";
  const selfAssignment = await api(`/admin/users/${userId}/roles`, currentSession.access_token, {
    method: "POST",
    body: JSON.stringify({ roleKey: "PLATFORM_ADMIN" }),
  });
  if (selfAssignment.status !== 403) {
    const body = await selfAssignment.json().catch(() => null);
    const requestId = selfAssignment.headers.get("x-request-id");
    const auditRows = requestId
      ? await directDatabase.client.$queryRawUnsafe(
          "SELECT id FROM public.audit_logs WHERE request_id=$1 AND action='authorization.operation_denied'",
          requestId,
        )
      : [];
    process.stderr.write(
      `Self-assignment API diagnostic: HTTP ${selfAssignment.status}; request=${Boolean(requestId)}; audit=${auditRows.length}; ${String(body?.message ?? "no response detail").slice(0, 240)}\n`,
    );
  }
  assert(
    selfAssignment.status === 403,
    "The administrator role endpoint must reject self-assignment.",
  );

  stage = "administrator account suspension";
  const targetEmail = `aelpg.suspension.${randomUUID()}@example.test`;
  const target = await admin.auth.admin.createUser({
    email: targetEmail,
    password: "AeLpgTargetTest2026!",
    email_confirm: true,
    user_metadata: { first_name: "Suspension", last_name: "Target" },
  });
  assert(!target.error && target.data.user, "A local suspension test account must be created.");
  targetUserId = target.data.user.id;
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.profiles (id,email,first_name,last_name,account_status,preferred_language,created_at,updated_at)
     VALUES ($1::uuid,$2,'Suspension','Target','ACTIVE','en',now(),now())`,
    targetUserId,
    targetEmail,
  );
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.user_roles (user_id,role_id,role_scope,assigned_by_id)
     SELECT $1::uuid,id,'CUSTOMER',$1::uuid FROM public.roles WHERE key='CUSTOMER'`,
    targetUserId,
  );
  await directDatabase.client.$executeRawUnsafe(
    "INSERT INTO public.user_preferences (user_id,updated_at) VALUES ($1::uuid,now())",
    targetUserId,
  );
  const targetClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const targetLogin = await targetClient.auth.signInWithPassword({
    email: targetEmail,
    password: "AeLpgTargetTest2026!",
  });
  assert(
    !targetLogin.error && targetLogin.data.session,
    "The suspension target must be able to sign in before suspension.",
  );

  const supplierAssignment = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/members/${targetUserId}`,
    currentSession.access_token,
    { method: "POST", body: JSON.stringify({ roleKey: "SUPPLIER_ADMIN" }) },
  );
  assert(
    supplierAssignment.status === 201,
    "AAL2 supplier management must assign a supplier-scoped role.",
  );
  const branchAssignment = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/members/${targetUserId}`,
    currentSession.access_token,
    { method: "POST", body: JSON.stringify({ roleKey: "BRANCH_MANAGER" }) },
  );
  assert(
    branchAssignment.status === 201,
    "AAL2 branch management must assign a branch-scoped role.",
  );
  const targetPermissionsResponse = await api(
    "/auth/permissions",
    targetLogin.data.session.access_token,
  );
  const targetPermissions = await targetPermissionsResponse.json();
  assert(
    targetPermissionsResponse.ok &&
      targetPermissions.roles.some(
        (role) => role.scope === "SUPPLIER" && role.supplierId === tenantFixtureSupplierId,
      ) &&
      targetPermissions.roles.some((role) => role.scope === "BRANCH" && role.branchId === branchId),
    "The member permission response must expose only the assigned tenant scopes.",
  );
  const targetMembershipsResponse = await api(
    "/memberships",
    targetLogin.data.session.access_token,
  );
  const targetMemberships = await targetMembershipsResponse.json();
  assert(
    targetMembershipsResponse.ok &&
      targetMemberships.suppliers.some((membership) => membership.status === "ACTIVE") &&
      targetMemberships.branches.some((membership) => membership.effectiveStatus === "ACTIVE"),
    "Members must see their current supplier and branch memberships.",
  );

  const platformRoleAssignment = await api(
    `/admin/users/${targetUserId}/roles`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({ roleKey: "PLATFORM_ADMIN" }),
    },
  );
  assert(
    platformRoleAssignment.status === 201,
    "SUPER_ADMIN must be able to assign an authorized platform role to another user.",
  );
  const targetAdminAttempt = await api("/admin/users", targetLogin.data.session.access_token);
  assert(
    targetAdminAttempt.status === 403,
    "A platform role without AAL2 must still be denied sensitive operations.",
  );
  const platformRoleRemoval = await api(
    `/admin/users/${targetUserId}/roles/PLATFORM_ADMIN`,
    currentSession.access_token,
    { method: "DELETE" },
  );
  assert(platformRoleRemoval.ok, "SUPER_ADMIN must be able to remove an authorized platform role.");

  const revokeSupplier = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/members/${targetUserId}`,
    currentSession.access_token,
    { method: "DELETE" },
  );
  assert(revokeSupplier.ok, "Supplier membership revocation must succeed.");
  const revokedPermissionsResponse = await api(
    "/auth/permissions",
    targetLogin.data.session.access_token,
  );
  const revokedPermissions = await revokedPermissionsResponse.json();
  assert(
    revokedPermissionsResponse.ok &&
      !revokedPermissions.roles.some(
        (role) => role.scope === "SUPPLIER" || role.scope === "BRANCH",
      ),
    "Supplier membership revocation must remove effective supplier and branch permissions.",
  );
  const revokedMembershipsResponse = await api(
    "/memberships",
    targetLogin.data.session.access_token,
  );
  const revokedMemberships = await revokedMembershipsResponse.json();
  assert(
    revokedMembershipsResponse.ok &&
      revokedMemberships.suppliers.some((membership) => membership.status === "REVOKED") &&
      revokedMemberships.branches.some((membership) => membership.status === "REVOKED"),
    "Supplier revocation must revoke dependent branch memberships.",
  );

  const suspend = await api(`/admin/users/${targetUserId}/suspend`, currentSession.access_token, {
    method: "POST",
  });
  assert(suspend.ok, "An authorized AAL2 administrator must suspend another account.");
  const suspendedTarget = await api("/profile", targetLogin.data.session.access_token);
  assert(
    suspendedTarget.status === 401 || suspendedTarget.status === 403,
    "Suspended users must lose protected API access.",
  );

  const denialAudit = await directDatabase.client.$queryRawUnsafe(
    `SELECT action FROM public.audit_logs
     WHERE actor_user_id=$1::uuid AND action IN ('authorization.mfa_denied','authorization.permission_denied','authorization.operation_denied')`,
    userId,
  );
  assert(
    denialAudit.length >= 3,
    "MFA, permission, and self-assignment denials must be auditable.",
  );

  stage = "account suspension";
  if (directDatabase) {
    await directDatabase.client.$executeRawUnsafe(
      "UPDATE public.profiles SET account_status='SUSPENDED', updated_at=now() WHERE id=$1::uuid",
      userId,
    );
    const suspended = await api("/profile", currentSession.access_token);
    assert(suspended.status === 403, "Suspended users must be denied protected operations.");
  } else {
    throw new Error("The direct development database URL is required for suspension verification.");
  }

  stage = "logout and refresh-token revocation";
  const refreshToken = currentSession.refresh_token;
  const logout = await api("/auth/logout", currentSession.access_token, { method: "POST" });
  assert(logout.status === 204, "Logout must revoke the provider refresh session.");
  const refreshAfterLogout = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  assert(!refreshAfterLogout.ok, "The revoked refresh token must no longer renew a session.");

  const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId });
  assert(
    factors.factors.some((factor) => factor.factor_type === "totp" && factor.status === "verified"),
    "Verified TOTP factor must persist at the provider.",
  );
  process.stdout.write(
    "PASS: local signup, verified login, JWT rejection, profile sync/update, recovery, refresh, TOTP AAL2, scoped permissions, privileged bootstrap, self-assignment denial, admin suspension, audit, and logout revocation.\n",
  );
} catch {
  process.stderr.write(`FAIL: local authentication integration checks stopped during ${stage}.\n`);
  process.exitCode = 1;
} finally {
  let cleanupFailed = false;
  for (const cleanupUserId of [userId, targetUserId].filter(Boolean)) {
    const deletedProviderUser = await admin.auth.admin.deleteUser(cleanupUserId);
    if (deletedProviderUser.error) cleanupFailed = true;
  }
  if ((userId || targetUserId) && directDatabase) {
    try {
      await directDatabase.client.$executeRawUnsafe(
        "DELETE FROM public.audit_logs WHERE actor_user_id=ANY($1::uuid[]) OR resource_id=ANY($2::text[])",
        [[userId, targetUserId].filter(Boolean)],
        [userId, targetUserId].filter(Boolean),
      );
      await directDatabase.client.$executeRawUnsafe(
        "DELETE FROM public.profiles WHERE id=ANY($1::uuid[])",
        [[userId, targetUserId].filter(Boolean)],
      );
      if (tenantFixtureSupplierId) {
        await directDatabase.client.$executeRawUnsafe(
          "DELETE FROM public.suppliers WHERE id=$1::uuid",
          tenantFixtureSupplierId,
        );
      }
    } catch {
      cleanupFailed = true;
    }
  }
  if (directDatabase) await directDatabase.disconnect();
  if (cleanupFailed) {
    process.stderr.write(
      "FAIL: test account cleanup did not complete; inspect local provider and app database fixtures.\n",
    );
    process.exitCode = 1;
  }
}
