import { RequestMethod } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "../src/app.module.js";

describe("authentication OpenAPI contract", () => {
  it("documents account and administration routes with bearer security", async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1", {
      exclude: [
        { path: "health", method: RequestMethod.GET },
        { path: "health/live", method: RequestMethod.GET },
        { path: "health/ready", method: RequestMethod.GET },
      ],
    });
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle("AeLPG API").addBearerAuth().build(),
    );

    const protectedOperations = [
      ["/api/v1/auth/me", "get"],
      ["/api/v1/auth/permissions", "get"],
      ["/api/v1/auth/logout", "post"],
      ["/api/v1/profile", "get"],
      ["/api/v1/profile", "patch"],
      ["/api/v1/memberships", "get"],
      ["/api/v1/admin/users", "get"],
      ["/api/v1/admin/users/{userId}/suspend", "post"],
      ["/api/v1/admin/users/{userId}/roles", "post"],
      ["/api/v1/admin/users/{userId}/roles/{roleKey}", "delete"],
      ["/api/v1/admin/suppliers/{supplierId}/members/{userId}", "post"],
      ["/api/v1/admin/suppliers/{supplierId}/members/{userId}", "delete"],
      ["/api/v1/admin/suppliers/{supplierId}/branches/{branchId}/members/{userId}", "post"],
      ["/api/v1/admin/suppliers/{supplierId}/branches/{branchId}/members/{userId}", "delete"],
      ["/api/v1/suppliers/{supplierId}/invitations", "post"],
      ["/api/v1/suppliers/{supplierId}/branches/{branchId}/invitations", "post"],
      ["/api/v1/invitations/accept", "post"],
      ["/api/v1/invitations/decline", "post"],
      ["/api/v1/notifications", "get"],
      ["/api/v1/notifications/read-all", "patch"],
    ] as const;
    for (const [path, method] of protectedOperations) {
      const operation = document.paths[path]?.[method];
      expect(operation).toBeDefined();
      expect(operation?.security).toEqual([{ bearer: [] }]);
    }

    await app.close();
  });
});
