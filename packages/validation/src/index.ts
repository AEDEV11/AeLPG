import { z } from "zod";

const optionalSecret = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().min(1).optional(),
);

export const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_NAME: z.string().min(1).default("AeLPG"),
    APP_VERSION: z.string().min(1).default("1.0.0"),
    APP_URL: z.string().url().default("http://localhost:3000"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    API_CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000,http://127.0.0.1:3000")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    API_DOCS_ENABLED: z.stringbool().default(false),
    DATABASE_URL: z
      .string()
      .url()
      .default(
        "postgresql://aelpg_app:aelpg_app_local_dev_only@127.0.0.1:5432/aelpg?schema=public",
      ),
    DIRECT_DATABASE_URL: z
      .string()
      .url()
      .default("postgresql://aelpg:aelpg_local_dev_only@127.0.0.1:5432/aelpg?schema=public"),
    DATABASE_APP_PASSWORD: z.string().min(1).default("aelpg_app_local_dev_only"),
    SUPABASE_URL: z.string().url().default("http://127.0.0.1:54421"),
    SUPABASE_PUBLISHABLE_KEY: optionalSecret,
    SUPABASE_SECRET_KEY: optionalSecret,
  })
  .superRefine((environment, context) => {
    if (environment.NODE_ENV !== "production") return;

    for (const key of [
      "DATABASE_URL",
      "DIRECT_DATABASE_URL",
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
  });

export type Environment = z.infer<typeof environmentSchema>;
