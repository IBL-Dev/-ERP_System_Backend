import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, Min } from 'class-validator';
import { IsDateOnly } from '../../../common/dto/validators.js';
import { PayrollRunStatus } from '../entities/payroll-run.entity.js';

export class CreatePayrollRunDto {
  @IsDateOnly()
  periodStart: string;

  @IsDateOnly()
  periodEnd: string;
}

/** DRAFT -> FINALIZED -> PAID. FINALIZED needs the total to fix. */
export class UpdatePayrollRunStatusDto {
  @IsEnum(PayrollRunStatus)
  status: PayrollRunStatus;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  totalPayout?: number;
}
