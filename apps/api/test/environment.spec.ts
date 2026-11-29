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

  it("rejects invalid ports and database URLs", () => {
    expect(() => environmentSchema.parse({ API_PORT: "70000" })).toThrow();
    expect(() => environmentSchema.parse({ DATABASE_URL: "not-a-url" })).toThrow();
  });
});
