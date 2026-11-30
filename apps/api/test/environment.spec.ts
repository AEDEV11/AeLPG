import { environmentSchema } from "@aelpg/validation";

describe("environment configuration", () => {
  it("provides safe local defaults", () => {
    const environment = environmentSchema.parse({});

    expect(environment.NODE_ENV).toBe("development");
    expect(environment.API_PORT).toBe(4000);
    expect(environment.API_CORS_ORIGINS).toEqual([
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ]);
    expect(environment.API_DOCS_ENABLED).toBe(false);
  });

  it("parses comma-separated allowed origins", () => {
    const environment = environmentSchema.parse({
      API_CORS_ORIGINS: "https://customer.example, https://partner.example",
    });

    expect(environment.API_CORS_ORIGINS).toEqual([
      "https://customer.example",
      "https://partner.example",
    ]);
  });

  it("treats an empty optional SMTP host as unset while email is disabled", () => {
    const environment = environmentSchema.parse({
      EMAIL_PROVIDER: "disabled",
      SMTP_HOST: "",
    });

    expect(environment.SMTP_HOST).toBeUndefined();
  });

  it("still requires an SMTP host when SMTP delivery is enabled", () => {
    expect(() => environmentSchema.parse({ EMAIL_PROVIDER: "smtp", SMTP_HOST: "" })).toThrow();
    expect(() => environmentSchema.parse({ EMAIL_PROVIDER: "smtp" })).toThrow();
  });

  it("rejects invalid ports and database URLs", () => {
    expect(() => environmentSchema.parse({ API_PORT: "70000" })).toThrow();
    expect(environmentSchema.parse({ PORT: "8080" }).API_PORT).toBe(8080);
    expect(() => environmentSchema.parse({ PORT: "70000" })).toThrow();
    expect(() => environmentSchema.parse({ DATABASE_URL: "not-a-url" })).toThrow();
  });

  it("requires runtime services in production without requiring an operator connection", () => {
    const base = {
      NODE_ENV: "production",
      APP_URL: "https://customer.example",
      API_CORS_ORIGINS: "https://customer.example",
      DATABASE_URL: "postgresql://localhost/aelpg",
      SUPABASE_URL: "https://project.example",
      SUPABASE_PUBLISHABLE_KEY: "public-key",
      SUPABASE_SECRET_KEY: "server-key",
    };

    const environment = environmentSchema.parse(base);
    expect(environment.DIRECT_DATABASE_URL).toBeUndefined();
    expect(environment.DATABASE_URL).toBe(base.DATABASE_URL);
    expect(() => environmentSchema.parse({ ...base, DATABASE_URL: undefined })).toThrow();
    expect(() => environmentSchema.parse({ ...base, SUPABASE_SECRET_KEY: undefined })).toThrow();
  });
});
