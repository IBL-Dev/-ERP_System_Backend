import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsDateOnly, IsTimeOnly } from '../../../common/dto/validators.js';
import { EmployeeDateFilterDto } from '../../../common/dto/list-filters.dto.js';
import { AttendanceStatus } from '../entities/attendance-record.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateAttendanceDto {
  /** users.id of the employee (from GET /api/employees). */
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;

  @IsDateOnly()
  workDate: string;

  @IsOptional()
  @IsTimeOnly()
  checkIn?: string;

  @IsOptional()
  @IsTimeOnly()
  checkOut?: string;

  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  notes?: string;
}

/** The employee and the date of a record cannot be changed. */
export class UpdateAttendanceDto {
  @IsOptional()
  @IsTimeOnly()
  checkIn?: string;

  @IsOptional()
  @IsTimeOnly()
  checkOut?: string;

  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  notes?: string;
}

export class AttendanceQueryDto extends EmployeeDateFilterDto {
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;
}
