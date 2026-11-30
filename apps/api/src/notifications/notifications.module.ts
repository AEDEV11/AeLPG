import { Module } from "@nestjs/common";
import { environmentSchema } from "@aelpg/validation";
import { AuthModule } from "../auth/auth.module.js";
import { DatabaseService } from "../database/database.service.js";
import { InvitationsService } from "./invitations.service.js";
import { LocalSmtpEmailProvider, type EmailProvider } from "./email-provider.js";
import { NotificationDeliveryWorker } from "./notification-delivery.worker.js";
import {
  InvitationResponseController,
  NotificationsController,
  SupplierStaffController,
} from "./notifications.controller.js";

const EMAIL_PROVIDER = Symbol("EMAIL_PROVIDER");

@Module({
  imports: [AuthModule],
  controllers: [InvitationResponseController, SupplierStaffController, NotificationsController],
  providers: [
    InvitationsService,
    {
      provide: EMAIL_PROVIDER,
      useFactory: (): EmailProvider | null => {
        const environment = environmentSchema.parse(process.env);
        if (environment.EMAIL_PROVIDER === "disabled") return null;
        if (!environment.SMTP_HOST)
          throw new Error("SMTP_HOST is required when SMTP email is enabled.");
        return new LocalSmtpEmailProvider(
          environment.SMTP_HOST,
          environment.SMTP_PORT,
          environment.EMAIL_FROM,
        );
      },
    },
    {
      provide: NotificationDeliveryWorker,
      useFactory: (database: DatabaseService, provider: EmailProvider | null) =>
        new NotificationDeliveryWorker(database, provider),
      inject: [DatabaseService, EMAIL_PROVIDER],
    },
  ],
})
export class NotificationsModule {}
