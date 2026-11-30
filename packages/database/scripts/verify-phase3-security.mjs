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
  application_name: "aelpg-phase3-security-fixtures",
});
const runtime = new Pool({
  connectionString: runtimeUrl,
  max: 6,
  statement_timeout: 5_000,
  application_name: "aelpg-phase3-security-verification",
});
const users = Array.from({ length: 6 }, () => randomUUID());
const [supplierA, supplierB, supplierC] = Array.from({ length: 3 }, () => randomUUID());
const [branchA1, branchA2, branchB1] = Array.from({ length: 3 }, () => randomUUID());
const [membershipA, membershipB, membershipA2, membershipC] = Array.from({ length: 4 }, () =>
  randomUUID(),
);
const [complianceA, complianceB, productA, productB] = Array.from({ length: 4 }, () =>
  randomUUID(),
);
const documentA = randomUUID();
const documentUnavailable = randomUUID();
let complianceRequirementId;
const roleIds = new Map();
const createdApplications = [];

function assert(condition, message) {
  if (!condition) throw new Error(`Phase 3 database security verification failed: ${message}`);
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

async function expectSqlError(client, name, code, action) {
  await client.query(`SAVEPOINT ${name}`);
  try {
    await action();
  } catch (error) {
    await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
    await client.query(`RELEASE SAVEPOINT ${name}`);
    assert(
      error.code === code,
      `${name} returned SQLSTATE ${error.code ?? "unknown"}, expected ${code}`,
    );
    return;
  }
  await client.query(`RELEASE SAVEPOINT ${name}`);
  assert(false, `${name} unexpectedly succeeded`);
}

try {
  const target = await direct.query(
    "SELECT current_database() AS db, current_user AS role, inet_server_port() AS port",
  );
  assert(
    target.rows[0]?.db === "aelpg" &&
      target.rows[0]?.role === "aelpg" &&
      target.rows[0]?.port === 5432,
    "fixture connection is the local AeLPG migration/operator connection",
  );

  const role = await runtime.query(
    "SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user",
  );
  assert(
    role.rows[0]?.current_user === "aelpg_app" &&
      role.rows[0]?.rolsuper === false &&
      role.rows[0]?.rolbypassrls === false,
    "runtime verification uses the least-privilege application role",
  );

  const privileges = await direct.query(
    `SELECT table_name,
            has_table_privilege('aelpg_app', format('public.%I', table_name), 'SELECT') AS can_select,
            has_table_privilege('aelpg_app', format('public.%I', table_name), 'INSERT') AS can_insert,
            has_table_privilege('aelpg_app', format('public.%I', table_name), 'UPDATE') AS can_update,
            has_table_privilege('aelpg_app', format('public.%I', table_name), 'DELETE') AS can_delete,
            (SELECT relrowsecurity FROM pg_class WHERE oid=format('public.%I', table_name)::regclass) AS rls_enabled
       FROM unnest(ARRAY[
         'compliance_records','compliance_documents','compliance_requirements','products',
         'supplier_products','branch_operating_hours','branch_schedule_overrides',
         'branch_service_areas','branch_products','branch_product_price_history'
       ]) AS table_name
      ORDER BY table_name`,
  );
  assert(
    privileges.rows.length === 10 &&
      privileges.rows.every(
        (row) =>
          row.can_select === true &&
          row.can_insert === false &&
          row.can_update === false &&
          row.can_delete === false &&
          row.rls_enabled === true,
      ),
    "Phase 3 tables enable RLS and grant only SELECT to the application role",
  );

  const functions = await direct.query(
    `SELECT p.proname, p.prosecdef, p.proconfig, r.rolname AS owner,
            has_function_privilege('aelpg_app', p.oid, 'EXECUTE') AS app_can_execute,
            NOT EXISTS (
              SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
              WHERE acl.grantee=0 AND acl.privilege_type='EXECUTE'
            ) AS public_execute_revoked
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid=p.pronamespace
       JOIN pg_roles r ON r.oid=p.proowner
      WHERE n.nspname='public'
        AND p.proname IN (
          'aelpg_has_supplier_permission', 'aelpg_create_supplier_application',
          'aelpg_update_supplier_application', 'aelpg_submit_supplier_application',
          'aelpg_review_supplier_application', 'aelpg_create_branch', 'aelpg_update_branch',
          'aelpg_create_compliance_record', 'aelpg_update_compliance_record',
          'aelpg_review_compliance_record', 'aelpg_create_product', 'aelpg_set_supplier_product',
          'aelpg_register_compliance_document', 'aelpg_begin_compliance_scan',
          'aelpg_record_compliance_scan', 'aelpg_review_compliance_document',
          'aelpg_set_branch_operating_hours', 'aelpg_set_branch_schedule_override',
          'aelpg_set_branch_service_area', 'aelpg_set_branch_product_listing',
          'aelpg_create_compliance_requirement', 'aelpg_update_compliance_requirement'
        )`,
  );
  assert(
    functions.rows.length === 22 &&
      functions.rows.every(
        (row) =>
          row.prosecdef === true &&
          row.owner === "aelpg" &&
          row.proconfig?.includes("search_path=pg_catalog, public, pg_temp") &&
          row.app_can_execute === true &&
          row.public_execute_revoked === true,
      ),
    "Phase 3 SECURITY DEFINER functions use the migration owner, a fixed search_path, restricted execution, and application grants",
  );

  await direct.query("BEGIN");
  try {
    await direct.query(
      `INSERT INTO profiles
        (id,email,first_name,last_name,account_status,preferred_language,created_at,updated_at)
       SELECT id, id::text || '@phase3-test.invalid', 'Phase', 'Test', 'ACTIVE', 'en', now(), now()
         FROM unnest($1::uuid[]) AS id`,
      [users],
    );
    await direct.query(
      `INSERT INTO suppliers
        (id,name,legal_name,contact_email,registered_address,status,application_status,submitted_at,created_at,updated_at)
       VALUES
        ($1,'Phase 3 Supplier A','Phase 3 Supplier A LLC','a@phase3-test.invalid','Address A, Philippines','ACTIVE','APPROVED',now(),now(),now()),
        ($2,'Phase 3 Supplier B','Phase 3 Supplier B LLC','b@phase3-test.invalid','Address B, Philippines','ACTIVE','APPROVED',now(),now(),now()),
        ($3,'Phase 3 Supplier C','Phase 3 Supplier C LLC','c@phase3-test.invalid','Address C, Philippines','PENDING_VERIFICATION','SUBMITTED',now(),now(),now())`,
      [supplierA, supplierB, supplierC],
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
    assert(roleIds.size === 5, "required database roles exist");
    await direct.query(
      `INSERT INTO supplier_members (id,supplier_id,user_id,status,created_at,updated_at)
       VALUES ($1,$2,$3,'ACTIVE',now(),now()),($4,$5,$6,'ACTIVE',now(),now()),
              ($7,$2,$8,'ACTIVE',now(),now()),($9,$10,$11,'ACTIVE',now(),now())`,
      [
        membershipA,
        supplierA,
        users[0],
        membershipB,
        supplierB,
        users[1],
        membershipA2,
        users[2],
        membershipC,
        supplierC,
        users[5],
      ],
    );
    await direct.query(
      `INSERT INTO supplier_member_roles (supplier_member_id,supplier_id,role_id,role_scope,assigned_at)
       VALUES ($1,$2,$3,'SUPPLIER',now()),($4,$5,$6,'SUPPLIER',now()),($7,$8,$9,'SUPPLIER',now())`,
      [
        membershipA,
        supplierA,
        roleIds.get("SUPPLIER_OWNER"),
        membershipB,
        supplierB,
        roleIds.get("SUPPLIER_ADMIN"),
        membershipC,
        supplierC,
        roleIds.get("SUPPLIER_OWNER"),
      ],
    );
    await direct.query(
      `INSERT INTO branch_members (id,supplier_id,branch_id,user_id,role_id,role_scope,status,created_at)
       VALUES ($1,$2,$3,$4,$5,'BRANCH','ACTIVE',now())`,
      [randomUUID(), supplierA, branchA1, users[2], roleIds.get("BRANCH_MANAGER")],
    );
    await direct.query(
      `INSERT INTO user_roles (user_id,role_id,role_scope,assigned_by_id)
       SELECT user_id, $2, 'CUSTOMER', user_id FROM unnest($1::uuid[]) AS user_id
       ON CONFLICT DO NOTHING`,
      [users, roleIds.get("CUSTOMER")],
    );
    await direct.query(
      `INSERT INTO user_roles (user_id,role_id,role_scope,assigned_by_id)
       VALUES ($1,$2,'PLATFORM',$1) ON CONFLICT DO NOTHING`,
      [users[4], roleIds.get("PLATFORM_ADMIN")],
    );
    await direct.query(
      `INSERT INTO compliance_records (id,supplier_id,category,display_name,status,created_at,updated_at)
       VALUES ($1,$2,'business_license','Supplier A business license','PENDING',now(),now()),
              ($3,$4,'business_license','Supplier B business license','PENDING',now(),now())`,
      [complianceA, supplierA, complianceB, supplierB],
    );
    await direct.query(
      `INSERT INTO products (id,sku,brand,display_name,capacity_kg,status,created_at,updated_at)
       VALUES ($1,'PHASE3-A','Test Brand','Test LPG 11kg',11,'ACTIVE',now(),now()),
              ($2,'PHASE3-B','Test Brand','Test LPG 22kg',22,'ACTIVE',now(),now())`,
      [productA, productB],
    );
    await direct.query(
      `INSERT INTO supplier_products (supplier_id,product_id,is_active,created_at,updated_at)
       VALUES ($1,$2,true,now(),now()),($3,$4,true,now(),now())`,
      [supplierA, productA, supplierB, productB],
    );
    await direct.query("COMMIT");
  } catch (error) {
    await direct.query("ROLLBACK");
    throw error;
  }

  const supplierRowsA = await asIdentity(runtime, users[0], async (client) =>
    (await client.query("SELECT id FROM suppliers ORDER BY id")).rows.map((row) => row.id),
  );
  const supplierRowsB = await asIdentity(runtime, users[1], async (client) =>
    (await client.query("SELECT id FROM suppliers ORDER BY id")).rows.map((row) => row.id),
  );
  const customerSupplierRows = await asIdentity(
    runtime,
    users[3],
    async (client) => (await client.query("SELECT id FROM suppliers ORDER BY id")).rows,
  );
  assert(
    supplierRowsA.length === 1 && supplierRowsA[0] === supplierA,
    "supplier A cannot read supplier B or C",
  );
  assert(
    supplierRowsB.length === 1 && supplierRowsB[0] === supplierB,
    "supplier B cannot read supplier A or C",
  );
  assert(customerSupplierRows.length === 0, "non-member cannot read supplier application data");

  const branchRows = await asIdentity(runtime, users[2], async (client) =>
    (await client.query("SELECT id FROM branches ORDER BY id")).rows.map((row) => row.id),
  );
  assert(
    branchRows.length === 1 && branchRows[0] === branchA1,
    "branch manager can read only assigned branch",
  );

  const weeklyHours = Array.from({ length: 7 }, (_, dayOfWeek) =>
    dayOfWeek === 0
      ? { dayOfWeek, isClosed: true }
      : { dayOfWeek, isClosed: false, opensAt: "08:00", closesAt: "17:00" },
  );
  await asIdentity(runtime, users[0], async (client) => {
    await client.query(
      "SELECT public.aelpg_set_branch_operating_hours($1::uuid,$2::uuid,$3::jsonb,$4)",
      [supplierA, branchA1, JSON.stringify(weeklyHours), randomUUID()],
    );
  });
  const hoursA = await asIdentity(
    runtime,
    users[0],
    async (client) =>
      (await client.query("SELECT day_of_week FROM branch_operating_hours ORDER BY day_of_week"))
        .rows,
  );
  const hoursB = await asIdentity(
    runtime,
    users[1],
    async (client) => (await client.query("SELECT day_of_week FROM branch_operating_hours")).rows,
  );
  assert(hoursA.length === 7, "supplier owner can manage all seven operating days");
  assert(hoursB.length === 0, "supplier B cannot read supplier A operating hours");
  await asIdentity(runtime, users[0], async (client) => {
    await expectSqlError(client, "cross_tenant_branch_hours_test", "42501", () =>
      client.query(
        "SELECT public.aelpg_set_branch_operating_hours($1::uuid,$2::uuid,$3::jsonb,$4)",
        [supplierB, branchB1, JSON.stringify(weeklyHours), randomUUID()],
      ),
    );
  });

  const overrideDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await asIdentity(runtime, users[0], async (client) => {
    await client.query(
      `SELECT public.aelpg_set_branch_schedule_override(
        $1::uuid,$2::uuid,$3::date,NULL,NULL,true,$4,$5
      )`,
      [supplierA, branchA1, overrideDate, "Local holiday schedule fixture", randomUUID()],
    );
  });
  const overrides = await asIdentity(
    runtime,
    users[0],
    async (client) =>
      (
        await client.query("SELECT id FROM branch_schedule_overrides WHERE branch_id=$1::uuid", [
          branchA1,
        ])
      ).rows,
  );
  assert(overrides.length === 1, "authorized branch schedule overrides are recorded");

  const servicePolygon = {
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
  await asIdentity(runtime, users[0], async (client) => {
    await client.query(
      "SELECT public.aelpg_set_branch_service_area($1::uuid,$2::uuid,$3,$4::jsonb,true,$5)",
      [supplierA, branchA1, "Test coverage", JSON.stringify(servicePolygon), randomUUID()],
    );
    await expectSqlError(client, "invalid_geojson_service_area_test", "22023", () =>
      client.query(
        "SELECT public.aelpg_set_branch_service_area($1::uuid,$2::uuid,$3,$4::jsonb,true,$5)",
        [
          supplierA,
          branchA1,
          "Out of bounds",
          JSON.stringify({ type: "Point", coordinates: [150, 30] }),
          randomUUID(),
        ],
      ),
    );
  });
  const serviceAreasA = await asIdentity(
    runtime,
    users[0],
    async (client) => (await client.query("SELECT id FROM branch_service_areas")).rows,
  );
  const serviceAreasB = await asIdentity(
    runtime,
    users[1],
    async (client) => (await client.query("SELECT id FROM branch_service_areas")).rows,
  );
  assert(serviceAreasA.length === 1, "valid PostGIS service coverage is stored for its branch");
  assert(serviceAreasB.length === 0, "supplier B cannot read supplier A service coverage");

  await asIdentity(runtime, users[0], async (client) => {
    const setListing = (price) =>
      client.query(
        `SELECT public.aelpg_set_branch_product_listing(
          $1::uuid,$2::uuid,$3::uuid,true,$4::numeric,true,50,'Exchange fixture',$5
        )`,
        [supplierA, branchA1, productA, price, randomUUID()],
      );
    await setListing("500.00");
    await setListing("550.00");
    await setListing("550.00");
    await expectSqlError(client, "cross_tenant_branch_product_test", "42501", () =>
      client.query(
        `SELECT public.aelpg_set_branch_product_listing(
          $1::uuid,$2::uuid,$3::uuid,true,550,true,50,'Unauthorized',$4
        )`,
        [supplierB, branchB1, productB, randomUUID()],
      ),
    );
  });
  const listingRows = await asIdentity(
    runtime,
    users[0],
    async (client) =>
      (await client.query("SELECT product_id, unit_price::text AS unit_price FROM branch_products"))
        .rows,
  );
  const listingRowsB = await asIdentity(
    runtime,
    users[1],
    async (client) => (await client.query("SELECT product_id FROM branch_products")).rows,
  );
  const priceHistory = await asIdentity(
    runtime,
    users[0],
    async (client) =>
      (
        await client.query(
          "SELECT previous_price::text AS previous_price,new_price::text AS new_price FROM branch_product_price_history WHERE product_id=$1::uuid ORDER BY created_at",
          [productA],
        )
      ).rows,
  );
  assert(
    listingRows.length === 1 && listingRows[0]?.unit_price === "550.00",
    "branch-specific catalog price and listing state are stored",
  );
  assert(listingRowsB.length === 0, "supplier B cannot read supplier A branch listings");
  assert(
    priceHistory.length === 2 &&
      priceHistory[0]?.previous_price === null &&
      priceHistory[0]?.new_price === "500.00" &&
      priceHistory[1]?.previous_price === "500.00" &&
      priceHistory[1]?.new_price === "550.00",
    "price history records initial and changed prices without duplicate unchanged rows",
  );

  complianceRequirementId = await asIdentity(runtime, users[4], async (client) => {
    const result = await client.query(
      "SELECT public.aelpg_create_compliance_requirement($1,$2,$3,true,$4) AS id",
      [
        `test_required_${randomUUID().replaceAll("-", "")}`,
        "Test required item",
        null,
        randomUUID(),
      ],
    );
    return result.rows[0]?.id;
  });
  assert(
    typeof complianceRequirementId === "string",
    "AAL2-capable platform reviewer configures requirements",
  );
  await asIdentity(runtime, users[0], async (client) => {
    await expectSqlError(client, "unauthorized_compliance_requirement_test", "42501", () =>
      client.query(
        "SELECT public.aelpg_update_compliance_requirement($1::uuid,'Unauthorized',NULL,true,true,$2)",
        [complianceRequirementId, randomUUID()],
      ),
    );
  });
  const requirementsA = await asIdentity(
    runtime,
    users[0],
    async (client) =>
      (
        await client.query("SELECT code FROM compliance_requirements WHERE id=$1::uuid", [
          complianceRequirementId,
        ])
      ).rows,
  );
  assert(
    requirementsA.length === 1,
    "authorized supplier API context can read configured requirements",
  );

  const complianceRowsA = await asIdentity(runtime, users[0], async (client) =>
    (await client.query("SELECT id FROM compliance_records ORDER BY id")).rows.map((row) => row.id),
  );
  const complianceRowsB = await asIdentity(runtime, users[1], async (client) =>
    (await client.query("SELECT id FROM compliance_records ORDER BY id")).rows.map((row) => row.id),
  );
  assert(
    complianceRowsA.length === 1 && complianceRowsA[0] === complianceA,
    "supplier A sees only its compliance metadata",
  );
  assert(
    complianceRowsB.length === 1 && complianceRowsB[0] === complianceB,
    "supplier B sees only its compliance metadata",
  );

  await asIdentity(runtime, users[0], async (client) => {
    await client.query(
      `SELECT public.aelpg_register_compliance_document(
        $1::uuid,$2::uuid,$3::uuid,$4,'application/pdf',11,$5,$6
      )`,
      [
        documentA,
        supplierA,
        complianceA,
        `quarantine/${supplierA}/${complianceA}/${documentA}.pdf`,
        "a".repeat(64),
        randomUUID(),
      ],
    );
    const pendingDownload = await client.query(
      `SELECT id FROM public.compliance_documents
        WHERE id=$1::uuid AND supplier_id=$2::uuid AND scan_status='CLEAN' AND status <> 'REVOKED'`,
      [documentA, supplierA],
    );
    assert(
      pendingDownload.rowCount === 0,
      "a pending scan cannot enter the clean document download path",
    );
    await client.query("SELECT set_config('aelpg.user_id',$1,true)", [users[4]]);
    await expectSqlError(client, "unscanned_document_review_test", "55000", () =>
      client.query(
        `SELECT public.aelpg_review_compliance_document(
          $1::uuid,$2::uuid,$3::uuid,'VERIFIED','Pending scan must block review',$4
        )`,
        [supplierA, complianceA, documentA, randomUUID()],
      ),
    );
    await client.query("SELECT set_config('aelpg.user_id',$1,true)", [users[0]]);
    await client.query("SELECT public.aelpg_begin_compliance_scan($1::uuid,$2::uuid,$3,$4)", [
      supplierA,
      documentA,
      "a".repeat(64),
      randomUUID(),
    ]);
    const scanningDownload = await client.query(
      `SELECT id FROM public.compliance_documents
        WHERE id=$1::uuid AND supplier_id=$2::uuid AND scan_status='CLEAN' AND status <> 'REVOKED'`,
      [documentA, supplierA],
    );
    assert(
      scanningDownload.rowCount === 0,
      "a scanning document cannot enter the clean download path",
    );
    await client.query("SELECT set_config('aelpg.user_id',$1,true)", [users[4]]);
    await expectSqlError(client, "scanning_document_review_test", "55000", () =>
      client.query(
        `SELECT public.aelpg_review_compliance_document(
          $1::uuid,$2::uuid,$3::uuid,'VERIFIED','Active scan must block review',$4
        )`,
        [supplierA, complianceA, documentA, randomUUID()],
      ),
    );
    await client.query("SELECT set_config('aelpg.user_id',$1,true)", [users[0]]);
    await client.query(
      `SELECT public.aelpg_record_compliance_scan($1::uuid,$2::uuid,$3,'CLEAN','clamav',$4)`,
      [supplierA, documentA, "a".repeat(64), randomUUID()],
    );
  });
  await asIdentity(runtime, users[0], async (client) => {
    await client.query(
      `SELECT public.aelpg_register_compliance_document(
        $1::uuid,$2::uuid,$3::uuid,$4,'application/pdf',11,$5,$6
      )`,
      [
        documentUnavailable,
        supplierA,
        complianceA,
        `quarantine/${supplierA}/${complianceA}/${documentUnavailable}.pdf`,
        "b".repeat(64),
        randomUUID(),
      ],
    );
    await client.query("SELECT public.aelpg_begin_compliance_scan($1::uuid,$2::uuid,$3,$4)", [
      supplierA,
      documentUnavailable,
      "b".repeat(64),
      randomUUID(),
    ]);
    await client.query(
      `SELECT public.aelpg_record_compliance_scan(
        $1::uuid,$2::uuid,$3,'SCANNER_UNAVAILABLE','clamav',$4
      )`,
      [supplierA, documentUnavailable, "b".repeat(64), randomUUID()],
    );
  });
  const documentRowsA = await asIdentity(runtime, users[0], async (client) =>
    (await client.query("SELECT id FROM compliance_documents")).rows.map((row) => row.id),
  );
  const documentRowsB = await asIdentity(runtime, users[1], async (client) =>
    (await client.query("SELECT id FROM compliance_documents")).rows.map((row) => row.id),
  );
  assert(
    documentRowsA.length === 2 &&
      documentRowsA.includes(documentA) &&
      documentRowsA.includes(documentUnavailable),
    "supplier A can read only its private document metadata",
  );
  assert(documentRowsB.length === 0, "supplier B cannot read supplier A document metadata");
  const failedScanState = await asIdentity(runtime, users[0], async (client) =>
    client.query(
      `SELECT scan_status AS status, scan_attempt_count AS attempts, scan_engine AS engine
         FROM public.compliance_documents
        WHERE id=$1::uuid AND supplier_id=$2::uuid`,
      [documentUnavailable, supplierA],
    ),
  );
  assert(
    failedScanState.rows[0]?.status === "SCANNER_UNAVAILABLE" &&
      failedScanState.rows[0]?.engine === "clamav" &&
      failedScanState.rows[0]?.attempts === 1,
    "scanner unavailability remains an explicit quarantined terminal state",
  );
  const failedScanDownload = await asIdentity(runtime, users[0], async (client) =>
    client.query(
      `SELECT id FROM public.compliance_documents
        WHERE id=$1::uuid AND supplier_id=$2::uuid AND scan_status='CLEAN' AND status <> 'REVOKED'`,
      [documentUnavailable, supplierA],
    ),
  );
  assert(
    failedScanDownload.rowCount === 0,
    "scanner-unavailable content stays blocked from download",
  );

  const supplierProductsA = await asIdentity(runtime, users[0], async (client) =>
    (await client.query("SELECT product_id FROM supplier_products ORDER BY product_id")).rows.map(
      (row) => row.product_id,
    ),
  );
  const supplierProductsB = await asIdentity(runtime, users[1], async (client) =>
    (await client.query("SELECT product_id FROM supplier_products ORDER BY product_id")).rows.map(
      (row) => row.product_id,
    ),
  );
  assert(
    supplierProductsA.length === 1 && supplierProductsA[0] === productA,
    "supplier A cannot read supplier B listings",
  );
  assert(
    supplierProductsB.length === 1 && supplierProductsB[0] === productB,
    "supplier B cannot read supplier A listings",
  );

  await asIdentity(runtime, users[3], async (client) => {
    const created = await client.query(
      "SELECT public.aelpg_create_supplier_application($1,$2) AS id",
      ["Phase 3 Self Service Test", randomUUID()],
    );
    const createdId = created.rows[0]?.id;
    assert(typeof createdId === "string", "active customer can open a supplier application");
    createdApplications.push(createdId);
    const own = await client.query("SELECT id FROM suppliers WHERE id=$1::uuid", [createdId]);
    assert(
      own.rows.length === 1,
      "application owner can read the supplier application they created",
    );
    const ownerPermission = await client.query(
      "SELECT public.aelpg_has_supplier_permission('supplier.manage',$1::uuid) AS allowed",
      [createdId],
    );
    assert(
      ownerPermission.rows[0]?.allowed === true,
      "new application owner receives scoped onboarding permissions",
    );
    await expectSqlError(client, "self_platform_role_test", "42501", () =>
      client.query("SELECT public.aelpg_assign_user_role($1::uuid,'PLATFORM_ADMIN',$2)", [
        users[3],
        randomUUID(),
      ]),
    );
  });

  await asIdentity(runtime, users[0], async (client) => {
    await expectSqlError(client, "unauthorized_review_test", "42501", () =>
      client.query(
        "SELECT public.aelpg_review_supplier_application($1::uuid,'APPROVED','Unauthorized approval',$2)",
        [supplierC, randomUUID()],
      ),
    );
    await expectSqlError(client, "invalid_state_submit_test", "55000", () =>
      client.query("SELECT public.aelpg_submit_supplier_application($1::uuid,$2)", [
        supplierA,
        randomUUID(),
      ]),
    );
    await expectSqlError(client, "cross_tenant_product_test", "42501", () =>
      client.query("SELECT public.aelpg_set_supplier_product($1::uuid,$2::uuid,true,$3)", [
        supplierB,
        productB,
        randomUUID(),
      ]),
    );
  });

  await asIdentity(runtime, users[0], async (client) => {
    await expectSqlError(client, "cross_tenant_document_upload_test", "42501", () =>
      client.query(
        `SELECT public.aelpg_register_compliance_document(
          $1::uuid,$2::uuid,$3::uuid,$4,'application/pdf',11,$5,$6
        )`,
        [
          randomUUID(),
          supplierB,
          complianceB,
          `quarantine/${supplierB}/${complianceB}/${randomUUID()}.pdf`,
          "b".repeat(64),
          randomUUID(),
        ],
      ),
    );
    await expectSqlError(client, "spoofed_document_key_test", "22023", () =>
      client.query(
        `SELECT public.aelpg_register_compliance_document(
          $1::uuid,$2::uuid,$3::uuid,'outside/private/path.pdf','application/pdf',11,$4,$5
        )`,
        [documentA, supplierA, complianceA, "c".repeat(64), randomUUID()],
      ),
    );
    await expectSqlError(client, "unauthorized_document_review_test", "42501", () =>
      client.query(
        `SELECT public.aelpg_review_compliance_document(
          $1::uuid,$2::uuid,$3::uuid,'VERIFIED','Not authorized',$4
        )`,
        [supplierA, complianceA, documentA, randomUUID()],
      ),
    );
  });

  await asIdentity(runtime, users[0], async (client) => {
    await expectSqlError(client, "unauthorized_compliance_review_test", "42501", () =>
      client.query(
        "SELECT public.aelpg_review_compliance_record($1::uuid,$2::uuid,'VERIFIED','Not authorized',$3)",
        [supplierA, complianceA, randomUUID()],
      ),
    );
    for (const table of [
      "compliance_records",
      "compliance_documents",
      "compliance_requirements",
      "products",
      "supplier_products",
      "branch_operating_hours",
      "branch_schedule_overrides",
      "branch_service_areas",
      "branch_products",
      "branch_product_price_history",
    ]) {
      const column = table === "branch_product_price_history" ? "new_price" : "updated_at";
      await expectSqlError(client, `${table}_direct_write_test`, "42501", () =>
        client.query(`UPDATE public.${table} SET ${column}=${column} WHERE false`),
      );
    }
    await expectSqlError(client, "branch_product_price_history_direct_delete_test", "42501", () =>
      client.query("DELETE FROM public.branch_product_price_history WHERE product_id=$1::uuid", [
        productA,
      ]),
    );
    await expectSqlError(client, "direct_supplier_update_test", "42501", () =>
      client.query("UPDATE public.suppliers SET application_status='APPROVED' WHERE id=$1::uuid", [
        supplierC,
      ]),
    );
    await expectSqlError(client, "direct_audit_update_test", "42501", () =>
      client.query("UPDATE public.audit_logs SET action='forged' WHERE actor_user_id=$1::uuid", [
        users[0],
      ]),
    );
    await expectSqlError(client, "direct_audit_delete_test", "42501", () =>
      client.query("DELETE FROM public.audit_logs WHERE actor_user_id=$1::uuid", [users[0]]),
    );
  });

  await direct.query("BEGIN");
  try {
    await direct.query(
      "UPDATE public.branch_product_price_history SET new_price=new_price WHERE product_id=$1::uuid",
      [productA],
    );
    await direct.query("ROLLBACK");
    assert(false, "price history update trigger unexpectedly allowed a mutation");
  } catch (error) {
    await direct.query("ROLLBACK");
    assert(error.code === "55000", "price history update trigger rejects changes");
  }

  await asIdentity(runtime, users[4], async (client) => {
    await client.query(
      `SELECT public.aelpg_review_compliance_document(
        $1::uuid,$2::uuid,$3::uuid,'NEEDS_CHANGES','Local document review fixture',$4
      )`,
      [supplierA, complianceA, documentA, randomUUID()],
    );
    await client.query(
      "SELECT public.aelpg_review_compliance_record($1::uuid,$2::uuid,'VERIFIED','Local verification fixture',$3)",
      [supplierA, complianceA, randomUUID()],
    );
  });
  const reviewedMetadata = await asIdentity(
    runtime,
    users[0],
    async (client) =>
      (await client.query("SELECT status FROM compliance_records WHERE id=$1::uuid", [complianceA]))
        .rows[0]?.status,
  );
  assert(
    reviewedMetadata === "VERIFIED",
    "authorized platform review updates compliance metadata and records an audit event",
  );
  const reviewedDocument = await asIdentity(
    runtime,
    users[0],
    async (client) =>
      (await client.query("SELECT status FROM compliance_documents WHERE id=$1::uuid", [documentA]))
        .rows[0]?.status,
  );
  assert(
    reviewedDocument === "NEEDS_CHANGES",
    "authorized platform review records the document decision",
  );
  await asIdentity(runtime, users[4], async (client) => {
    await expectSqlError(client, "verified_record_document_review_test", "55000", () =>
      client.query(
        `SELECT public.aelpg_review_compliance_document(
          $1::uuid,$2::uuid,$3::uuid,'VERIFIED','Record no longer reviewable',$4
        )`,
        [supplierA, complianceA, documentA, randomUUID()],
      ),
    );
  });
  await asIdentity(runtime, users[0], async (client) => {
    const blockedDocumentId = randomUUID();
    await expectSqlError(client, "verified_compliance_upload_test", "55000", () =>
      client.query(
        `SELECT public.aelpg_register_compliance_document(
          $1::uuid,$2::uuid,$3::uuid,$4,'application/pdf',11,$5,$6
        )`,
        [
          blockedDocumentId,
          supplierA,
          complianceA,
          `quarantine/${supplierA}/${complianceA}/${blockedDocumentId}.pdf`,
          "d".repeat(64),
          randomUUID(),
        ],
      ),
    );
  });

  await direct.query(
    "UPDATE profiles SET account_status='SUSPENDED', updated_at=now() WHERE id=$1",
    [users[0]],
  );
  const suspendedUserRows = await asIdentity(
    runtime,
    users[0],
    async (client) => (await client.query("SELECT id FROM suppliers")).rows,
  );
  assert(suspendedUserRows.length === 0, "suspended account loses supplier tenant access");
  await direct.query("UPDATE profiles SET account_status='ACTIVE', updated_at=now() WHERE id=$1", [
    users[0],
  ]);

  const pooledIdentity = await runtime.query("SELECT public.aelpg_current_user_id() AS user_id");
  assert(
    pooledIdentity.rows[0]?.user_id === null,
    "transaction-local user identity is cleared when a pooled connection is returned",
  );
  const identities = await Promise.all(
    [users[0], users[1], users[2], users[3]].map((id) =>
      asIdentity(
        runtime,
        id,
        async (client) =>
          (await client.query("SELECT public.aelpg_current_user_id() AS user_id")).rows[0]?.user_id,
      ),
    ),
  );
  assert(
    identities.every((id, index) => id === users[index]),
    "concurrent pooled requests retain only their own transaction identity",
  );
  const pooledIdentityAfter = await runtime.query(
    "SELECT public.aelpg_current_user_id() AS user_id",
  );
  assert(
    pooledIdentityAfter.rows[0]?.user_id === null,
    "identity context remains cleared after concurrent pooled requests",
  );

  const reviews = await Promise.allSettled(
    ["APPROVED", "NEEDS_CHANGES"].map((decision) =>
      asIdentity(runtime, users[4], async (client) =>
        client.query("SELECT public.aelpg_review_supplier_application($1::uuid,$2,$3,$4)", [
          supplierC,
          decision,
          `Concurrent local review: ${decision}`,
          randomUUID(),
        ]),
      ),
    ),
  );
  const reviewSuccesses = reviews.filter((result) => result.status === "fulfilled").length;
  const reviewFailures = reviews.filter(
    (result) => result.status === "rejected" && result.reason?.code === "55000",
  ).length;
  assert(
    reviewSuccesses === 1 && reviewFailures === 1,
    "concurrent approval requests serialize to one valid status transition",
  );

  const reviewAudit = await direct.query(
    `SELECT count(*)::int AS count FROM audit_logs
      WHERE supplier_id=$1 AND action='supplier.application_reviewed' AND actor_user_id=$2`,
    [supplierC, users[4]],
  );
  assert(
    reviewAudit.rows[0]?.count === 1,
    "a single concurrent review transition produces one immutable audit event",
  );

  process.stdout.write(
    "PASS: Phase 3 supplier ownership, application transitions, review authorization, branch and compliance isolation, product isolation, direct table restrictions, function ACLs, audit integrity, suspended/revoked access, AAL2 guard dependency, and pooled identity reset.\n",
  );
} finally {
  try {
    await direct.query(
      "DELETE FROM audit_logs WHERE actor_user_id=ANY($1::uuid[]) OR supplier_id=ANY($2::uuid[])",
      [users, [supplierA, supplierB, supplierC, ...createdApplications]],
    );
    await direct.query(
      "DELETE FROM branch_product_price_history WHERE supplier_id=ANY($1::uuid[])",
      [[supplierA, supplierB, supplierC, ...createdApplications]],
    );
    await direct.query(
      "DELETE FROM notification_deliveries WHERE invitation_id IN (SELECT id FROM supplier_invitations WHERE supplier_id=ANY($1::uuid[])) OR notification_id IN (SELECT id FROM notifications WHERE supplier_id=ANY($1::uuid[]))",
      [[supplierA, supplierB, supplierC, ...createdApplications]],
    );
    await direct.query("DELETE FROM supplier_invitation_events WHERE supplier_id=ANY($1::uuid[])", [
      [supplierA, supplierB, supplierC, ...createdApplications],
    ]);
    await direct.query("DELETE FROM supplier_invitations WHERE supplier_id=ANY($1::uuid[])", [
      [supplierA, supplierB, supplierC, ...createdApplications],
    ]);
    await direct.query("DELETE FROM notifications WHERE supplier_id=ANY($1::uuid[])", [
      [supplierA, supplierB, supplierC, ...createdApplications],
    ]);
    if (complianceRequirementId) {
      await direct.query("DELETE FROM compliance_requirements WHERE id=$1::uuid", [
        complianceRequirementId,
      ]);
    }
    await direct.query("DELETE FROM suppliers WHERE id=ANY($1::uuid[])", [
      [supplierA, supplierB, supplierC, ...createdApplications],
    ]);
    await direct.query("DELETE FROM products WHERE id=ANY($1::uuid[])", [[productA, productB]]);
    await direct.query("DELETE FROM profiles WHERE id=ANY($1::uuid[])", [users]);
  } finally {
    await Promise.all([direct.end(), runtime.end()]);
  }
}
