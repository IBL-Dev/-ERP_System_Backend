import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { EmployeeDateFilterDto } from '../../../common/dto/list-filters.dto.js';
import { IsDateOnly } from '../../../common/dto/validators.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateOvertimeDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;

  @IsDateOnly()
  workDate: string;

  /** Overtime hours: 0.25 to 24, at most two decimals. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.25)
  @Max(24)
  hours: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  reason?: string;
}

/** The employee of a record cannot be changed. */
export class UpdateOvertimeDto {
  @IsOptional()
  @IsDateOnly()
  workDate?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.25)
  @Max(24)
  hours?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class OvertimeQueryDto extends EmployeeDateFilterDto {}
