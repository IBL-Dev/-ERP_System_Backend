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
