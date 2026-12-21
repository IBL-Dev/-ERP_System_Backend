import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDateOnly } from '../../../common/dto/validators.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateReviewDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;

  @IsDateOnly()
  periodStart: string;

  @IsDateOnly()
  periodEnd: string;

  /** 1 (lowest) to 5 (highest). */
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  comments?: string;
}

/** The employee and the reviewer of a review cannot be changed. */
export class UpdateReviewDto {
  @IsOptional()
  @IsDateOnly()
  periodStart?: string;

  @IsOptional()
  @IsDateOnly()
  periodEnd?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  comments?: string;
}

export class ReviewQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId?: number;
}
