import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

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

export class ReviewComplianceDocumentDto extends ReviewComplianceRecordDto {}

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

export class BranchOperatingHourInput {
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsBoolean()
  isClosed!: boolean;

  @ValidateIf((input: BranchOperatingHourInput) => !input.isClosed)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  opensAt?: string;

  @ValidateIf((input: BranchOperatingHourInput) => !input.isClosed)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  closesAt?: string;
}

export class SetBranchOperatingHoursDto {
  @IsArray()
  @ArrayMinSize(7)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => BranchOperatingHourInput)
  hours!: BranchOperatingHourInput[];
}

export class BranchScheduleOverrideDto {
  @IsDateString()
  date!: string;

  @IsBoolean()
  isClosed!: boolean;

  @ValidateIf((input: BranchScheduleOverrideDto) => !input.isClosed)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  opensAt?: string;

  @ValidateIf((input: BranchScheduleOverrideDto) => !input.isClosed)
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  closesAt?: string;

  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class BranchServiceAreaDto {
  @IsString()
  @Length(2, 120)
  name!: string;

  @IsObject()
  geojson!: Record<string, unknown>;

  @IsBoolean()
  isActive!: boolean;
}

export class SetBranchProductListingDto {
  @IsBoolean()
  isActive!: boolean;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(999999.99)
  unitPrice!: number;

  @IsBoolean()
  exchangeRequired!: boolean;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999.99)
  emptyCylinderDiscount!: number;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  exchangeNotes?: string;
}

export class CreateComplianceRequirementDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,79}$/)
  code!: string;

  @IsString()
  @Length(2, 160)
  displayName!: string;

  @IsOptional()
  @IsString()
  @Length(1, 1000)
  description?: string;

  @IsBoolean()
  isRequired!: boolean;
}

export class UpdateComplianceRequirementDto {
  @IsString()
  @Length(2, 160)
  displayName!: string;

  @IsOptional()
  @IsString()
  @Length(1, 1000)
  description?: string;

  @IsBoolean()
  isRequired!: boolean;

  @IsBoolean()
  isActive!: boolean;
}
