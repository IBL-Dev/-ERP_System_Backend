import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { EmployeeDateFilterDto } from '../../../common/dto/list-filters.dto.js';
import { IsDateOnly } from '../../../common/dto/validators.js';
import { LeaveStatus, LeaveType } from '../entities/leave-request.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateLeaveDto {
  /** users.id of the employee the leave is for (from GET /api/employees). */
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;

  @IsEnum(LeaveType)
  leaveType: LeaveType;

  @IsDateOnly()
  startDate: string;

  @IsDateOnly()
  endDate: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  reason?: string;
}

/** Only a PENDING request can be edited; the employee cannot be changed. */
export class UpdateLeaveDto {
  @IsOptional()
  @IsEnum(LeaveType)
  leaveType?: LeaveType;

  @IsOptional()
  @IsDateOnly()
  startDate?: string;

  @IsOptional()
  @IsDateOnly()
  endDate?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  reason?: string;
}

/** Body of approve / reject. */
export class LeaveDecisionDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class LeaveQueryDto extends EmployeeDateFilterDto {
  @IsOptional()
  @IsEnum(LeaveStatus)
  status?: LeaveStatus;
}
