import dotenv from "dotenv";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { AelpgDatabase } from "@aelpg/database";
import { environmentSchema } from "@aelpg/validation";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const args = process.argv.slice(2);
const userIdIndex = args.indexOf("--user-id");
const userId = userIdIndex >= 0 ? args[userIdIndex + 1] : undefined;
const confirmed = args.includes("--confirm");
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

if (!confirmed || !userId || !uuidPattern.test(userId)) {
  process.stderr.write(
    "Usage: pnpm --filter @aelpg/api bootstrap:super-admin -- --user-id <uuid> --confirm\n",
  );
  process.exitCode = 2;
} else {
  const environment = environmentSchema.parse(process.env);
  if (environment.NODE_ENV === "production" && !args.includes("--production-confirm")) {
    throw new Error(
      "Production provisioning requires the separate --production-confirm operator acknowledgement.",
    );
  }
  if (!environment.SUPABASE_SECRET_KEY || !environment.DIRECT_DATABASE_URL) {
    throw new Error(
      "The provider admin key and direct database URL are required for provisioning.",
    );
  }

  process.stderr.write("Checking the provider account and confirmation state.\n");
  const supabase = createClient(environment.SUPABASE_URL, environment.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: userData, error: userError } = await supabase.auth.admin.getUserById(userId);
  if (userError || !userData.user?.email_confirmed_at) {
    throw new Error("The selected account must exist and have a provider-confirmed email address.");
  }
  process.stderr.write("Checking for a verified TOTP factor.\n");
  const { data: factorData, error: factorError } = await supabase.auth.admin.mfa.listFactors({
    userId,
  });
  if (
    factorError ||
    !factorData.factors.some(
      (factor) => factor.factor_type === "totp" && factor.status === "verified",
    )
  ) {
    throw new Error("The selected account must have a verified TOTP factor before provisioning.");
  }

  const firstName = userData.user.user_metadata?.first_name;
  const lastName = userData.user.user_metadata?.last_name;
  const requestId = `bootstrap:${randomUUID()}`;
  process.stderr.write("Applying the audited platform role assignment.\n");
  const database = new AelpgDatabase(environment.DIRECT_DATABASE_URL);
  try {
    const result = await database.client.$transaction(
      async (transaction) => {
        process.stderr.write("Reading the application profile.\n");
        const profile = await transaction.profile.findUnique({ where: { id: userId } });
        if (
          !profile &&
          (!userData.user.email || typeof firstName !== "string" || typeof lastName !== "string")
        ) {
          throw new Error(
            "The provider account needs a confirmed email and first_name/last_name metadata.",
          );
        }
        if (!profile) {
          await transaction.$executeRawUnsafe(
            `INSERT INTO public.profiles
            (id, email, first_name, last_name, account_status, preferred_language, created_at, updated_at)
           VALUES ($1::uuid, lower($2), $3, $4, 'ACTIVE', 'en', now(), now())`,
            userId,
            userData.user.email,
            firstName.trim().slice(0, 80),
            lastName.trim().slice(0, 80),
          );
          await transaction.$executeRawUnsafe(
            `INSERT INTO public.user_preferences (user_id, updated_at) VALUES ($1::uuid, now())
           ON CONFLICT (user_id) DO NOTHING`,
            userId,
          );
          await transaction.$executeRawUnsafe(
            `INSERT INTO public.user_roles (user_id, role_id, role_scope, assigned_by_id)
           SELECT $1::uuid, id, 'CUSTOMER', $1::uuid FROM public.roles WHERE key = 'CUSTOMER'
           ON CONFLICT DO NOTHING`,
            userId,
          );
        }

        process.stderr.write("Checking the existing platform role.\n");
        const assignments = await transaction.$queryRawUnsafe(
          `SELECT EXISTS (
           SELECT 1 FROM public.user_roles ur
           JOIN public.roles r ON r.id = ur.role_id AND r.scope = ur.role_scope
           WHERE ur.user_id = $1::uuid AND r.key = 'SUPER_ADMIN'
         ) AS exists`,
          userId,
        );
        if (assignments[0]?.exists) return false;

        process.stderr.write("Loading the seeded platform role.\n");
        const superAdminRole = await transaction.$queryRawUnsafe(
          "SELECT id FROM public.roles WHERE key='SUPER_ADMIN' AND scope='PLATFORM'",
        );
        if (!superAdminRole[0]) throw new Error("The SUPER_ADMIN role is not seeded.");

        process.stderr.write("Writing the platform role and audit event.\n");
        await transaction.$executeRawUnsafe(
          `INSERT INTO public.user_roles (user_id, role_id, role_scope, assigned_by_id)
         SELECT $1::uuid, id, 'PLATFORM', NULL FROM public.roles WHERE key = 'SUPER_ADMIN'
         ON CONFLICT DO NOTHING`,
          userId,
        );
        process.stderr.write("Platform role row inserted.\n");
        await transaction.$executeRawUnsafe(
          `INSERT INTO public.audit_logs
          (actor_user_id, action, resource_type, resource_id, request_id, outcome, metadata)
         VALUES (NULL, 'admin.super_admin_provisioned', 'profile', $1, $2, 'success',
                 '{"source":"restricted_cli","verified_totp":true}'::jsonb)`,
          userId,
          requestId,
        );
        process.stderr.write("Bootstrap audit event inserted.\n");
        return true;
      },
      { maxWait: 5000, timeout: 15000 },
    );
    process.stdout.write(
      result
        ? "Super administrator provisioned; TOTP requirement was verified.\n"
        : "Super administrator role is already assigned.\n",
    );
  } finally {
    await database.disconnect();
  }
}
