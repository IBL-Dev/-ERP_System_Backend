import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString,
  Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { IsDateOnly } from '../../../common/dto/validators.js';

const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
/** Blank strings from forms become null. */
const blank = Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value));
const PHONE = /^\+?[0-9()\-\s]{5,30}$/;
const TIERS = ['standard', 'silver', 'gold'];
const ACTIVE = ['active', 'inactive'];

export class ListQuery {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsString() @MaxLength(20) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) customerId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) productId?: number;
  @IsOptional() @IsDateOnly() date?: string;
  @IsOptional() @IsIn(['id', 'number', 'companyName', 'customerCode', 'totalAmount', 'ruleName']) sort?: string;
  @IsOptional() @IsIn(['ASC', 'DESC']) order: 'ASC' | 'DESC' = 'DESC';
  @Type(() => Number) @IsInt() @Min(1) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
}

export class ContactDto {
  @trim @IsString() @IsNotEmpty() @MaxLength(120) contactName: string;
  @blank @IsOptional() @IsString() @MaxLength(100) designation?: string | null;
  @blank @IsOptional() @IsEmail() @MaxLength(150) email?: string | null;
  @blank @IsOptional() @Matches(PHONE, { message: 'Enter a valid phone number' }) phone?: string | null;
}
export class ContactPatch {
  @trim @ValidateIf((_, v) => v !== undefined) @IsString() @IsNotEmpty() @MaxLength(120) contactName?: string;
  @blank @IsOptional() @IsString() @MaxLength(100) designation?: string | null;
  @blank @IsOptional() @IsEmail() @MaxLength(150) email?: string | null;
  @blank @IsOptional() @Matches(PHONE, { message: 'Enter a valid phone number' }) phone?: string | null;
}

export class CustomerDto {
  @trim @IsString() @IsNotEmpty() @MaxLength(150) companyName: string;
  @trim @IsString() @IsNotEmpty() @MaxLength(120) contactName: string;
  @blank @IsOptional() @IsEmail() @MaxLength(150) email?: string | null;
  @blank @IsOptional() @Matches(PHONE, { message: 'Enter a valid phone number' }) phone?: string | null;
  @blank @IsOptional() @IsString() @MaxLength(255) address?: string | null;
  @IsIn(TIERS) tier: 'standard' | 'silver' | 'gold';
  @IsInt() @Min(0) @Max(365) paymentTermsDays: number;
}
export class CustomerPatch {
  @trim @ValidateIf((_, v) => v !== undefined) @IsString() @IsNotEmpty() @MaxLength(150) companyName?: string;
  @blank @IsOptional() @IsEmail() @MaxLength(150) email?: string | null;
  @blank @IsOptional() @Matches(PHONE, { message: 'Enter a valid phone number' }) phone?: string | null;
  @blank @IsOptional() @IsString() @MaxLength(255) address?: string | null;
  @ValidateIf((_, v) => v !== undefined) @IsIn(TIERS) tier?: 'standard' | 'silver' | 'gold';
  @ValidateIf((_, v) => v !== undefined) @IsInt() @Min(0) @Max(365) paymentTermsDays?: number;
  @ValidateIf((_, v) => v !== undefined) @IsIn(ACTIVE) status?: 'active' | 'inactive';
}

export class CommunicationDto {
  @IsIn(['call', 'email', 'meeting', 'note']) type: string;
  @trim @IsString() @IsNotEmpty() @MaxLength(500) summary: string;
}

export class LineDto {
  @IsInt() @Min(1) productId: number;
  @IsInt() @Min(1) @Max(1_000_000) quantity: number;
}
export class QuantityDto {
  @IsInt() @Min(1) @Max(1_000_000) quantity: number;
}
class LinesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => LineDto) items: LineDto[];
}
export class PreviewDto extends LinesDto {
  @IsInt() @Min(1) customerId: number;
}
export class QuotationDto extends PreviewDto {
  @IsOptional() @IsIn(['draft', 'sent']) status?: 'draft' | 'sent';
  @IsOptional() @IsDateOnly() quotationDate?: string;
  @IsOptional() @IsDateOnly() validUntil?: string;
  @blank @IsOptional() @IsString() @MaxLength(500) description?: string | null;
}
export class QuotationPatch {
  @ValidateIf((_, v) => v !== undefined) @IsInt() @Min(1) customerId?: number;
  @ValidateIf((_, v) => v !== undefined) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => LineDto) items?: LineDto[];
  @ValidateIf((_, v) => v !== undefined) @IsDateOnly() validUntil?: string;
  @blank @IsOptional() @IsString() @MaxLength(500) description?: string | null;
}
export class QuotationStatusDto {
  @IsIn(['sent', 'approved', 'rejected']) status: 'sent' | 'approved' | 'rejected';
}
export class OrderDto extends PreviewDto {
  @IsOptional() @IsDateOnly() deliveryDate?: string;
  @blank @IsOptional() @IsString() @MaxLength(500) description?: string | null;
}
export class OrderPatch {
  @ValidateIf((_, v) => v !== undefined) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => LineDto) items?: LineDto[];
  @IsOptional() @IsDateOnly() deliveryDate?: string | null;
  @blank @IsOptional() @IsString() @MaxLength(500) description?: string | null;
}
export class OrderStatusDto {
  @IsIn(['picked', 'packed', 'shipped', 'cancelled']) status: 'picked' | 'packed' | 'shipped' | 'cancelled';
}

export class PriceRuleDto {
  @trim @IsString() @IsNotEmpty() @MaxLength(120) ruleName: string;
  @IsIn(['quantity_price', 'tier_discount', 'discount']) ruleType: 'quantity_price' | 'tier_discount' | 'discount';
  @IsOptional() @IsInt() @Min(1) productId?: number | null;
  @IsOptional() @IsInt() @Min(1) customerId?: number | null;
  @IsOptional() @IsIn(TIERS) customerTier?: string | null;
  @IsOptional() @IsInt() @Min(1) @Max(1_000_000) minimumQuantity?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10_000_000) unitPrice?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) discountPercentage?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10_000_000) discountAmount?: number | null;
  @IsOptional() @IsDateOnly() startDate?: string | null;
  @IsOptional() @IsDateOnly() endDate?: string | null;
}
export class PriceRulePatch {
  @trim @ValidateIf((_, v) => v !== undefined) @IsString() @IsNotEmpty() @MaxLength(120) ruleName?: string;
  @ValidateIf((_, v) => v !== undefined) @IsInt() @Min(1) @Max(1_000_000) minimumQuantity?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10_000_000) unitPrice?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) discountPercentage?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10_000_000) discountAmount?: number | null;
  @IsOptional() @IsDateOnly() startDate?: string | null;
  @IsOptional() @IsDateOnly() endDate?: string | null;
  @ValidateIf((_, v) => v !== undefined) @IsIn(ACTIVE) status?: 'active' | 'inactive';
}
export class PaymentDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount: number;
}
