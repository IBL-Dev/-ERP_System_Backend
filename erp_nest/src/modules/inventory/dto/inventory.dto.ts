import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CategoryDto {
  @IsString() @IsNotEmpty() @MaxLength(100) name: string;
}
export class CreateItemDto {
  @IsString() @IsNotEmpty() @MaxLength(50) sku: string;
  @IsString() @IsNotEmpty() @MaxLength(150) name: string;
  @IsString() @IsNotEmpty() @MaxLength(20) uom: string;
  @IsOptional() @IsString() @MaxLength(50) location?: string;
  @IsOptional() @IsInt() @Min(0) minStock?: number;
  @IsOptional() @IsInt() @Min(0) reorderQty?: number;
  @IsInt() @Min(1) categoryId: number;
}
export class UpdateItemDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(50) sku?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150) name?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(20) uom?: string;
  @IsOptional() @IsString() @MaxLength(50) location?: string;
  @IsOptional() @IsInt() @Min(0) minStock?: number;
  @IsOptional() @IsInt() @Min(0) reorderQty?: number;
  @IsOptional() @IsInt() @Min(1) categoryId?: number;
}
export class StockDto {
  @IsInt() @Min(1) itemId: number;
  @IsIn(['in', 'out']) type: 'in' | 'out';
  @IsInt() @Min(1) @Max(1_000_000) quantity: number;
  @IsOptional() @IsString() @MaxLength(255) note?: string;
}
export class ListDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @Type(() => Number) @IsInt() categoryId?: number;
  @IsOptional() @IsIn(['low', 'out']) stock?: 'low' | 'out';
  @IsOptional() @IsIn(['name', 'sku', 'quantity']) sort: 'name' | 'sku' | 'quantity' = 'name';
  @IsOptional() @IsIn(['ASC', 'DESC']) order: 'ASC' | 'DESC' = 'ASC';
}
export class TxFilterDto {
  @IsOptional() @Type(() => Number) @IsInt() itemId?: number;
  @IsOptional() @IsIn(['in', 'out']) type?: 'in' | 'out';
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
}
