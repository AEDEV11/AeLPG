import dotenv from "dotenv";
import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { Pool } from "pg";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const directUrl = process.env.DIRECT_DATABASE_URL;
const runtimeUrl = process.env.DATABASE_URL;
function assertLocalUrl(value, username) {
  if (!value) throw new Error("Local AeLPG database URLs are required.");
  const url = new URL(value);
  if (
    !new Set(["127.0.0.1", "localhost", "::1"]).has(url.hostname) ||
    url.pathname !== "/aelpg" ||
    decodeURIComponent(url.username) !== username
  ) {
    throw new Error(
      "Invitation verification is restricted to the local aelpg database and expected role.",
    );
  }
}
assertLocalUrl(directUrl, "aelpg");
assertLocalUrl(runtimeUrl, "aelpg_app");

const direct = new Pool({
  connectionString: directUrl,
  max: 1,
  application_name: "aelpg-invitation-fixtures",
});
const runtime = new Pool({
  connectionString: runtimeUrl,
  max: 8,
  statement_timeout: 5000,
  application_name: "aelpg-invitation-verification",
});
const users = Array.from({ length: 9 }, () => randomUUID());
const suppliers = [randomUUID(), randomUUID()];
const branches = [randomUUID(), randomUUID()];
const ids = { supplierInvites: [], branchInvites: [], notifications: [] };
const roleRows = new Map();

function assert(condition, message) {
  if (!condition) throw new Error(`Invitation and notification verification failed: ${message}`);
}

function tokenHash() {
  return randomBytes(32).toString("hex");
}

async function asIdentity(pool, userId, callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('aelpg.user_id', $1, true)", [userId]);
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function expectSqlError(client, name, expectedCode, action) {
  await client.query(`SAVEPOINT ${name}`);
  try {
    await action();
  } catch (error) {
    await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
    await client.query(`RELEASE SAVEPOINT ${name}`);
    assert(
      error.code === expectedCode,
      `${name} returned ${error.code ?? "unknown"}, expected ${expectedCode}`,
    );
    return true;
  }
  await client.query(`RELEASE SAVEPOINT ${name}`);
  assert(false, `${name} unexpectedly succeeded`);
}

async function createInvitation(actorId, supplierId, branchId, email, role, hash = tokenHash()) {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const rows = await asIdentity(runtime, actorId, (client) =>
    client.query(
      `SELECT public.aelpg_create_supplier_invitation(
      $1::uuid,$2::uuid,$3,$4,$5,$6::timestamptz,$7::bytea,$8
    ) AS id`,
      [supplierId, branchId, email, role, hash, expiresAt, randomBytes(48), randomUUID()],
    ),
  );
  const id = rows.rows[0]?.id;
  assert(typeof id === "string", "authorized invitation creation returns its identifier");
  if (branchId) ids.branchInvites.push(id);
  else ids.supplierInvites.push(id);
  return { id, hash, expiresAt };
}

try {
  const [directTarget, runtimeTarget] = await Promise.all([
    direct.query("SELECT current_database() AS db, current_user AS role"),
    runtime.query(
      "SELECT current_database() AS db, current_user AS role, rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user",
    ),
  ]);
  assert(
    directTarget.rows[0]?.db === "aelpg" && directTarget.rows[0]?.role === "aelpg",
    "fixtures use local aelpg operator access",
  );
  assert(
    runtimeTarget.rows[0]?.db === "aelpg" &&
      runtimeTarget.rows[0]?.role === "aelpg_app" &&
      !runtimeTarget.rows[0]?.rolsuper &&
      !runtimeTarget.rows[0]?.rolbypassrls,
    "runtime uses the least privilege aelpg_app role",
  );

  await direct.query("BEGIN");
  try {
    await direct.query(
      `INSERT INTO public.profiles (id,email,first_name,last_name,account_status,preferred_language,created_at,updated_at)
       SELECT id, id::text || '@invite-test.invalid', 'Fictional', 'Test', 'ACTIVE', 'en', now(), now()
         FROM unnest($1::uuid[]) AS id`,
      [users],
    );
    await direct.query(
      `INSERT INTO public.suppliers (id,name,status,application_status,created_at,updated_at)
       VALUES ($1,'Invitation Fixture A','ACTIVE','APPROVED',now(),now()),
              ($2,'Invitation Fixture B','ACTIVE','APPROVED',now(),now())`,
      suppliers,
    );
    await direct.query(
      `INSERT INTO public.branches (id,supplier_id,name,status,created_at,updated_at)
       VALUES ($1,$2,'Invitation Branch A','ACTIVE',now(),now()),
              ($3,$2,'Invitation Branch B','ACTIVE',now(),now())`,
      [branches[0], suppliers[0], branches[1]],
    );
    const result = await direct.query(
      "SELECT key,id FROM public.roles WHERE key IN ('SUPPLIER_OWNER','SUPPLIER_ADMIN','INVENTORY_MANAGER','BRANCH_MANAGER','PLATFORM_ADMIN')",
    );
    for (const row of result.rows) roleRows.set(row.key, row.id);
    assert(roleRows.size === 5, "required seeded roles exist");
    await direct.query(
      `INSERT INTO public.supplier_members (id,supplier_id,user_id,status,invited_by_id,created_at,updated_at)
       VALUES ($1,$2,$3,'ACTIVE',$3,now(),now()),($4,$2,$5,'ACTIVE',$3,now(),now()),
              ($6,$2,$7,'ACTIVE',$3,now(),now()),($8,$9,$10,'ACTIVE',$10,now(),now())`,
      [
        randomUUID(),
        suppliers[0],
        users[0],
        randomUUID(),
        users[1],
        randomUUID(),
        users[2],
        randomUUID(),
        suppliers[1],
        users[4],
      ],
    );
    await direct.query(
      `INSERT INTO public.supplier_member_roles (supplier_member_id,supplier_id,role_id,role_scope,assigned_by_id,assigned_at)
       SELECT member.id,member.supplier_id,role.id,'SUPPLIER',$1,now()
         FROM public.supplier_members member
         JOIN public.roles role ON role.key=CASE member.user_id WHEN $1::uuid THEN 'SUPPLIER_OWNER' WHEN $2::uuid THEN 'SUPPLIER_ADMIN' ELSE 'SUPPLIER_OWNER' END
        WHERE member.user_id=ANY($3::uuid[])`,
      [users[0], users[1], [users[0], users[1], users[4]]],
    );
    // The new branch manager has an active parent membership but no supplier-scoped role.
    await direct.query(
      `INSERT INTO public.branch_members (id,supplier_id,branch_id,user_id,role_id,role_scope,status,assigned_by_id,created_at)
       VALUES ($1,$2,$3,$4,$5,'BRANCH','ACTIVE',$6,now())`,
      [randomUUID(), suppliers[0], branches[0], users[2], roleRows.get("BRANCH_MANAGER"), users[0]],
    );
    await direct.query("COMMIT");
  } catch (error) {
    await direct.query("ROLLBACK");
    throw error;
  }

  const supplierInvite = await createInvitation(
    users[0],
    suppliers[0],
    null,
    `${users[3]}@invite-test.invalid`,
    "INVENTORY_MANAGER",
  );
  const beforeAccept = await direct.query(
    "SELECT status,token_hash FROM public.supplier_invitations WHERE id=$1::uuid",
    [supplierInvite.id],
  );
  assert(
    beforeAccept.rows[0]?.status === "PENDING" &&
      beforeAccept.rows[0]?.token_hash === supplierInvite.hash,
    "creation stores a token hash and creates no membership",
  );
  const noMembership = await direct.query(
    "SELECT 1 FROM public.supplier_members WHERE supplier_id=$1::uuid AND user_id=$2::uuid",
    [suppliers[0], users[3]],
  );
  assert(noMembership.rowCount === 0, "membership is not granted before acceptance");
  const tokenColumnAccess = await asIdentity(runtime, users[0], async (client) => {
    await expectSqlError(client, "invitation_token_hash_column_access", "42501", () =>
      client.query("SELECT token_hash FROM public.supplier_invitations WHERE id=$1::uuid", [
        supplierInvite.id,
      ]),
    );
    return true;
  });
  assert(tokenColumnAccess, "aelpg_app cannot select the token hash column");

  await asIdentity(runtime, users[1], (client) =>
    expectSqlError(client, "supplier_admin_cannot_invite_admin", "42501", () =>
      client.query(
        `SELECT public.aelpg_create_supplier_invitation($1::uuid,NULL,$2,'SUPPLIER_ADMIN',$3,$4::timestamptz,$5::bytea,$6)`,
        [
          suppliers[0],
          `${users[5]}@invite-test.invalid`,
          tokenHash(),
          new Date(Date.now() + 86400000),
          randomBytes(48),
          randomUUID(),
        ],
      ),
    ),
  );
  await asIdentity(runtime, users[2], (client) =>
    expectSqlError(client, "branch_manager_cannot_invite_supplier_scope", "42501", () =>
      client.query(
        `SELECT public.aelpg_create_supplier_invitation($1::uuid,NULL,$2,'INVENTORY_MANAGER',$3,$4::timestamptz,$5::bytea,$6)`,
        [
          suppliers[0],
          `${users[5]}@invite-test.invalid`,
          tokenHash(),
          new Date(Date.now() + 86400000),
          randomBytes(48),
          randomUUID(),
        ],
      ),
    ),
  );
  await asIdentity(runtime, users[0], (client) =>
    expectSqlError(client, "cross_tenant_invitation_creation", "42501", () =>
      client.query(
        `SELECT public.aelpg_create_supplier_invitation($1::uuid,NULL,$2,'INVENTORY_MANAGER',$3,$4::timestamptz,$5::bytea,$6)`,
        [
          suppliers[1],
          `${users[5]}@invite-test.invalid`,
          tokenHash(),
          new Date(Date.now() + 86400000),
          randomBytes(48),
          randomUUID(),
        ],
      ),
    ),
  );
  await asIdentity(runtime, users[0], (client) =>
    expectSqlError(client, "platform_role_invitation_attempt", "42501", () =>
      client.query(
        `SELECT public.aelpg_create_supplier_invitation($1::uuid,NULL,$2,'PLATFORM_ADMIN',$3,$4::timestamptz,$5::bytea,$6)`,
        [
          suppliers[0],
          `${users[5]}@invite-test.invalid`,
          tokenHash(),
          new Date(Date.now() + 86400000),
          randomBytes(48),
          randomUUID(),
        ],
      ),
    ),
  );

  const duplicate = await asIdentity(runtime, users[0], (client) =>
    expectSqlError(client, "duplicate_pending_invitation", "23505", () =>
      client.query(
        `SELECT public.aelpg_create_supplier_invitation($1::uuid,NULL,$2,'INVENTORY_MANAGER',$3,$4::timestamptz,$5::bytea,$6)`,
        [
          suppliers[0],
          `${users[3]}@invite-test.invalid`,
          tokenHash(),
          new Date(Date.now() + 86400000),
          randomBytes(48),
          randomUUID(),
        ],
      ),
    ),
  );
  assert(duplicate, "duplicate pending invitations are rejected");

  const replacementHash = tokenHash();
  const resend = await asIdentity(runtime, users[0], (client) =>
    client.query(
      "SELECT public.aelpg_resend_supplier_invitation($1::uuid,$2::uuid,$3,$4::timestamptz,$5::bytea,$6) AS changed",
      [
        suppliers[0],
        supplierInvite.id,
        replacementHash,
        new Date(Date.now() + 7 * 86400000),
        randomBytes(48),
        randomUUID(),
      ],
    ),
  );
  assert(resend.rows[0]?.changed === true, "resend replaces token material");
  const oldResolution = await runtime.query(
    "SELECT public.aelpg_resolve_supplier_invitation($1) AS result",
    [supplierInvite.hash],
  );
  const newResolution = await runtime.query(
    "SELECT public.aelpg_resolve_supplier_invitation($1) AS result",
    [replacementHash],
  );
  assert(
    oldResolution.rows[0]?.result?.status === "INVALID" &&
      newResolution.rows[0]?.result?.status === "PENDING",
    "the superseded token cannot resolve and the replacement can",
  );

  const accepted = await asIdentity(runtime, users[3], (client) =>
    client.query("SELECT public.aelpg_accept_supplier_invitation($1,$2) AS result", [
      replacementHash,
      randomUUID(),
    ]),
  );
  assert(
    accepted.rows[0]?.result?.result === "ACCEPTED",
    "a verified active invitee accepts through the transaction context",
  );
  const replay = await asIdentity(runtime, users[3], (client) =>
    client.query("SELECT public.aelpg_accept_supplier_invitation($1,$2) AS result", [
      replacementHash,
      randomUUID(),
    ]),
  );
  assert(replay.rows[0]?.result?.result === "INVALID", "acceptance is single use");

  const concurrentTarget = users[5];
  const concurrentInvite = await createInvitation(
    users[0],
    suppliers[0],
    null,
    `${concurrentTarget}@invite-test.invalid`,
    "INVENTORY_MANAGER",
  );
  const concurrent = await Promise.all(
    [0, 1].map(() =>
      asIdentity(runtime, concurrentTarget, (client) =>
        client.query("SELECT public.aelpg_accept_supplier_invitation($1,$2) AS result", [
          concurrentInvite.hash,
          randomUUID(),
        ]),
      ),
    ),
  );
  const concurrentResults = concurrent.map((row) => row.rows[0]?.result?.result).sort();
  assert(
    concurrentResults[0] === "ACCEPTED" && concurrentResults[1] === "INVALID",
    "concurrent acceptance creates one membership and consumes one token",
  );

  const transitionRace = await createInvitation(
    users[0],
    suppliers[0],
    null,
    `${users[8]}@invite-test.invalid`,
    "ACCOUNTANT",
  );
  const transitionRaceStart = performance.now();
  const [racedAcceptance, racedRevocation] = await Promise.all([
    asIdentity(runtime, users[8], (client) =>
      client.query("SELECT public.aelpg_accept_supplier_invitation($1,$2) AS result", [
        transitionRace.hash,
        randomUUID(),
      ]),
    ),
    asIdentity(runtime, users[0], (client) =>
      client.query(
        "SELECT public.aelpg_end_supplier_invitation($1::uuid,$2::uuid,'REVOKED',$3) AS changed",
        [suppliers[0], transitionRace.id, randomUUID()],
      ),
    ),
  ]);
  const transitionRaceMs = Number((performance.now() - transitionRaceStart).toFixed(2));
  const acceptResult = racedAcceptance.rows[0]?.result?.result;
  const racedRevocationChanged = racedRevocation.rows[0]?.changed;
  const transitionState = await direct.query(
    "SELECT status FROM public.supplier_invitations WHERE id=$1::uuid",
    [transitionRace.id],
  );
  const transitionEvents = await direct.query(
    "SELECT event_type FROM public.supplier_invitation_events WHERE invitation_id=$1::uuid AND event_type IN ('ACCEPTED','REVOKED')",
    [transitionRace.id],
  );
  const acceptedRace = acceptResult === "ACCEPTED" && racedRevocationChanged === false;
  const revokedRace = acceptResult === "INVALID" && racedRevocationChanged === true;
  assert(
    (acceptedRace && transitionState.rows[0]?.status === "ACCEPTED") ||
      (revokedRace && transitionState.rows[0]?.status === "REVOKED"),
    `concurrent acceptance and revocation resolve to one serialized terminal state (accept=${acceptResult ?? "missing"}, revoke=${String(racedRevocationChanged)}, status=${transitionState.rows[0]?.status ?? "missing"})`,
  );
  assert(
    transitionEvents.rows.length === 1 &&
      transitionEvents.rows[0]?.event_type === (acceptedRace ? "ACCEPTED" : "REVOKED"),
    "concurrent acceptance and revocation write one matching transition event",
  );
  const raceMemberships = await direct.query(
    "SELECT count(*)::int AS count FROM public.supplier_members WHERE supplier_id=$1::uuid AND user_id=$2::uuid AND status='ACTIVE'",
    [suppliers[0], users[8]],
  );
  assert(
    raceMemberships.rows[0]?.count === (acceptedRace ? 1 : 0),
    "a revoked race never creates membership and an accepted race creates one membership",
  );

  const branchTarget = users[6];
  const branchInvite = await createInvitation(
    users[2],
    suppliers[0],
    branches[0],
    `${branchTarget}@invite-test.invalid`,
    "BRANCH_MANAGER",
  );
  await asIdentity(runtime, users[2], (client) =>
    expectSqlError(client, "unauthorized_branch_invitation", "42501", () =>
      client.query(
        `SELECT public.aelpg_create_supplier_invitation($1::uuid,$2::uuid,$3,'BRANCH_MANAGER',$4,$5::timestamptz,$6::bytea,$7)`,
        [
          suppliers[0],
          branches[1],
          `${users[5]}@invite-test.invalid`,
          tokenHash(),
          new Date(Date.now() + 86400000),
          randomBytes(48),
          randomUUID(),
        ],
      ),
    ),
  );
  const acceptedBranch = await asIdentity(runtime, branchTarget, (client) =>
    client.query("SELECT public.aelpg_accept_supplier_invitation($1,$2) AS result", [
      branchInvite.hash,
      randomUUID(),
    ]),
  );
  assert(
    acceptedBranch.rows[0]?.result?.result === "ACCEPTED" &&
      acceptedBranch.rows[0]?.result?.branchId === branches[0],
    "branch acceptance preserves only branch role scope",
  );
  const branchRole = await direct.query(
    `SELECT role.key FROM public.supplier_member_roles member_role
     JOIN public.supplier_members member ON member.id=member_role.supplier_member_id
     JOIN public.roles role ON role.id=member_role.role_id
     WHERE member.supplier_id=$1::uuid AND member.user_id=$2::uuid`,
    [suppliers[0], branchTarget],
  );
  assert(branchRole.rowCount === 0, "branch acceptance creates no supplier-wide role");

  const expiring = await createInvitation(
    users[0],
    suppliers[0],
    null,
    `${users[6]}@expiring-test.invalid`,
    "ACCOUNTANT",
  );
  await direct.query(
    "UPDATE public.supplier_invitations SET created_at=now()-interval '8 days', expires_at=now()-interval '1 minute' WHERE id=$1::uuid",
    [expiring.id],
  );
  const expiredResult = await runtime.query(
    "SELECT public.aelpg_resolve_supplier_invitation($1) AS result",
    [expiring.hash],
  );
  assert(
    expiredResult.rows[0]?.result?.status === "EXPIRED",
    "expired invitation resolution consumes the token and updates status",
  );

  const revoked = await createInvitation(
    users[0],
    suppliers[0],
    null,
    `${users[6]}@revoked-test.invalid`,
    "ACCOUNTANT",
  );
  const revokeResult = await asIdentity(runtime, users[0], (client) =>
    client.query(
      "SELECT public.aelpg_end_supplier_invitation($1::uuid,$2::uuid,'REVOKED',$3) AS changed",
      [suppliers[0], revoked.id, randomUUID()],
    ),
  );
  assert(revokeResult.rows[0]?.changed === true, "owner can revoke a pending invitation");
  const revokedResolution = await runtime.query(
    "SELECT public.aelpg_resolve_supplier_invitation($1) AS result",
    [revoked.hash],
  );
  assert(
    revokedResolution.rows[0]?.result?.status === "INVALID",
    "revoked invitation token is unusable",
  );

  const deniedAuthority = await createInvitation(
    users[0],
    suppliers[0],
    null,
    `${users[7]}@invite-test.invalid`,
    "ACCOUNTANT",
  );
  await direct.query(
    "DELETE FROM public.supplier_member_roles WHERE supplier_id=$1::uuid AND supplier_member_id IN (SELECT id FROM public.supplier_members WHERE user_id=$2::uuid)",
    [suppliers[0], users[0]],
  );
  const afterAuthorityRevocation = await asIdentity(runtime, users[7], (client) =>
    client.query("SELECT public.aelpg_accept_supplier_invitation($1,$2) AS result", [
      deniedAuthority.hash,
      randomUUID(),
    ]),
  );
  assert(
    afterAuthorityRevocation.rows[0]?.result?.result === "INVITER_AUTHORITY_REVOKED",
    "acceptance revalidates the inviter's current authority",
  );

  const recipientNotifications = await asIdentity(runtime, users[3], (client) =>
    client.query("SELECT id,event_type FROM public.notifications ORDER BY created_at"),
  );
  assert(
    recipientNotifications.rows.some((row) => row.event_type === "STAFF_INVITATION_CREATED"),
    "invitee sees its own notification",
  );
  const otherRecipientRead = await asIdentity(runtime, users[4], (client) =>
    client.query("SELECT id FROM public.notifications WHERE recipient_user_id=$1::uuid", [
      users[3],
    ]),
  );
  assert(otherRecipientRead.rowCount === 0, "notification RLS prevents recipient crossover");
  const ownNotificationId = recipientNotifications.rows[0]?.id;
  if (ownNotificationId) {
    const markRead = await asIdentity(runtime, users[3], (client) =>
      client.query("SELECT public.aelpg_mark_notification_read($1::uuid) AS changed", [
        ownNotificationId,
      ]),
    );
    const otherMark = await asIdentity(runtime, users[4], (client) =>
      client.query("SELECT public.aelpg_mark_notification_read($1::uuid) AS changed", [
        ownNotificationId,
      ]),
    );
    assert(
      markRead.rows[0]?.changed === true && otherMark.rows[0]?.changed === null,
      "only a recipient can mark its notification as read",
    );
  }

  const eventHistory = await asIdentity(runtime, users[1], (client) =>
    client.query(
      "SELECT event_type FROM public.supplier_invitation_events WHERE supplier_id=$1::uuid",
      [suppliers[0]],
    ),
  );
  assert(
    eventHistory.rows.some((row) => row.event_type === "RESENT") &&
      eventHistory.rows.some((row) => row.event_type === "ACCEPTED"),
    "invitation history captures state transitions",
  );
  process.stdout.write(
    `PASS: local aelpg_app role, invitation scope and role restrictions, hash-only tokens, resend invalidation, duplicate/concurrent acceptance, concurrent accept/revoke (${transitionRaceMs} ms), expiry, revocation, inviter authority revalidation, branch isolation, recipient notification isolation, read authorization, and transition history.\n`,
  );
} finally {
  try {
    await direct.query(
      "DELETE FROM public.audit_logs WHERE supplier_id=ANY($1::uuid[]) OR actor_user_id=ANY($2::uuid[])",
      [suppliers, users],
    );
    await direct.query(
      "DELETE FROM public.notification_deliveries WHERE invitation_id IN (SELECT id FROM public.supplier_invitations WHERE supplier_id=ANY($1::uuid[])) OR notification_id IN (SELECT id FROM public.notifications WHERE supplier_id=ANY($1::uuid[]))",
      [suppliers],
    );
    await direct.query(
      "DELETE FROM public.supplier_invitation_events WHERE supplier_id=ANY($1::uuid[])",
      [suppliers],
    );
    await direct.query(
      "DELETE FROM public.supplier_invitations WHERE supplier_id=ANY($1::uuid[])",
      [suppliers],
    );
    await direct.query("DELETE FROM public.notifications WHERE supplier_id=ANY($1::uuid[])", [
      suppliers,
    ]);
    await direct.query("DELETE FROM public.suppliers WHERE id=ANY($1::uuid[])", [suppliers]);
    await direct.query("DELETE FROM public.profiles WHERE id=ANY($1::uuid[])", [users]);
  } finally {
    await Promise.all([direct.end(), runtime.end()]);
  }
}
