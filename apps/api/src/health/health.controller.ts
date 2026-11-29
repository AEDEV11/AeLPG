import { Controller, Get, Res } from "@nestjs/common";
import type { HealthResponse } from "@aelpg/types";
import { DatabaseService } from "../database/database.service.js";

interface HealthResponseAdapter {
  status(code: number): HealthResponseAdapter;
}

@Controller("health")
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  getHealth(): HealthResponse {
    return { status: "ok" };
  }

  @Get("live")
  getLiveness(): HealthResponse {
    return { status: "ok" };
  }

  @Get("ready")
  async getReadiness(
    @Res({ passthrough: true }) response: HealthResponseAdapter,
  ): Promise<HealthResponse> {
    try {
      await this.database.checkConnection();
      return { status: "ok" };
    } catch {
      response.status(503);
      return { status: "unavailable" };
    }
  }
}
