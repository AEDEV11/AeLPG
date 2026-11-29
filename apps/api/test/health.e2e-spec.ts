import { Test } from "@nestjs/testing";
import { jest } from "@jest/globals";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module.js";
import { DatabaseService } from "../src/database/database.service.js";

describe("health endpoints", () => {
  let app: INestApplication;
  const database = { checkConnection: jest.fn<Promise<void>, []>() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue(database)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    database.checkConnection.mockResolvedValue(undefined);
  });

  it.each(["/health", "/health/live", "/health/ready"])(
    "returns a minimal healthy response at %s",
    async (path) => {
      await request(app.getHttpServer()).get(path).expect(200).expect({ status: "ok" });
    },
  );

  it("returns unavailable when PostgreSQL cannot be reached", async () => {
    database.checkConnection.mockRejectedValueOnce(new Error("private database detail"));

    await request(app.getHttpServer())
      .get("/health/ready")
      .expect(503)
      .expect({ status: "unavailable" });
  });
});
