import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service.js";
import { decryptNotificationPayload } from "./payload-cipher.js";
import { EmailProviderError, type EmailProvider } from "./email-provider.js";
import { renderEmailTemplate, type EmailTemplateData } from "./email-templates.js";

type DeliveryRow = {
  id: string;
  recipient_email: string;
  template_key: string;
  event_type: string | null;
  supplier_id: string | null;
  notification_title: string | null;
  notification_message: string | null;
  resource_type: string | null;
  resource_id: string | null;
  encrypted_payload: Uint8Array | null;
  attempt_count: number;
};

type InvitationEmailPayload = EmailTemplateData & {
  invitationUrl: string;
  expiresAt: string;
  resend?: boolean;
};

function deliveryLink(
  resourceType: string | null,
  resourceId: string | null,
  supplierId: string | null,
  appUrl: string,
): string {
  const base = new URL(appUrl);
  if (!resourceType || !resourceId) return new URL("/account", base).toString();
  if (resourceType === "supplier_application")
    return new URL(`/admin/suppliers/${encodeURIComponent(resourceId)}`, base).toString();
  if (resourceType === "compliance_record" && supplierId) {
    return new URL(`/partner/${encodeURIComponent(supplierId)}#compliance`, base).toString();
  }
  if (resourceType === "supplier_invitation") {
    if (supplierId)
      return new URL(`/partner/${encodeURIComponent(supplierId)}#staff`, base).toString();
  }
  if (resourceType === "supplier")
    return new URL(`/partner/${encodeURIComponent(resourceId)}`, base).toString();
  return new URL("/account", base).toString();
}

@Injectable()
export class NotificationDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private lastExpirySweep = 0;

  constructor(
    private readonly database: DatabaseService,
    private readonly provider: EmailProvider | null,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.drain(), 5_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = Date.now();
      if (now - this.lastExpirySweep >= 60 * 60 * 1000) {
        await this.database.client.$queryRawUnsafe(
          "SELECT public.aelpg_emit_compliance_expiry_notifications()",
        );
        this.lastExpirySweep = now;
      }
      if (!this.provider || !process.env.NOTIFICATION_ENCRYPTION_KEY) return;
      const workerId = randomUUID();
      const batch = await this.database.client.$queryRawUnsafe<DeliveryRow[]>(
        "SELECT * FROM public.aelpg_claim_notification_deliveries($1::uuid, $2)",
        workerId,
        10,
      );
      for (const delivery of batch) await this.sendOne(workerId, delivery);
    } catch (error) {
      // Avoid provider diagnostics and queue payloads in application logs.
      console.error(
        "Notification delivery worker could not process a batch.",
        error instanceof Error ? error.name : "UnknownError",
      );
    } finally {
      this.running = false;
    }
  }

  private async sendOne(workerId: string, delivery: DeliveryRow): Promise<void> {
    try {
      let data: EmailTemplateData = {
        ...(delivery.notification_title ? { title: delivery.notification_title } : {}),
        ...(delivery.notification_message ? { message: delivery.notification_message } : {}),
        actionUrl: deliveryLink(
          delivery.resource_type,
          delivery.resource_id,
          delivery.supplier_id,
          process.env.APP_URL ?? "http://localhost:3000",
        ),
      };
      let templateKey = delivery.template_key;
      if (delivery.encrypted_payload) {
        const payload = decryptNotificationPayload<InvitationEmailPayload>(
          delivery.encrypted_payload,
        );
        data = payload;
        templateKey = payload.resend ? "staff-invitation-resend" : "staff-invitation";
      }
      await this.provider!.send(renderEmailTemplate(templateKey, data, delivery.recipient_email));
      await this.database.client.$queryRawUnsafe(
        "SELECT public.aelpg_complete_notification_delivery($1::uuid, $2::uuid, true, false, NULL)",
        delivery.id,
        workerId,
      );
    } catch (error) {
      const failureClass =
        error instanceof EmailProviderError ? error.failureClass : "delivery_processing_error";
      const retryable = error instanceof EmailProviderError ? error.retryable : false;
      await this.database.client.$queryRawUnsafe(
        "SELECT public.aelpg_complete_notification_delivery($1::uuid, $2::uuid, false, $3, $4)",
        delivery.id,
        workerId,
        retryable,
        failureClass,
      );
    }
  }
}
