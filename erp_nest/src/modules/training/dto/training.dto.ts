import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '../../../common/dto/validators.js';
import { EnrollmentStatus } from '../entities/training-enrollment.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateTrainingDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  provider?: string;

  @IsDateOnly()
  startDate: string;

  @IsDateOnly()
  endDate: string;
}

export class UpdateTrainingDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  provider?: string;

  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  @IsOptional()
  @IsDateOnly()
  endDate?: string;
}

/** Body of POST /api/trainings/:id/enrollments */
export class EnrollEmployeeDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;
}

export class UpdateEnrollmentDto {
  @IsEnum(EnrollmentStatus)
  status: EnrollmentStatus;

  /** Only for COMPLETED; defaults to today. */
  @IsOptional()
  @IsDateOnly()
  completedOn?: string;
}

/**
 * One person's training as the screens show it. The training itself is
 * found by title + start date (or created), so people attending the same
 * course share one training.
 */
export class CreateTrainingRecordDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  /** A manager, an executive or an outside trainer. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  trainer?: string;

  @IsDateOnly()
  startDate: string;

  @IsDateOnly()
  endDate: string;

  @IsOptional()
  @IsEnum(EnrollmentStatus)
  status?: EnrollmentStatus;
}

export class UpdateTrainingRecordDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  trainer?: string;

  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  @IsOptional()
  @IsDateOnly()
  endDate?: string;

  @IsOptional()
  @IsEnum(EnrollmentStatus)
  status?: EnrollmentStatus;

  @IsOptional()
  @IsDateOnly()
  completedOn?: string;
}

export class TrainingRecordQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId?: number;
}
