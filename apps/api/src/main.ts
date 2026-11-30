import dotenv from "dotenv";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { RequestMethod, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { environmentSchema } from "@aelpg/validation";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  dotenv.config();
  dotenv.config({ path: resolve(process.cwd(), "../../.env") });
  const environment = environmentSchema.parse(process.env);
  const app = await NestFactory.create(AppModule);
  const rateLimits = new Map<string, { start: number; count: number }>();

  app.use(((
    request: { requestId?: string },
    response: { setHeader: (name: string, value: string) => void },
    next: () => void,
  ) => {
    request.requestId = randomUUID();
    response.setHeader("X-Request-Id", request.requestId);
    next();
  }) as never);
  app.use(((
    _request: unknown,
    response: { setHeader: (name: string, value: string) => void },
    next: () => void,
  ) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    response.setHeader("Cache-Control", "no-store");
    if (process.env.NODE_ENV === "production") {
      response.setHeader("Strict-Transport-Security", "max-age=31536000");
    }
    next();
  }) as never);
  app.use(((
    _request: { ip?: string; url?: string },
    response: {
      setHeader: (name: string, value: string) => void;
      status: (code: number) => { json: (body: unknown) => void };
    },
    next: () => void,
  ) => {
    if (!(_request.url ?? "").startsWith("/api/v1/")) {
      next();
      return;
    }
    const now = Date.now();
    if (rateLimits.size > 5_000) {
      for (const [key, value] of rateLimits)
        if (now - value.start >= 60_000) rateLimits.delete(key);
    }
    const authRequest = /^\/api\/v1\/(auth|admin)(\/|$)/.test(_request.url ?? "");
    const invitationTokenRequest = /^\/api\/v1\/invitations\/(resolve|accept|decline)(\?|$)/.test(
      _request.url ?? "",
    );
    const key = `${_request.ip ?? "unknown"}:${invitationTokenRequest ? "invitation-token" : authRequest ? "auth-admin" : "api"}`;
    const current = rateLimits.get(key);
    const bucket = !current || now - current.start >= 60_000 ? { start: now, count: 0 } : current;
    bucket.count += 1;
    rateLimits.set(key, bucket);
    // The isolated integration suite issues more than the production per-minute cap by design.
    // Keep production limits unchanged while allowing the deterministic test workflow to finish.
    const limit =
      process.env.NODE_ENV === "test" ? 300 : invitationTokenRequest ? 20 : authRequest ? 30 : 120;
    response.setHeader("RateLimit-Limit", String(limit));
    response.setHeader("RateLimit-Remaining", String(Math.max(0, limit - bucket.count)));
    response.setHeader("RateLimit-Reset", String(Math.ceil((bucket.start + 60_000) / 1000)));
    if (bucket.count > limit) {
      response.setHeader(
        "Retry-After",
        String(Math.max(1, Math.ceil((bucket.start + 60_000 - now) / 1000))),
      );
      response.status(429).json({ statusCode: 429, message: "Too many requests." });
      return;
    }
    next();
  }) as never);

  app.setGlobalPrefix("api/v1", {
    exclude: [
      { path: "health", method: RequestMethod.GET },
      { path: "health/live", method: RequestMethod.GET },
      { path: "health/ready", method: RequestMethod.GET },
    ],
  });
  app.getHttpAdapter().getInstance().disable("x-powered-by");
  app.enableCors({
    origin: environment.API_CORS_ORIGINS,
    credentials: false,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();

  if (environment.API_DOCS_ENABLED) {
    const options = new DocumentBuilder()
      .setTitle("AeLPG API")
      .setDescription("AeLPG authentication, account and tenant authorization API.")
      .setVersion(environment.APP_VERSION)
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, options);
    SwaggerModule.setup("api/docs", app, document);
  }

  await app.listen(environment.API_PORT, "0.0.0.0");
}

void bootstrap();
