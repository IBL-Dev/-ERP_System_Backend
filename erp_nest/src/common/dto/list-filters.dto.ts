import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive } from 'class-validator';
import { IsDateOnly } from './validators.js';

/** Query string shared by the list endpoints: ?employeeId=&from=&to= */
export class EmployeeDateFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId?: number;

  /** From date, YYYY-MM-DD (inclusive). */
  @IsOptional()
  @IsDateOnly()
  from?: string;

  /** To date, YYYY-MM-DD (inclusive). */
  @IsOptional()
  @IsDateOnly()
  to?: string;
}
