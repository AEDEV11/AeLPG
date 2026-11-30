import { IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, Min } from "class-validator";
import { Type } from "class-transformer";

const SUPPLIER_STAFF_ROLES = [
  "SUPPLIER_ADMIN",
  "INVENTORY_MANAGER",
  "SALES_PERSONNEL",
  "DISPATCHER",
  "DELIVERY_PERSONNEL",
  "ACCOUNTANT",
] as const;

export class CreateSupplierInvitationDto {
  @IsEmail()
  @IsString()
  email!: string;

  @IsIn(SUPPLIER_STAFF_ROLES)
  roleKey!: (typeof SUPPLIER_STAFF_ROLES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  expiresInDays?: number;
}

export class CreateBranchInvitationDto {
  @IsEmail()
  @IsString()
  email!: string;

  @IsIn(["BRANCH_MANAGER"])
  roleKey!: "BRANCH_MANAGER";

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  expiresInDays?: number;
}

export class InvitationTokenDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token!: string;
}

export class ChangeSupplierMemberRoleDto {
  @IsIn(SUPPLIER_STAFF_ROLES)
  roleKey!: (typeof SUPPLIER_STAFF_ROLES)[number];
}

export class NotificationListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,300}$/)
  cursor?: string;
}
