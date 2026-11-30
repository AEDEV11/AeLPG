import dotenv from "dotenv";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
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
let invitedUserId;
let tenantFixtureSupplierId;
let reviewFixtureSupplierId;
let complianceRecordId;
let complianceDocumentId;
let complianceDocumentStorageKey;
let eligibilityDocumentStorageKey;
let complianceRequirementId;
let expiryFixtureRecordId;
let currentFixtureRecordId;
let branchProductId;
let currentSession;
let stage = "API readiness";

class IntegrationAssertionError extends Error {}

function assert(condition, message) {
  if (!condition) throw new IntegrationAssertionError(message);
}

async function api(path, token, init = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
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

async function waitForInvitationToken(emailAddress, excludedToken) {
  const inbucketUrl = new URL(environment.SUPABASE_URL);
  inbucketUrl.port = "54424";
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const inboxResponse = await fetch(new URL("/api/v1/messages", inbucketUrl));
    if (inboxResponse.ok) {
      const inbox = await inboxResponse.json();
      for (const message of inbox.messages ?? []) {
        if (
          !message.To?.some(
            (recipient) => recipient.Address?.toLowerCase() === emailAddress.toLowerCase(),
          )
        )
          continue;
        const detailResponse = await fetch(
          new URL(`/api/v1/message/${encodeURIComponent(message.ID)}`, inbucketUrl),
        );
        if (!detailResponse.ok) continue;
        const detail = await detailResponse.json();
        const content = `${detail.Text ?? ""}\n${detail.HTML ?? ""}`.replaceAll("&amp;", "&");
        for (const match of content.matchAll(/https?:\/\/[^\s"<>]+/g)) {
          try {
            const link = new URL(match[0]);
            if (link.pathname === "/invitation" && link.hash.length === 44) {
              const token = link.hash.slice(1);
              if (token !== excludedToken) return token;
            }
          } catch {
            // Ignore text surrounding links in the local email preview.
          }
        }
      }
    }
    await delay(500);
  }
  throw new Error("The local invitation email was not delivered to the mail catcher.");
}

async function waitForLocalEmailSubject(emailAddress, subjectPart) {
  const inbucketUrl = new URL(environment.SUPABASE_URL);
  inbucketUrl.port = "54424";
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const inboxResponse = await fetch(new URL("/api/v1/messages", inbucketUrl));
    if (inboxResponse.ok) {
      const inbox = await inboxResponse.json();
      const found = (inbox.messages ?? []).some(
        (message) =>
          message.Subject?.toLowerCase().includes(subjectPart.toLowerCase()) &&
          message.To?.some(
            (recipient) => recipient.Address?.toLowerCase() === emailAddress.toLowerCase(),
          ),
      );
      if (found) return true;
    }
    await delay(500);
  }
  return false;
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
  const otherBranchId = randomUUID();
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.suppliers (id,name,status,application_status,created_at,updated_at)
     VALUES ($1::uuid,'Local integration supplier','ACTIVE','APPROVED',now(),now())`,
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
     VALUES ($1::uuid,$2::uuid,'Local integration branch','ACTIVE',now(),now()),
            ($3::uuid,$2::uuid,'Unauthorized local branch','ACTIVE',now(),now())`,
    branchId,
    tenantFixtureSupplierId,
    otherBranchId,
  );
  reviewFixtureSupplierId = randomUUID();
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.suppliers
       (id,name,legal_name,contact_email,registered_address,status,application_status,submitted_at,created_at,updated_at)
     VALUES ($1::uuid,'AAL2 review integration supplier','AAL2 review integration supplier LLC',
       'review@example.test','Local integration address, Philippines','PENDING_VERIFICATION','SUBMITTED',now(),now(),now())`,
    reviewFixtureSupplierId,
  );
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.supplier_members (id,supplier_id,user_id,status,invited_by_id,created_at,updated_at)
     VALUES (gen_random_uuid(),$1::uuid,$2::uuid,'ACTIVE',$2::uuid,now(),now())`,
    reviewFixtureSupplierId,
    userId,
  );
  await directDatabase.client.$executeRawUnsafe(
    `INSERT INTO public.supplier_member_roles (supplier_member_id,supplier_id,role_id,role_scope,assigned_by_id,assigned_at)
     SELECT sm.id,$1::uuid,r.id,'SUPPLIER',$2::uuid,now()
       FROM public.supplier_members sm CROSS JOIN public.roles r
      WHERE sm.supplier_id=$1::uuid AND sm.user_id=$2::uuid AND r.key='SUPPLIER_OWNER'`,
    reviewFixtureSupplierId,
    userId,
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
  const ownSupplierIds = ownMemberships.suppliers.map((membership) => membership.supplierId).sort();
  assert(
    ownMembershipsResponse.ok &&
      ownSupplierIds.length === 2 &&
      ownSupplierIds.includes(tenantFixtureSupplierId) &&
      ownSupplierIds.includes(reviewFixtureSupplierId) &&
      ownMemberships.branches.length === 1 &&
      ownMemberships.branches[0].branchId === branchId,
    "The user must read only their own scoped memberships.",
  );

  stage = "private compliance document upload";
  const complianceRecordResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({
        category: "business_license",
        displayName: "Synthetic local integration document",
      }),
    },
  );
  const complianceRecord = await complianceRecordResponse.json();
  assert(
    complianceRecordResponse.status === 201 && typeof complianceRecord.id === "string",
    "A scoped supplier owner must create a compliance record",
  );
  complianceRecordId = complianceRecord.id;

  const pdfBytes = Buffer.from("%PDF-1.4\nAeLPG local synthetic fixture\n%%EOF\n", "utf8");
  const unauthenticatedForm = new FormData();
  unauthenticatedForm.append(
    "file",
    new Blob([pdfBytes], { type: "application/pdf" }),
    "unauthenticated.pdf",
  );
  const unauthenticatedUpload = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents`,
    undefined,
    { method: "POST", body: unauthenticatedForm },
  );
  assert(
    [401, 403].includes(unauthenticatedUpload.status),
    "An unauthenticated identity must not upload a compliance document",
  );

  const uploadForm = new FormData();
  uploadForm.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "synthetic.pdf");
  const uploadResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents`,
    currentSession.access_token,
    { method: "POST", body: uploadForm },
  );
  const uploadedDocument = await uploadResponse.json();
  assert(
    uploadResponse.status === 201 &&
      uploadedDocument.status === "PENDING" &&
      uploadedDocument.scanStatus === "CLEAN",
    "A scoped supplier owner upload must be scanned clean by the real local ClamAV service",
  );
  complianceDocumentId = uploadedDocument.id;
  complianceDocumentStorageKey = `quarantine/${tenantFixtureSupplierId}/${complianceRecordId}/${complianceDocumentId}.pdf`;
  const documentScanState = await directDatabase.client.$queryRawUnsafe(
    "SELECT scan_status AS status, scan_engine AS engine, sha256, size_bytes::int AS size, scan_attempt_count AS attempts, scan_started_at AS started_at, scanned_at FROM public.compliance_documents WHERE id=$1::uuid",
    complianceDocumentId,
  );
  assert(
    documentScanState[0]?.status === uploadedDocument.scanStatus,
    "The API scan result must match the persisted quarantine state",
  );
  assert(
    documentScanState[0]?.engine === "clamav" &&
      documentScanState[0]?.sha256 === createHash("sha256").update(pdfBytes).digest("hex") &&
      documentScanState[0]?.size === pdfBytes.length &&
      documentScanState[0]?.attempts === 1 &&
      documentScanState[0]?.started_at instanceof Date &&
      documentScanState[0]?.scanned_at instanceof Date,
    "The clean result must be tied to the stored document checksum, version, and scan timestamps",
  );

  const spoofedForm = new FormData();
  spoofedForm.append("file", new Blob([pdfBytes], { type: "image/png" }), "spoofed.png");
  const spoofedUpload = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents`,
    currentSession.access_token,
    { method: "POST", body: spoofedForm },
  );
  assert(
    spoofedUpload.status === 400,
    "Document uploads must reject MIME types that do not match file contents",
  );

  const invalidSignatureForm = new FormData();
  invalidSignatureForm.append(
    "file",
    new Blob(["not a PDF"], { type: "application/pdf" }),
    "invalid-signature.pdf",
  );
  const invalidSignatureUpload = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents`,
    currentSession.access_token,
    { method: "POST", body: invalidSignatureForm },
  );
  assert(
    invalidSignatureUpload.status === 400,
    "A document with a mismatched file signature must not be stored",
  );

  const oversizedForm = new FormData();
  const oversizedPdf = Buffer.concat([
    pdfBytes,
    Buffer.alloc(4 * 1024 * 1024 + 1 - pdfBytes.length),
  ]);
  oversizedForm.append(
    "file",
    new Blob([oversizedPdf], { type: "application/pdf" }),
    "oversized.pdf",
  );
  const oversizedUpload = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents`,
    currentSession.access_token,
    { method: "POST", body: oversizedForm },
  );
  assert(
    [400, 413].includes(oversizedUpload.status),
    "A document larger than 4 MiB must be rejected before it reaches private storage",
  );

  const metadataResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents`,
    currentSession.access_token,
  );
  const documentMetadata = await metadataResponse.json();
  assert(
    metadataResponse.ok &&
      documentMetadata.some((document) => document.id === complianceDocumentId),
    "The supplier owner must read authorized compliance document metadata",
  );
  const supplierDownload = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents/${complianceDocumentId}/content`,
    currentSession.access_token,
  );
  const supplierDownloadedBytes = Buffer.from(await supplierDownload.arrayBuffer());
  if (uploadedDocument.scanStatus === "CLEAN") {
    assert(
      supplierDownload.ok &&
        supplierDownloadedBytes.equals(pdfBytes) &&
        supplierDownload.headers.get("cache-control")?.includes("no-store") &&
        supplierDownload.headers.get("x-content-type-options") === "nosniff",
      "Authorized clean document downloads must return exact bytes with private no-store headers",
    );
  } else {
    assert(
      !supplierDownload.ok,
      "Unscanned or failed documents must remain unavailable in quarantine",
    );
  }
  const unauthenticatedDownload = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents/${complianceDocumentId}/content`,
  );
  assert(
    [401, 403].includes(unauthenticatedDownload.status),
    "An unauthenticated identity must not download a compliance document",
  );
  const publicStorageResponse = await fetch(
    `${supabaseUrl}/storage/v1/object/public/supplier-compliance/${complianceDocumentStorageKey}`,
  );
  assert(
    !publicStorageResponse.ok,
    "The compliance object must not be available through Supabase's public object endpoint",
  );

  stage = "compliance requirements and operational eligibility";
  const requirementResponse = await api(
    "/admin/compliance-requirements",
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({
        code: `local_required_${randomUUID().replaceAll("-", "")}`,
        displayName: "Synthetic local required item",
        description: "A local test requirement only; not a regulatory determination.",
        isRequired: true,
      }),
    },
  );
  const requirement = await requirementResponse.json();
  assert(
    requirementResponse.status === 201 && typeof requirement.id === "string",
    "An AAL2 platform reviewer must configure a compliance requirement",
  );
  complianceRequirementId = requirement.id;
  const requirementRows = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-requirements`,
    currentSession.access_token,
  );
  const activeRequirements = await requirementRows.json();
  const requirementCode = activeRequirements.find(
    (item) => item.id === complianceRequirementId,
  )?.code;
  assert(
    requirementRows.ok && typeof requirementCode === "string",
    "An authorized supplier must read active compliance requirements",
  );
  const initialEligibilityResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/eligibility`,
    currentSession.access_token,
  );
  const initialEligibility = await initialEligibilityResponse.json();
  assert(
    initialEligibilityResponse.ok &&
      initialEligibility.operationallyEligible === false &&
      initialEligibility.missingRequirements.some((item) => item.code === requirementCode),
    "A supplier missing required documents must not be operationally eligible",
  );

  const expiredDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const expiredRecordResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({
        category: requirementCode,
        displayName: "Synthetic expired local requirement",
        issuedAt: "2025-01-01",
        expiresAt: expiredDate,
      }),
    },
  );
  const expiredRecord = await expiredRecordResponse.json();
  assert(
    expiredRecordResponse.status === 201,
    "Supplier can submit a requirement with an expiry date",
  );
  expiryFixtureRecordId = expiredRecord.id;
  const expiredReview = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/compliance-records/${expiryFixtureRecordId}/review`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({ decision: "VERIFIED", note: "Synthetic expired fixture." }),
    },
  );
  assert(expiredReview.ok, "An AAL2 reviewer can record a local compliance review decision");
  const expiredEligibilityResponse = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/eligibility`,
    currentSession.access_token,
  );
  const expiredEligibility = await expiredEligibilityResponse.json();
  assert(
    expiredEligibilityResponse.ok &&
      expiredEligibility.operationallyEligible === false &&
      expiredEligibility.missingRequirements.some((item) => item.code === requirementCode),
    "An expired verified document must not satisfy the operational eligibility gate",
  );

  const currentRecordResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({
        category: requirementCode,
        displayName: "Synthetic current local requirement",
      }),
    },
  );
  const currentRecord = await currentRecordResponse.json();
  assert(
    currentRecordResponse.status === 201,
    "Supplier can submit current requirement evidence metadata",
  );
  currentFixtureRecordId = currentRecord.id;
  const eligibilityUploadForm = new FormData();
  eligibilityUploadForm.append(
    "file",
    new Blob([pdfBytes], { type: "application/pdf" }),
    "current-requirement.pdf",
  );
  const eligibilityUploadResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-records/${currentFixtureRecordId}/documents`,
    currentSession.access_token,
    { method: "POST", body: eligibilityUploadForm },
  );
  const eligibilityUpload = await eligibilityUploadResponse.json();
  assert(
    eligibilityUploadResponse.status === 201 &&
      eligibilityUpload.status === "PENDING" &&
      eligibilityUpload.scanStatus === "CLEAN",
    "Required compliance evidence must be scanned clean by the real local ClamAV service",
  );
  eligibilityDocumentStorageKey = `quarantine/${tenantFixtureSupplierId}/${currentFixtureRecordId}/${eligibilityUpload.id}.pdf`;
  const currentReview = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/compliance-records/${currentFixtureRecordId}/documents/${eligibilityUpload.id}/review`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({ decision: "VERIFIED", note: "Synthetic current evidence fixture." }),
    },
  );
  if (eligibilityUpload.scanStatus === "CLEAN") {
    assert(currentReview.ok, "An AAL2 reviewer can verify clean current requirement evidence");
  } else {
    assert(!currentReview.ok, "An unscanned or failed document must not be approved");
  }
  const currentEligibility = await api(
    `/suppliers/${tenantFixtureSupplierId}/eligibility`,
    currentSession.access_token,
  );
  const eligibilityData = await currentEligibility.json();
  assert(
    currentEligibility.ok &&
      eligibilityData.operationallyEligible === (eligibilityUpload.scanStatus === "CLEAN"),
    "Operational eligibility must require clean scanned documents before accepting compliance evidence",
  );
  const requirementUpdate = await api(
    `/admin/compliance-requirements/${complianceRequirementId}`,
    currentSession.access_token,
    {
      method: "PATCH",
      body: JSON.stringify({
        displayName: "Synthetic local required item updated",
        description: "Updated local test metadata only.",
        isRequired: true,
        isActive: true,
      }),
    },
  );
  assert(requirementUpdate.ok, "An AAL2 reviewer can update the configurable requirement metadata");

  stage = "branch hours, service area, and branch catalog";
  const weeklyHours = Array.from({ length: 7 }, (_, dayOfWeek) =>
    dayOfWeek === 0
      ? { dayOfWeek, isClosed: true }
      : { dayOfWeek, isClosed: false, opensAt: "08:00", closesAt: "17:00" },
  );
  const hoursResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/hours`,
    currentSession.access_token,
    { method: "PUT", body: JSON.stringify({ hours: weeklyHours }) },
  );
  const savedHours = await hoursResponse.json();
  assert(
    hoursResponse.ok && savedHours.length === 7,
    "Branch owner can set all seven operating days",
  );

  const overrideDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const overrideResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/schedule-overrides`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({
        date: overrideDate,
        isClosed: true,
        reason: "Synthetic local holiday schedule fixture",
      }),
    },
  );
  const scheduleOverrides = await overrideResponse.json();
  assert(
    overrideResponse.ok && scheduleOverrides.length === 1,
    "Branch owner can set a dated schedule override",
  );

  const geojson = {
    type: "Polygon",
    coordinates: [
      [
        [120.9, 14.5],
        [121.1, 14.5],
        [121.1, 14.7],
        [120.9, 14.7],
        [120.9, 14.5],
      ],
    ],
  };
  const serviceAreaResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/service-areas`,
    currentSession.access_token,
    {
      method: "PUT",
      body: JSON.stringify({ name: "Synthetic local service area", geojson, isActive: true }),
    },
  );
  const serviceAreas = await serviceAreaResponse.json();
  assert(
    serviceAreaResponse.ok && serviceAreas.length === 1,
    "Branch owner can save validated PostGIS service coverage",
  );

  const productResponse = await api("/admin/catalog/products", currentSession.access_token, {
    method: "POST",
    body: JSON.stringify({
      sku: `LOCAL-${randomUUID().slice(0, 8).toUpperCase()}`,
      brand: "Synthetic local test",
      displayName: "Synthetic test cylinder",
      capacityKg: 11,
    }),
  });
  const product = await productResponse.json();
  assert(
    productResponse.status === 201 && typeof product.id === "string",
    "AAL2 catalog administrator can create a shared product",
  );
  branchProductId = product.id;
  for (const unitPrice of [499.99, 525]) {
    const listingResponse = await api(
      `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/catalog/${branchProductId}`,
      currentSession.access_token,
      {
        method: "PATCH",
        body: JSON.stringify({
          isActive: true,
          unitPrice,
          exchangeRequired: true,
          emptyCylinderDiscount: 25,
          exchangeNotes: "Return one empty cylinder for this local test policy.",
        }),
      },
    );
    const listings = await listingResponse.json();
    assert(
      listingResponse.ok && listings.some((listing) => listing.productId === branchProductId),
      "Branch owner can create or update a branch product listing",
    );
  }
  const priceHistoryResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/catalog/${branchProductId}/price-history`,
    currentSession.access_token,
  );
  const priceHistory = await priceHistoryResponse.json();
  assert(
    priceHistoryResponse.ok &&
      priceHistory.length === 2 &&
      priceHistory.some((entry) => entry.newPrice === "499.99") &&
      priceHistory.some((entry) => entry.newPrice === "525.00"),
    "Branch listing price changes append immutable PHP history entries",
  );
  const branchOperationsResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/branch-operations`,
    currentSession.access_token,
  );
  const branchOperations = await branchOperationsResponse.json();
  const branchOperation = branchOperations.find((item) => item.branchId === branchId);
  if (
    !branchOperationsResponse.ok ||
    branchOperation?.hours.length !== 7 ||
    !branchOperation.scheduleOverrides.some(
      (item) => item.reason === "Synthetic local holiday schedule fixture",
    ) ||
    !branchOperation.serviceAreas.some((item) => item.name === "Synthetic local service area") ||
    !branchOperation.products.some(
      (item) => item.productId === branchProductId && item.priceHistory.length === 2,
    )
  ) {
    process.stderr.write(
      `Branch operations diagnostic: HTTP=${branchOperationsResponse.status}; rows=${Array.isArray(branchOperations) ? branchOperations.length : "invalid"}; fields=${Object.keys(branchOperation ?? {}).join(",")}; hours=${branchOperation?.hours?.length ?? "missing"}; overrides=${branchOperation?.scheduleOverrides?.length ?? "missing"}; areas=${branchOperation?.serviceAreas?.length ?? "missing"}; products=${branchOperation?.products?.length ?? "missing"}.\n`,
    );
    const matchingListing = branchOperation?.products?.find(
      (item) => item.productId === branchProductId,
    );
    process.stderr.write(
      `Branch listing diagnostic: matching=${Boolean(matchingListing)}; history=${matchingListing?.priceHistory?.length ?? "missing"}; productCount=${branchOperation?.products?.length ?? "missing"}.\n`,
    );
  }
  assert(
    branchOperationsResponse.ok &&
      branchOperation?.hours.length === 7 &&
      branchOperation.scheduleOverrides.some(
        (item) => item.reason === "Synthetic local holiday schedule fixture",
      ) &&
      branchOperation.serviceAreas.some((item) => item.name === "Synthetic local service area") &&
      branchOperation.products.some(
        (item) => item.productId === branchProductId && item.priceHistory.length === 2,
      ),
    "The authorized branch operations response must include schedules, service areas, listings, and price history",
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
  const crossTenantDocumentRead = await api(
    `/suppliers/${tenantFixtureSupplierId}/compliance-documents`,
    targetLogin.data.session.access_token,
  );
  assert(
    crossTenantDocumentRead.status === 403,
    "A customer without supplier membership must not read another tenant's document metadata",
  );
  const crossTenantHoursRead = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/hours`,
    targetLogin.data.session.access_token,
  );
  const crossTenantServiceAreaRead = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/service-areas`,
    targetLogin.data.session.access_token,
  );
  const crossTenantBranchCatalogRead = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/catalog`,
    targetLogin.data.session.access_token,
  );
  const crossTenantOperationsRead = await api(
    `/suppliers/${tenantFixtureSupplierId}/branch-operations`,
    targetLogin.data.session.access_token,
  );
  assert(
    crossTenantHoursRead.status === 403 &&
      crossTenantServiceAreaRead.status === 403 &&
      crossTenantBranchCatalogRead.status === 403 &&
      crossTenantOperationsRead.status === 403,
    "A customer without supplier membership must not read another tenant's branch operations or listings",
  );

  stage = "supplier staff invitation, local delivery, and acceptance";
  const invalidInvitation = await api("/invitations/resolve", null, {
    method: "POST",
    body: JSON.stringify({ token: "A".repeat(43) }),
  });
  const invalidResolution = await invalidInvitation.json();
  assert(
    invalidInvitation.ok && invalidResolution.status === "INVALID",
    "Invalid invitation tokens return only a generic invalid state.",
  );

  const createInvitation = await api(
    `/suppliers/${tenantFixtureSupplierId}/invitations`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({ email: targetEmail, roleKey: "INVENTORY_MANAGER", expiresInDays: 7 }),
    },
  );
  const createdInvitation = await createInvitation.json();
  assert(
    createInvitation.status === 201 &&
      createdInvitation.status === "PENDING" &&
      createdInvitation.id &&
      !("token" in createdInvitation) &&
      !("tokenHash" in createdInvitation),
    "An authorized supplier owner creates a pending invitation without exposing token material",
  );
  const firstInvitationToken = await waitForInvitationToken(targetEmail);
  const firstResolutionResponse = await api("/invitations/resolve", null, {
    method: "POST",
    body: JSON.stringify({ token: firstInvitationToken }),
  });
  const firstResolution = await firstResolutionResponse.json();
  assert(
    firstResolutionResponse.ok &&
      firstResolution.status === "PENDING" &&
      firstResolution.supplierName === "Local integration supplier" &&
      firstResolution.roleName,
    "Invitation resolution returns only the limited supplier, scope, role, and expiry context",
  );
  const unrelatedAccept = await api("/invitations/accept", currentSession.access_token, {
    method: "POST",
    body: JSON.stringify({ token: firstInvitationToken }),
  });
  assert(
    unrelatedAccept.status === 403,
    "An unrelated verified identity cannot accept another email's invitation",
  );

  const resendInvitation = await api(
    `/suppliers/${tenantFixtureSupplierId}/invitations/${createdInvitation.id}/resend`,
    currentSession.access_token,
    { method: "POST" },
  );
  assert(resendInvitation.ok, "A supplier administrator can resend a pending invitation");
  const replacementToken = await waitForInvitationToken(targetEmail, firstInvitationToken);
  const oldTokenResolution = await api("/invitations/resolve", null, {
    method: "POST",
    body: JSON.stringify({ token: firstInvitationToken }),
  });
  const newTokenResolution = await api("/invitations/resolve", null, {
    method: "POST",
    body: JSON.stringify({ token: replacementToken }),
  });
  assert(
    (await oldTokenResolution.json()).status === "INVALID" &&
      (await newTokenResolution.json()).status === "PENDING",
    "Resending atomically invalidates the previous single-use token",
  );
  const acceptInvitation = await api("/invitations/accept", targetLogin.data.session.access_token, {
    method: "POST",
    body: JSON.stringify({ token: replacementToken }),
  });
  const acceptedInvitation = await acceptInvitation.json();
  assert(
    acceptInvitation.ok &&
      acceptedInvitation.accepted === true &&
      acceptedInvitation.supplierId === tenantFixtureSupplierId &&
      acceptedInvitation.branchId === null,
    "A verified existing account explicitly accepts supplier-scoped membership",
  );
  const duplicateAccept = await api("/invitations/accept", targetLogin.data.session.access_token, {
    method: "POST",
    body: JSON.stringify({ token: replacementToken }),
  });
  assert(duplicateAccept.status === 404, "An accepted invitation cannot be replayed");
  const supplierMembershipState = await directDatabase.client.$queryRawUnsafe(
    `SELECT member.status, role.key FROM public.supplier_members member
     JOIN public.supplier_member_roles member_role ON member_role.supplier_member_id=member.id
     JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
     WHERE member.supplier_id=$1::uuid AND member.user_id=$2::uuid`,
    tenantFixtureSupplierId,
    targetUserId,
  );
  assert(
    supplierMembershipState.some(
      (row) => row.status === "ACTIVE" && row.key === "INVENTORY_MANAGER",
    ),
    "The accepted invitation activates exactly the intended supplier role",
  );
  const deliveryState = await directDatabase.client.$queryRawUnsafe(
    "SELECT count(*)::int AS count FROM public.notification_deliveries WHERE invitation_id=$1::uuid AND status='PROVIDER_ACCEPTED'",
    createdInvitation.id,
  );
  assert(
    deliveryState[0]?.count >= 2,
    "Both the initial invitation and resend are recorded as SMTP provider accepted",
  );
  const targetInvitationNotifications = await api(
    "/notifications?limit=50",
    targetLogin.data.session.access_token,
  );
  const targetInvitationNotificationPage = await targetInvitationNotifications.json();
  assert(
    targetInvitationNotifications.ok &&
      targetInvitationNotificationPage.items.some(
        (item) => item.eventType === "STAFF_INVITATION_CREATED",
      ),
    "The invited account receives its own in-app invitation notification",
  );
  const invitationNotification = targetInvitationNotificationPage.items.find(
    (item) => item.eventType === "STAFF_INVITATION_CREATED",
  );
  const readInvitationNotification = await api(
    `/notifications/${invitationNotification.id}/read`,
    targetLogin.data.session.access_token,
    { method: "PATCH" },
  );
  assert(
    readInvitationNotification.ok,
    "A recipient can mark its own invitation notification as read",
  );

  stage = "new account branch invitation and scoped access";
  const newStaffEmail = `aelpg.invited.${randomUUID()}@example.test`;
  const branchInvitationResponse = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/invitations`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({ email: newStaffEmail, roleKey: "BRANCH_MANAGER", expiresInDays: 7 }),
    },
  );
  const branchInvitation = await branchInvitationResponse.json();
  assert(
    branchInvitationResponse.status === 201 && branchInvitation.status === "PENDING",
    "An authorized actor can invite a branch manager",
  );
  const branchInvitationToken = await waitForInvitationToken(newStaffEmail);
  const branchResolutionResponse = await api("/invitations/resolve", null, {
    method: "POST",
    body: JSON.stringify({ token: branchInvitationToken }),
  });
  const branchResolution = await branchResolutionResponse.json();
  assert(
    branchResolutionResponse.ok &&
      branchResolution.scope === "BRANCH" &&
      branchResolution.branchName === "Local integration branch",
    "Branch invitations disclose only their authorized branch context",
  );

  const newStaffClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      flowType: "pkce",
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const newStaffSignup = await newStaffClient.auth.signUp({
    email: newStaffEmail,
    password: "AeLpgBranchTest2026!",
    options: {
      emailRedirectTo: `${process.env.APP_URL ?? "http://localhost:3000"}/auth/callback?next=%2Finvitation`,
      data: { first_name: "Fictional", last_name: "BranchManager" },
    },
  });
  assert(
    !newStaffSignup.error && newStaffSignup.data.user && !newStaffSignup.data.session,
    "A new invitee must register and verify their email before a session is issued",
  );
  invitedUserId = newStaffSignup.data.user.id;
  const newStaffConfirmation = await localSignupConfirmationLink(newStaffEmail);
  const newStaffConfirmationResponse = await fetch(newStaffConfirmation, { redirect: "manual" });
  const newStaffCallback = newStaffConfirmationResponse.headers.get("location");
  assert(
    newStaffConfirmationResponse.status >= 300 &&
      newStaffConfirmationResponse.status < 400 &&
      newStaffCallback,
    "Local email verification must return to the invitation callback",
  );
  const newStaffCode = new URL(newStaffCallback).searchParams.get("code");
  assert(
    newStaffCode,
    "Verified invitation registration must receive a one-time authorization code",
  );
  const newStaffVerified = await newStaffClient.auth.exchangeCodeForSession(newStaffCode);
  assert(
    !newStaffVerified.error &&
      newStaffVerified.data.session &&
      newStaffVerified.data.user.email_confirmed_at,
    "The new invitee must establish a verified provider session",
  );
  const newStaffSession = newStaffVerified.data.session;
  const newStaffProfile = await api("/auth/me", newStaffSession.access_token);
  assert(newStaffProfile.ok, "The verified invitee must have an active AeLPG application profile");
  const acceptBranchInvitation = await api("/invitations/accept", newStaffSession.access_token, {
    method: "POST",
    body: JSON.stringify({ token: branchInvitationToken }),
  });
  const acceptedBranchInvitation = await acceptBranchInvitation.json();
  assert(
    acceptBranchInvitation.ok && acceptedBranchInvitation.branchId === branchId,
    "A new verified account can explicitly accept a branch-scoped invitation",
  );
  invitedUserId = newStaffSignup.data.user.id;
  const branchMemberRows = await directDatabase.client.$queryRawUnsafe(
    `SELECT member.status, role.key FROM public.branch_members member
     JOIN public.roles role ON role.id=member.role_id AND role.scope=member.role_scope
     WHERE member.supplier_id=$1::uuid AND member.branch_id=$2::uuid AND member.user_id=$3::uuid`,
    tenantFixtureSupplierId,
    branchId,
    invitedUserId,
  );
  assert(
    branchMemberRows.some((row) => row.status === "ACTIVE" && row.key === "BRANCH_MANAGER"),
    "Database state confirms branch membership only after acceptance",
  );
  const scopedBranchStaff = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/staff`,
    newStaffSession.access_token,
  );
  assert(
    scopedBranchStaff.ok,
    "An accepted branch manager can access personnel only in the authorized branch",
  );
  const otherBranchStaff = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${otherBranchId}/staff`,
    newStaffSession.access_token,
  );
  const supplierLevelInviteAttempt = await api(
    `/suppliers/${tenantFixtureSupplierId}/invitations`,
    newStaffSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({
        email: `aelpg.unapproved.${randomUUID()}@example.test`,
        roleKey: "INVENTORY_MANAGER",
      }),
    },
  );
  assert(
    otherBranchStaff.status === 403 && supplierLevelInviteAttempt.status === 403,
    "Branch managers cannot act outside their branch scope or invite supplier-wide staff",
  );
  const ownerAcceptedNotifications = await api(
    "/notifications?limit=50",
    currentSession.access_token,
  );
  const ownerAcceptedPage = await ownerAcceptedNotifications.json();
  assert(
    ownerAcceptedNotifications.ok &&
      ownerAcceptedPage.items.some((item) => item.eventType === "STAFF_INVITATION_ACCEPTED"),
    "The inviter receives an acceptance notification",
  );
  const branchRevokeStartedAt = performance.now();
  const revokeBranchMember = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/staff/${invitedUserId}`,
    currentSession.access_token,
    { method: "DELETE" },
  );
  const branchRevokeDurationMs = Number((performance.now() - branchRevokeStartedAt).toFixed(2));
  assert(revokeBranchMember.ok, "A supplier owner can revoke a branch membership");
  const revokedBranchAccess = await api(
    `/suppliers/${tenantFixtureSupplierId}/branches/${branchId}/staff`,
    newStaffSession.access_token,
  );
  assert(
    revokedBranchAccess.status === 403,
    "Revoked branch membership immediately loses branch API access",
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
      !targetPermissions.roles.some(
        (role) => role.scope === "BRANCH" && role.supplierId === tenantFixtureSupplierId,
      ),
    "A supplier-scoped invitation must not grant branch permissions.",
  );
  const targetMembershipsResponse = await api(
    "/memberships",
    targetLogin.data.session.access_token,
  );
  const targetMemberships = await targetMembershipsResponse.json();
  assert(
    targetMembershipsResponse.ok &&
      targetMemberships.suppliers.some(
        (membership) =>
          membership.supplierId === tenantFixtureSupplierId && membership.status === "ACTIVE",
      ) &&
      !targetMemberships.branches.some(
        (membership) => membership.supplierId === tenantFixtureSupplierId,
      ),
    "A supplier-scoped invitee sees only the membership that they accepted.",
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
  const aal1RequirementChange = await api(
    `/admin/compliance-requirements/${complianceRequirementId}`,
    targetLogin.data.session.access_token,
    {
      method: "PATCH",
      body: JSON.stringify({
        displayName: "Unauthorized local change",
        description: "AAL1 must not change requirements.",
        isRequired: false,
        isActive: false,
      }),
    },
  );
  assert(
    aal1RequirementChange.status === 403,
    "A platform administrator with AAL1 must not configure compliance requirements",
  );
  const aal1SupplierReview = await api(
    `/admin/suppliers/${reviewFixtureSupplierId}/review`,
    targetLogin.data.session.access_token,
    {
      method: "POST",
      body: JSON.stringify({ decision: "APPROVED", reason: "AAL1 must not review this supplier." }),
    },
  );
  assert(
    aal1SupplierReview.status === 403,
    "A platform reviewer with AAL1 must not approve a supplier application.",
  );
  const aal1DocumentReview = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents/${complianceDocumentId}/review`,
    targetLogin.data.session.access_token,
    {
      method: "POST",
      body: JSON.stringify({ decision: "VERIFIED", note: "AAL1 must not review this document." }),
    },
  );
  assert(
    aal1DocumentReview.status === 403,
    "A platform reviewer with AAL1 must not approve a compliance document",
  );
  const documentAfterAal1 = await directDatabase.client.$queryRawUnsafe(
    "SELECT status FROM public.compliance_documents WHERE id=$1::uuid",
    complianceDocumentId,
  );
  assert(
    documentAfterAal1[0]?.status === "PENDING",
    "AAL1 document review denial must leave the pending document unchanged",
  );
  const adminDocumentResponse = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents`,
    currentSession.access_token,
  );
  const adminDocuments = await adminDocumentResponse.json();
  assert(
    adminDocumentResponse.ok &&
      adminDocuments.some((document) => document.id === complianceDocumentId),
    "An AAL2 administrator must read document metadata for review",
  );
  const adminDocumentDownload = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents/${complianceDocumentId}/content`,
    currentSession.access_token,
  );
  if (uploadedDocument.scanStatus === "CLEAN") {
    assert(
      adminDocumentDownload.ok &&
        Buffer.from(await adminDocumentDownload.arrayBuffer()).equals(pdfBytes),
      "An AAL2 administrator must download authorized clean compliance evidence",
    );
  } else {
    assert(
      !adminDocumentDownload.ok,
      "Administrator downloads must also be blocked for quarantined files",
    );
  }
  const aal2DocumentReview = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/compliance-records/${complianceRecordId}/documents/${complianceDocumentId}/review`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({ decision: "VERIFIED", note: "Synthetic local fixture reviewed." }),
    },
  );
  const reviewedDocuments = await aal2DocumentReview.json();
  if (uploadedDocument.scanStatus === "CLEAN") {
    assert(
      aal2DocumentReview.ok &&
        reviewedDocuments.some(
          (document) => document.id === complianceDocumentId && document.status === "VERIFIED",
        ),
      "An AAL2 administrator must be able to record a clean document review",
    );
  } else {
    assert(!aal2DocumentReview.ok, "An AAL2 reviewer cannot bypass document quarantine");
  }
  const reviewedComplianceRecord = await directDatabase.client.$queryRawUnsafe(
    "SELECT status FROM public.compliance_records WHERE id=$1::uuid AND supplier_id=$2::uuid",
    complianceRecordId,
    tenantFixtureSupplierId,
  );
  assert(
    reviewedComplianceRecord[0]?.status ===
      (uploadedDocument.scanStatus === "CLEAN" ? "VERIFIED" : "PENDING"),
    "Document review must not update unscanned compliance requirements",
  );
  const reviewBeforeAal2 = await directDatabase.client.$queryRawUnsafe(
    "SELECT application_status AS status FROM public.suppliers WHERE id=$1::uuid",
    reviewFixtureSupplierId,
  );
  assert(
    reviewBeforeAal2[0]?.status === "SUBMITTED",
    "AAL1 review denial must leave the supplier application unchanged.",
  );
  const aal2SupplierReview = await api(
    `/admin/suppliers/${reviewFixtureSupplierId}/review`,
    currentSession.access_token,
    {
      method: "POST",
      body: JSON.stringify({ decision: "APPROVED", reason: "Local AAL2 integration review." }),
    },
  );
  const reviewedSupplier = await aal2SupplierReview.json();
  assert(
    aal2SupplierReview.ok && reviewedSupplier.applicationStatus === "APPROVED",
    "An authorized AAL2 administrator must be able to approve the submitted supplier application.",
  );
  assert(
    await waitForLocalEmailSubject(email, "Supplier application approved"),
    "An application review notification must reach the local email catcher",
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

  const supplierRevokeStartedAt = performance.now();
  const revokeSupplier = await api(
    `/admin/suppliers/${tenantFixtureSupplierId}/members/${targetUserId}`,
    currentSession.access_token,
    { method: "DELETE" },
  );
  const supplierRevokeDurationMs = Number((performance.now() - supplierRevokeStartedAt).toFixed(2));
  assert(revokeSupplier.ok, "Supplier membership revocation must succeed.");
  const revokedPermissionsResponse = await api(
    "/auth/permissions",
    targetLogin.data.session.access_token,
  );
  const revokedPermissions = await revokedPermissionsResponse.json();
  if (
    !revokedPermissionsResponse.ok ||
    revokedPermissions.roles?.some((role) => role.scope === "SUPPLIER" || role.scope === "BRANCH")
  ) {
    const [supplierRows, branchRows] = await Promise.all([
      directDatabase.client.$queryRawUnsafe(
        "SELECT status FROM public.supplier_members WHERE supplier_id=$1::uuid AND user_id=$2::uuid",
        tenantFixtureSupplierId,
        targetUserId,
      ),
      directDatabase.client.$queryRawUnsafe(
        "SELECT status FROM public.branch_members WHERE supplier_id=$1::uuid AND user_id=$2::uuid",
        tenantFixtureSupplierId,
        targetUserId,
      ),
    ]);
    const remainingScopes = Array.isArray(revokedPermissions.roles)
      ? revokedPermissions.roles
          .filter((role) => role.scope === "SUPPLIER" || role.scope === "BRANCH")
          .map((role) => `${role.scope}:${role.key}`)
      : [];
    process.stderr.write(
      `Membership revoke diagnostic: API=${revokedPermissionsResponse.status}; supplier=${supplierRows.map((row) => row.status).join(",") || "missing"}; branch=${branchRows.map((row) => row.status).join(",") || "missing"}; effective=${remainingScopes.join(",") || "none"}.\n`,
    );
  }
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
      revokedMemberships.suppliers.some(
        (membership) =>
          membership.supplierId === tenantFixtureSupplierId && membership.status === "REVOKED",
      ) &&
      !revokedMemberships.branches.some(
        (membership) => membership.supplierId === tenantFixtureSupplierId,
      ),
    "Supplier revocation removes supplier access without creating branch membership.",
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
    `PASS: local signup and verification, account/profile lifecycle, JWT rejection, TOTP AAL2, supplier application review, compliance quarantine and scanner-gated access, branch operations, catalog price history, supplier staff invitation resend/acceptance, new-account branch invitation, local SMTP delivery, recipient notifications, tenant denial, membership revocation (branch ${branchRevokeDurationMs} ms; supplier ${supplierRevokeDurationMs} ms), admin suspension, audit, and logout revocation.\n`,
  );
} catch (error) {
  const detail =
    error instanceof IntegrationAssertionError
      ? ` Assertion: ${error.message}`
      : error && typeof error === "object" && "code" in error
        ? ` Database/client error code: ${String(error.code).slice(0, 32)}.`
        : " Unexpected integration error.";
  process.stderr.write(
    `FAIL: local authentication integration checks stopped during ${stage}.${detail}\n`,
  );
  process.exitCode = 1;
} finally {
  let cleanupFailed = false;
  for (const storageKey of [complianceDocumentStorageKey, eligibilityDocumentStorageKey].filter(
    Boolean,
  )) {
    try {
      const { error } = await admin.storage.from("supplier-compliance").remove([storageKey]);
      if (error) cleanupFailed = true;
    } catch {
      cleanupFailed = true;
    }
  }
  for (const cleanupUserId of [userId, targetUserId, invitedUserId].filter(Boolean)) {
    const deletedProviderUser = await admin.auth.admin.deleteUser(cleanupUserId);
    if (deletedProviderUser.error) cleanupFailed = true;
  }
  if ((userId || targetUserId || invitedUserId) && directDatabase) {
    try {
      await directDatabase.client.$executeRawUnsafe(
        "DELETE FROM public.audit_logs WHERE actor_user_id=ANY($1::uuid[]) OR resource_id=ANY($2::text[])",
        [[userId, targetUserId, invitedUserId].filter(Boolean)],
        [userId, targetUserId, invitedUserId].filter(Boolean),
      );
      for (const supplierId of [tenantFixtureSupplierId, reviewFixtureSupplierId].filter(Boolean)) {
        await directDatabase.client.$executeRawUnsafe(
          `DELETE FROM public.notification_deliveries
            WHERE invitation_id IN (SELECT id FROM public.supplier_invitations WHERE supplier_id=$1::uuid)
               OR notification_id IN (SELECT id FROM public.notifications WHERE supplier_id=$1::uuid)`,
          supplierId,
        );
        await directDatabase.client.$executeRawUnsafe(
          "DELETE FROM public.supplier_invitation_events WHERE supplier_id=$1::uuid",
          supplierId,
        );
        await directDatabase.client.$executeRawUnsafe(
          "DELETE FROM public.supplier_invitations WHERE supplier_id=$1::uuid",
          supplierId,
        );
        await directDatabase.client.$executeRawUnsafe(
          "DELETE FROM public.notifications WHERE supplier_id=$1::uuid",
          supplierId,
        );
        await directDatabase.client.$executeRawUnsafe(
          "DELETE FROM public.branch_product_price_history WHERE supplier_id=$1::uuid",
          supplierId,
        );
        await directDatabase.client.$executeRawUnsafe(
          "DELETE FROM public.suppliers WHERE id=$1::uuid",
          supplierId,
        );
      }
      if (branchProductId) {
        await directDatabase.client.$executeRawUnsafe(
          "DELETE FROM public.products WHERE id=$1::uuid",
          branchProductId,
        );
      }
      await directDatabase.client.$executeRawUnsafe(
        "DELETE FROM public.compliance_requirements WHERE id=$1::uuid OR code ~ '^local_required_[0-9a-f]{32}$'",
        complianceRequirementId ?? randomUUID(),
      );
      await directDatabase.client.$executeRawUnsafe(
        "DELETE FROM public.profiles WHERE id=ANY($1::uuid[])",
        [[userId, targetUserId, invitedUserId].filter(Boolean)],
      );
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
