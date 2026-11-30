import dotenv from "dotenv";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { Pool } from "pg";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const directUrl = process.env.DIRECT_DATABASE_URL;
const runtimeUrl = process.env.DATABASE_URL;
if (!directUrl || !runtimeUrl) throw new Error("Both local database URLs are required.");

const direct = new Pool({
  connectionString: directUrl,
  max: 1,
  application_name: "aelpg-rls-fixtures",
});
const runtime = new Pool({
  connectionString: runtimeUrl,
  max: 1,
  statement_timeout: 1500,
  application_name: "aelpg-rls-verification",
});
const users = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const [supplierA, supplierB] = [randomUUID(), randomUUID()];
const [branchA1, branchA2, branchB1] = [randomUUID(), randomUUID(), randomUUID()];
const memberships = [randomUUID(), randomUUID(), randomUUID()];
const roleIds = new Map();

function assert(condition, message) {
  if (!condition) throw new Error(`Tenant isolation verification failed: ${message}`);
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

try {
  const runtimeRole = await runtime.query(
    "SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user",
  );
  assert(
    runtimeRole.rows[0]?.current_user === "aelpg_app",
    "application connection uses aelpg_app",
  );
  assert(runtimeRole.rows[0]?.rolsuper === false, "application role is not superuser");
  assert(runtimeRole.rows[0]?.rolbypassrls === false, "application role cannot bypass RLS");

  await direct.query("BEGIN");
  try {
    await direct.query(
      `INSERT INTO profiles
        (id,email,first_name,last_name,account_status,preferred_language,created_at,updated_at)
       VALUES
        ($1,$5,'A','Owner','ACTIVE','en',now(),now()),
        ($2,$6,'B','Admin','ACTIVE','en',now(),now()),
        ($3,$7,'Branch','Manager','ACTIVE','en',now(),now()),
        ($4,$8,'Local','Customer','ACTIVE','en',now(),now())`,
      [...users, ...users.map((id) => `${id}@tenant-test.invalid`)],
    );
    await direct.query(
      `INSERT INTO suppliers (id,name,status,application_status,created_at,updated_at)
       VALUES ($1,'Tenant isolation A','ACTIVE','APPROVED',now(),now()),
              ($2,'Tenant isolation B','ACTIVE','APPROVED',now(),now())`,
      [supplierA, supplierB],
    );
    await direct.query(
      `INSERT INTO branches (id,supplier_id,name,status,created_at,updated_at)
       VALUES ($1,$2,'A branch 1','ACTIVE',now(),now()),($3,$2,'A branch 2','ACTIVE',now(),now()),
              ($4,$5,'B branch 1','ACTIVE',now(),now())`,
      [branchA1, supplierA, branchA2, branchB1, supplierB],
    );

    const roleRows = await direct.query(
      "SELECT key,id FROM roles WHERE key IN ('CUSTOMER','PLATFORM_ADMIN','SUPPLIER_OWNER','SUPPLIER_ADMIN','BRANCH_MANAGER')",
    );
    for (const row of roleRows.rows) roleIds.set(row.key, row.id);
    assert(roleIds.size === 5, "required role fixtures exist");
    await direct.query(
      `INSERT INTO supplier_members (id,supplier_id,user_id,status,created_at,updated_at)
       VALUES ($1,$2,$3,'ACTIVE',now(),now()),($4,$5,$6,'ACTIVE',now(),now()),
              ($7,$2,$8,'ACTIVE',now(),now())`,
      [
        memberships[0],
        supplierA,
        users[0],
        memberships[1],
        supplierB,
        users[1],
        memberships[2],
        users[2],
      ],
    );
    await direct.query(
      `INSERT INTO supplier_member_roles (supplier_member_id,supplier_id,role_id,role_scope,assigned_at)
       VALUES ($1,$2,$3,'SUPPLIER',now()),($4,$5,$6,'SUPPLIER',now())`,
      [
        memberships[0],
        supplierA,
        roleIds.get("SUPPLIER_OWNER"),
        memberships[1],
        supplierB,
        roleIds.get("SUPPLIER_ADMIN"),
      ],
    );
    await direct.query(
      `INSERT INTO branch_members (id,supplier_id,branch_id,user_id,role_id,role_scope,status,created_at)
       VALUES ($1,$2,$3,$4,$5,'BRANCH','ACTIVE',now())`,
      [randomUUID(), supplierA, branchA1, users[2], roleIds.get("BRANCH_MANAGER")],
    );
    await direct.query(
      `INSERT INTO user_roles (user_id,role_id,role_scope,assigned_by_id)
       VALUES ($1,$2,'CUSTOMER',$1),($3,$2,'CUSTOMER',$3),($4,$2,'CUSTOMER',$4),($5,$2,'CUSTOMER',$5)
       ON CONFLICT DO NOTHING`,
      [users[0], roleIds.get("CUSTOMER"), users[1], users[2], users[3]],
    );
    await direct.query("COMMIT");
  } catch (error) {
    await direct.query("ROLLBACK");
    throw error;
  }

  const visibleSuppliersA = await asIdentity(runtime, users[0], async (client) =>
    (await client.query("SELECT id FROM suppliers ORDER BY id")).rows.map((row) => row.id),
  );
  assert(
    visibleSuppliersA.length === 1 && visibleSuppliersA[0] === supplierA,
    "supplier A cannot read supplier B",
  );
  const visibleSuppliersB = await asIdentity(runtime, users[1], async (client) =>
    (await client.query("SELECT id FROM suppliers ORDER BY id")).rows.map((row) => row.id),
  );
  assert(
    visibleSuppliersB.length === 1 && visibleSuppliersB[0] === supplierB,
    "supplier B cannot read supplier A",
  );

  const visibleBranches = await asIdentity(runtime, users[2], async (client) =>
    (await client.query("SELECT id FROM branches ORDER BY id")).rows.map((row) => row.id),
  );
  assert(
    visibleBranches.length === 1 && visibleBranches[0] === branchA1,
    "branch manager cannot read another branch",
  );
  await direct.query("UPDATE branches SET status='SUSPENDED' WHERE id=$1", [branchA1]);
  const suspendedBranchRows = await asIdentity(
    runtime,
    users[2],
    async (client) => (await client.query("SELECT id FROM branches")).rows,
  );
  assert(suspendedBranchRows.length === 0, "branch suspension immediately removes branch access");
  await direct.query("UPDATE branches SET status='ACTIVE' WHERE id=$1", [branchA1]);

  await direct.query(
    "UPDATE supplier_members SET status='REVOKED', revoked_at=now(), updated_at=now() WHERE supplier_id=$1 AND user_id=$2",
    [supplierA, users[2]],
  );
  const afterParentMembershipRevocation = await asIdentity(
    runtime,
    users[2],
    async (client) => (await client.query("SELECT id FROM branches")).rows,
  );
  assert(
    afterParentMembershipRevocation.length === 0,
    "supplier membership revocation removes branch access",
  );
  await direct.query(
    "UPDATE supplier_members SET status='ACTIVE', revoked_at=NULL, updated_at=now() WHERE supplier_id=$1 AND user_id=$2",
    [supplierA, users[2]],
  );

  await direct.query("UPDATE suppliers SET status='SUSPENDED' WHERE id=$1", [supplierA]);
  const suspendedSupplierRows = await asIdentity(
    runtime,
    users[0],
    async (client) => (await client.query("SELECT id FROM suppliers")).rows,
  );
  assert(
    suspendedSupplierRows.length === 0,
    "supplier suspension immediately removes member access",
  );
  await direct.query("UPDATE suppliers SET status='ACTIVE' WHERE id=$1", [supplierA]);

  const ownProfile = await asIdentity(
    runtime,
    users[3],
    async (client) =>
      (await client.query("SELECT id FROM profiles WHERE id = $1", [users[3]])).rows,
  );
  const otherProfile = await asIdentity(
    runtime,
    users[3],
    async (client) =>
      (await client.query("SELECT id FROM profiles WHERE id = $1", [users[0]])).rows,
  );
  assert(
    ownProfile.length === 1 && otherProfile.length === 0,
    "customer can read only their own profile",
  );

  await direct.query(
    "UPDATE supplier_members SET status='REVOKED', revoked_at=now(), updated_at=now() WHERE supplier_id=$1 AND user_id=$2",
    [supplierA, users[0]],
  );
  const afterMembershipRevocation = await asIdentity(
    runtime,
    users[0],
    async (client) => (await client.query("SELECT id FROM suppliers")).rows,
  );
  assert(
    afterMembershipRevocation.length === 0,
    "revoked supplier membership loses access immediately",
  );

  await asIdentity(runtime, users[3], async (client) => {
    await client.query("SAVEPOINT privilege_test");
    let insertDenied = false;
    let insertFailureCode = "no-error";
    let insertFailureName = "";
    let insertFailureMessage = "";
    try {
      await client.query(
        "INSERT INTO user_roles (user_id,role_id,role_scope) VALUES ($1,$2,'PLATFORM')",
        [users[3], roleIds.get("PLATFORM_ADMIN")],
      );
    } catch (error) {
      insertFailureCode = error.code ?? "unknown";
      insertFailureName = error?.name ?? typeof error;
      insertFailureMessage = String(error?.message ?? error);
      insertDenied = error.code === "42501";
      await client.query("ROLLBACK TO SAVEPOINT privilege_test");
    }
    assert(
      insertDenied,
      `runtime role cannot write role assignments directly (SQLSTATE ${insertFailureCode}; ${insertFailureName}: ${insertFailureMessage})`,
    );

    await client.query("SAVEPOINT status_update_test");
    let statusUpdateDenied = false;
    try {
      await client.query("UPDATE profiles SET account_status='SUSPENDED' WHERE id=$1", [users[3]]);
    } catch (error) {
      statusUpdateDenied = error.code === "42501";
      await client.query("ROLLBACK TO SAVEPOINT status_update_test");
    }
    assert(statusUpdateDenied, "runtime role cannot change account status through profile updates");

    await client.query("SAVEPOINT audit_write_test");
    let auditWriteDenied = false;
    try {
      await client.query(
        "INSERT INTO audit_logs (actor_user_id,action,resource_type,outcome) VALUES ($1,'forged.event','profile','success')",
        [users[3]],
      );
    } catch (error) {
      auditWriteDenied = error.code === "42501";
      await client.query("ROLLBACK TO SAVEPOINT audit_write_test");
    }
    assert(auditWriteDenied, "runtime role cannot fabricate audit rows directly");

    await client.query("SAVEPOINT self_role_test");
    let selfRoleDenied = false;
    try {
      await client.query("SELECT public.aelpg_assign_user_role($1::uuid, 'PLATFORM_ADMIN', $2)", [
        users[3],
        randomUUID(),
      ]);
    } catch (error) {
      selfRoleDenied = error.code === "42501";
      await client.query("ROLLBACK TO SAVEPOINT self_role_test");
    }
    assert(selfRoleDenied, "a customer cannot self-assign a platform role");
  });

  await asIdentity(runtime, users[2], async (client) => {
    await client.query("SAVEPOINT cross_branch_test");
    let crossBranchDenied = false;
    try {
      await client.query(
        "SELECT public.aelpg_assign_branch_member($1::uuid,$2::uuid,$3::uuid,'BRANCH_MANAGER',$4)",
        [users[3], supplierA, branchA2, randomUUID()],
      );
    } catch (error) {
      crossBranchDenied = error.code === "42501";
      await client.query("ROLLBACK TO SAVEPOINT cross_branch_test");
    }
    assert(crossBranchDenied, "branch manager cannot assign a member to an unrelated branch");
  });

  const denialRecorded = await asIdentity(
    runtime,
    users[3],
    async (client) =>
      (
        await client.query(
          "SELECT public.aelpg_record_authz_denial('authorization.operation_denied','user.role_assigned',$1,NULL) AS recorded",
          [randomUUID()],
        )
      ).rows[0]?.recorded,
  );
  assert(
    denialRecorded === true,
    "runtime role can append only the constrained denial audit event",
  );

  const constraintClient = await direct.connect();
  let crossTenantConstraint = false;
  try {
    await constraintClient.query("BEGIN");
    await constraintClient.query("SAVEPOINT constraint_test");
    await constraintClient.query(
      `INSERT INTO branch_members (id,supplier_id,branch_id,user_id,role_id,role_scope,status,created_at)
       VALUES ($1,$2,$3,$4,$5,'BRANCH','ACTIVE',now())`,
      [randomUUID(), supplierB, branchA1, users[3], roleIds.get("BRANCH_MANAGER")],
    );
  } catch (error) {
    crossTenantConstraint = error.code === "23503";
    await constraintClient.query("ROLLBACK TO SAVEPOINT constraint_test");
  } finally {
    await constraintClient.query("ROLLBACK");
    constraintClient.release();
  }
  assert(
    crossTenantConstraint,
    "composite branch foreign key rejects a cross-tenant branch relationship",
  );

  const duplicateClient = await direct.connect();
  let duplicateMembershipConstraint = false;
  try {
    await duplicateClient.query("BEGIN");
    await duplicateClient.query("SAVEPOINT duplicate_membership_test");
    await duplicateClient.query(
      "INSERT INTO supplier_members (id,supplier_id,user_id,status,created_at,updated_at) VALUES ($1,$2,$3,'ACTIVE',now(),now())",
      [randomUUID(), supplierA, users[0]],
    );
  } catch (error) {
    duplicateMembershipConstraint = error.code === "23505";
    await duplicateClient.query("ROLLBACK TO SAVEPOINT duplicate_membership_test");
  } finally {
    await duplicateClient.query("ROLLBACK");
    duplicateClient.release();
  }
  assert(duplicateMembershipConstraint, "unique supplier membership constraint rejects duplicates");

  process.stdout.write(
    "PASS: runtime role is least privilege; supplier, branch, profile, and relationship isolation hold.\n",
  );
} finally {
  await direct.query("DELETE FROM audit_logs WHERE actor_user_id = ANY($1::uuid[])", [users]);
  await direct.query("DELETE FROM profiles WHERE id = ANY($1::uuid[])", [users]);
  await direct.query("DELETE FROM suppliers WHERE id = ANY($1::uuid[])", [[supplierA, supplierB]]);
  await Promise.all([direct.end(), runtime.end()]);
}
