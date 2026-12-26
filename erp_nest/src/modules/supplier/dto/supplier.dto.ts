import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { Transform } from 'class-transformer';

const PHONE = /^\+?[0-9][0-9\s\-()]{5,19}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
/** Optional on PATCH: may be left out, but not sent as null. */
const Given = () => ValidateIf((_, v) => v !== undefined);
const Text = (max: number) => (target: object, key: string) => { Trim()(target, key); IsString()(target, key); IsNotEmpty()(target, key); MaxLength(max)(target, key); };
const Day = () => (target: object, key: string) => { Matches(DAY, { message: `${key} must be YYYY-MM-DD` })(target, key); IsDateString({ strict: true })(target, key); };
const Id = () => (target: object, key: string) => { IsInt()(target, key); Min(1)(target, key); };
const Qty = () => (target: object, key: string) => { IsInt()(target, key); Min(1)(target, key); Max(1_000_000)(target, key); };
const Money = () => (target: object, key: string) => { IsNumber({ maxDecimalPlaces: 2 })(target, key); Min(0)(target, key); Max(1_000_000_000)(target, key); };

export class ListQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsString() @MaxLength(30) sort?: string;
  @IsOptional() @IsIn(['ASC', 'DESC']) order: 'ASC' | 'DESC' = 'DESC';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) supplierId?: number;
  @IsOptional() @IsString() @MaxLength(20) status?: string;
  @IsOptional() @IsString() @MaxLength(150) company?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(5) minRating?: number;
  @IsOptional() @Day() from?: string;
  @IsOptional() @Day() to?: string;
}

export class SupplierPatch {
  @Given() @Text(100) firstName?: string;
  @Given() @Text(100) lastName?: string;
  @Given() @Trim() @Matches(PHONE, { message: 'phone is not a valid phone number' }) phone?: string;
  @Given() @Text(100) designation?: string;
  @Given() @Trim() @IsEmail() @MaxLength(150) email?: string;
  @Given() @Text(150) companyName?: string;
  @Given() @Trim() @IsString() @MaxLength(80) category?: string;
  @Given() @Trim() @IsString() @MaxLength(255) address?: string;
  @Given() @IsInt() @Min(0) @Max(365) leadTimeDays?: number;
  @Given() @IsIn(['active', 'on-hold']) status?: string;
  @Given() @IsNumber({ maxDecimalPlaces: 1 }) @Min(1) @Max(5) rating?: number;
}
export class SupplierCreate extends SupplierPatch {
  @Text(100) declare firstName: string;
  @Text(100) declare lastName: string;
  @Trim() @Matches(PHONE, { message: 'phone is not a valid phone number' }) declare phone: string;
  @Text(100) declare designation: string;
  @Trim() @IsEmail() @MaxLength(150) declare email: string;
  @Text(150) declare companyName: string;
}

export class ContactPatch {
  @Given() @Text(200) contactName?: string;
  @Given() @Trim() @Matches(PHONE, { message: 'phone is not a valid phone number' }) phone?: string;
  @Given() @Trim() @IsEmail() @MaxLength(150) email?: string;
  @IsOptional() @IsString() @MaxLength(100) designation?: string;
}
export class ContactCreate extends ContactPatch {
  @Id() supplierId: number;
  @Text(200) declare contactName: string;
  @Trim() @Matches(PHONE, { message: 'phone is not a valid phone number' }) declare phone: string;
  @Trim() @IsEmail() @MaxLength(150) declare email: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class ContractPatch {
  @Given() @Text(60) contractNumber?: string;
  @Given() @Trim() @IsString() @MaxLength(150) title?: string;
  @Given() @Day() startDate?: string;
  @Given() @Day() endDate?: string;
  @Given() @Money() contractValue?: number;
  @Given() @IsIn(['active', 'terminated']) status?: string;
  @Given() @IsInt() @Min(0) @Max(365) paymentTermsDays?: number;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  /** Only the file details are kept; null removes them. */
  @IsOptional() @IsString() @Matches(/\.(pdf|docx?)$/i, { message: 'The contract file must be a PDF or Word document' }) @MaxLength(255) fileName?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(5 * 1024 * 1024) fileSize?: number | null;
  @IsOptional() @IsString() @MaxLength(150) fileType?: string | null;
}
export class ContractCreate extends ContractPatch {
  @Id() supplierId: number;
  @Text(60) declare contractNumber: string;
  @Day() declare startDate: string;
  @Day() declare endDate: string;
}
export class PriceDto { @Money() @Min(0.01) unitPrice: number; }

export class RequisitionCreate { @Id() productId: number; }
export class DecisionDto { @IsIn(['approved', 'rejected']) decision: 'approved' | 'rejected'; }

export class OrderLineDto { @Id() productId: number; @Qty() quantity: number; }
export class QuantityDto { @Qty() quantity: number; }
export class OrderCreate {
  @Id() supplierId: number;
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => OrderLineDto) items: OrderLineDto[];
  @IsOptional() @Id() requisitionId?: number;
  @IsOptional() @Day() orderDate?: string;
  @IsOptional() @Day() expectedDate?: string;
  @IsOptional() @IsBoolean() draft?: boolean;
}
export class OrderPatch { @Day() orderDate: string; @Day() expectedDate: string; }
export class OrderStatusDto { @IsIn(['issued', 'cancelled']) status: 'issued' | 'cancelled'; }

export class ReceiptLineDto {
  @Id() purchaseOrderItemId: number;
  @IsInt() @Min(0) acceptedQuantity: number;
  @IsOptional() @IsInt() @Min(0) receivedQuantity?: number;
}
export class ReceiptPatch {
  @Id() warehouseId: number;
  @Day() receivedDate: string;
  @Id() receivedBy: number;
  @Money() @Min(0.01) invoiceAmount: number;
  /** Total accepted. Needed unless `items` is sent. */
  @IsOptional() @IsInt() @Min(0) acceptedQuantity?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ReceiptLineDto) items?: ReceiptLineDto[];
}
export class ReceiptCreate extends ReceiptPatch { @Id() purchaseOrderId: number; }
export class VoidDto { @Text(255) reason: string; }

export class PerformanceDto {
  @Day() periodStart: string;
  @Day() periodEnd: string;
  @IsOptional() @Id() purchaseOrderId?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) responsiveness?: number;
  @IsOptional() @IsString() @MaxLength(500) comments?: string;
}
export class PerformanceCreate extends PerformanceDto { @Id() supplierId: number; }
