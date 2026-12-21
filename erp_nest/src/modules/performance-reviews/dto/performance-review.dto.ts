import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDateOnly } from '../../../common/dto/validators.js';
import { REVIEW_STAGES } from '../entities/performance-review.entity.js';
import type { ReviewStage } from '../entities/performance-review.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Screens send `cycle` (and optionally `stage`, `score`, `comment`).
 * The Phase 5 fields (periodStart, periodEnd, rating 1-5, comments) still work.
 */
export class CreateReviewDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;

  /** For example "H2 2026". Required unless periodStart and periodEnd are sent. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  cycle?: string;

  /** Default: "completed" when a score or rating is sent, otherwise "self-review". */
  @IsOptional()
  @IsIn(REVIEW_STAGES)
  stage?: ReviewStage;

  /** 0 (lowest) to 100 (highest). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  score?: number;

  @IsOptional()
  @IsDateOnly()
  reviewDate?: string;

  /** First entry of the comment thread. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  comment?: string;

  // ---- Phase 5 fields ----
  @IsOptional()
  @IsDateOnly()
  periodStart?: string;

  @IsOptional()
  @IsDateOnly()
  periodEnd?: string;

  /** 1 (lowest) to 5 (highest). */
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

/** The employee and the reviewer of a review cannot be changed. */
export class UpdateReviewDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  cycle?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  score?: number;

  @IsOptional()
  @IsDateOnly()
  reviewDate?: string;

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

/** self-review -> manager-review -> completed (the last step needs a score). */
export class AdvanceReviewDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  score?: number;

  @IsOptional()
  @IsDateOnly()
  reviewDate?: string;
}

export class CreateReviewCommentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text: string;
}

export class ReviewQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId?: number;
}
