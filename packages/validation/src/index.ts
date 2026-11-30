import { z } from "zod";

const optionalSecret = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().min(1).optional(),
);
const optionalTrimmedString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);

export const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_NAME: z.string().min(1).default("AeLPG"),
    APP_VERSION: z.string().min(1).default("1.0.0"),
    APP_URL: z.string().url().optional(),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    PORT: z.coerce.number().int().min(1).max(65535).optional(),
    API_CORS_ORIGINS: z.string().optional(),
    API_DOCS_ENABLED: z.stringbool().default(false),
    EMAIL_PROVIDER: z.enum(["disabled", "smtp"]).default("disabled"),
    SMTP_HOST: optionalTrimmedString,
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    EMAIL_FROM: z.string().email().default("no-reply@aelpg.local"),
    NOTIFICATION_ENCRYPTION_KEY: optionalSecret,
    CLAMAV_HOST: z.string().trim().min(1).optional(),
    CLAMAV_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
    CLAMAV_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2_000),
    CLAMAV_SCAN_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(15_000),
    DATABASE_URL: z.string().url().optional(),
    DIRECT_DATABASE_URL: z.string().url().optional(),
    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_PUBLISHABLE_KEY: optionalSecret,
    SUPABASE_SECRET_KEY: optionalSecret,
  })
  .superRefine((environment, context) => {
    if (environment.APP_URL) {
      const originMatch = /^(https?):\/\/([^/?#]+)\/?$/i.exec(environment.APP_URL);
      if (
        !originMatch ||
        originMatch[2]?.includes("@") ||
        (environment.NODE_ENV === "production" && originMatch[1]?.toLowerCase() !== "https")
      ) {
        context.addIssue({
          code: "custom",
          path: ["APP_URL"],
          message: "Must be a trusted origin without credentials, path, query, or fragment",
        });
      }
    }
    if (environment.NOTIFICATION_ENCRYPTION_KEY) {
      const encodedKey = environment.NOTIFICATION_ENCRYPTION_KEY;
      if (!/^[A-Za-z0-9+/]{43}=$/.test(encodedKey)) {
        context.addIssue({
          code: "custom",
          path: ["NOTIFICATION_ENCRYPTION_KEY"],
          message: "Must be base64 encoding of exactly 32 bytes",
        });
      }
    }
    if (environment.EMAIL_PROVIDER === "smtp" && !environment.SMTP_HOST) {
      context.addIssue({
        code: "custom",
        path: ["SMTP_HOST"],
        message: "Required when EMAIL_PROVIDER is smtp",
      });
    }
    if (environment.NODE_ENV === "production" && environment.EMAIL_PROVIDER !== "disabled") {
      context.addIssue({
        code: "custom",
        path: ["EMAIL_PROVIDER"],
        message: "Production email remains disabled until a production provider is approved",
      });
    }
    if (environment.NODE_ENV !== "production") return;

    for (const key of [
      "DATABASE_URL",
      "APP_URL",
      "API_CORS_ORIGINS",
      "SUPABASE_URL",
      "SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SECRET_KEY",
    ] as const) {
      if (!environment[key]) {
        context.addIssue({
          code: "custom",
          path: [key],
          message: "Required in production",
        });
      }
    }
  })
  .transform((environment) => ({
    ...environment,
    // Hosting platforms expose PORT; retain API_PORT for local development.
    API_PORT: environment.PORT ?? environment.API_PORT,
    APP_URL: environment.APP_URL ?? "http://localhost:3000",
    API_CORS_ORIGINS: (
      environment.API_CORS_ORIGINS ?? "http://localhost:3000,http://127.0.0.1:3000"
    )
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    SUPABASE_URL: environment.SUPABASE_URL ?? "http://127.0.0.1:54421",
    DATABASE_URL: environment.DATABASE_URL ?? "postgresql://127.0.0.1:5432/aelpg?schema=public",
    // The direct owner connection exists only in local development for operator scripts.
    // Production API processes must receive only the least-privilege runtime URL.
    DIRECT_DATABASE_URL:
      environment.DIRECT_DATABASE_URL ??
      (environment.NODE_ENV === "production"
        ? undefined
        : "postgresql://127.0.0.1:5432/aelpg?schema=public"),
  }));

export type Environment = z.infer<typeof environmentSchema>;
