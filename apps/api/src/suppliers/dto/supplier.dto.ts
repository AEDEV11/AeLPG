import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from "class-validator";

export class CreateSupplierApplicationDto {
  @IsString()
  @Length(2, 160)
  name!: string;
}

export class UpdateSupplierApplicationDto {
  @IsString()
  @Length(2, 160)
  name!: string;

  @IsString()
  @Length(2, 200)
  legalName!: string;

  @IsEmail()
  @Length(1, 320)
  contactEmail!: string;

  @IsOptional()
  @IsString()
  @Length(1, 32)
  contactPhone?: string;

  @IsString()
  @Length(5, 500)
  registeredAddress!: string;
}

export class ReviewSupplierApplicationDto {
  @IsIn(["APPROVED", "NEEDS_CHANGES", "REJECTED"])
  decision!: "APPROVED" | "NEEDS_CHANGES" | "REJECTED";

  @IsString()
  @Length(3, 1000)
  reason!: string;
}

export class BranchDto {
  @IsString()
  @Length(2, 160)
  name!: string;

  @IsString()
  @Length(3, 240)
  addressLine!: string;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  barangay?: string;

  @IsString()
  @Length(2, 120)
  city!: string;

  @IsString()
  @Length(2, 120)
  province!: string;

  @IsOptional()
  @IsString()
  @Length(1, 16)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @Length(1, 32)
  phoneNumber?: string;
}

export class UpdateBranchDto extends BranchDto {
  @IsIn(["ACTIVE", "SUSPENDED"])
  status!: "ACTIVE" | "SUSPENDED";
}

export class CreateComplianceRecordDto {
  @IsString()
  @Length(2, 80)
  category!: string;

  @IsString()
  @Length(2, 160)
  displayName!: string;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  referenceNumber?: string;

  @IsOptional()
  @IsDateString()
  issuedAt?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class UpdateComplianceRecordDto extends CreateComplianceRecordDto {}

export class ReviewComplianceRecordDto {
  @IsIn(["VERIFIED", "NEEDS_CHANGES", "REJECTED"])
  decision!: "VERIFIED" | "NEEDS_CHANGES" | "REJECTED";

  @IsString()
  @Length(3, 1000)
  note!: string;
}

export class CreateProductDto {
  @IsString()
  @Length(2, 80)
  sku!: string;

  @IsString()
  @Length(2, 120)
  brand!: string;

  @IsString()
  @Length(2, 160)
  displayName!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000)
  capacityKg!: number;
}

export class SetSupplierProductDto {
  @IsBoolean()
  isActive!: boolean;
}
