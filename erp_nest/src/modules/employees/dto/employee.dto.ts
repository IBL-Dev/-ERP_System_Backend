import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsNumber,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsDateOnly } from '../../../common/dto/validators.js';
import { UserProfileStatus } from '../../users/enums/user-profile-status.enum.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const CONTRACT_TYPES = ['permanent', 'fixed-term', 'probation'] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

const PHONE = /^[0-9+()\-\s]{7,20}$/;
const PHONE_MESSAGE = 'phone must contain 7-20 digits, spaces or + - ( )';

export class CreateEmployeeDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(100)
  email: string;

  // bcrypt only uses the first 72 bytes.
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  /** Id of an existing role (not super_admin or admin; see EmployeesService). */
  @IsInt()
  @IsPositive()
  roleId: number;

  @IsOptional()
  @Transform(trim)
  @Matches(PHONE, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  departmentId?: number;

  @IsOptional()
  @IsDateOnly()
  hireDate?: string;

  /** users.id of the Reporting Person (from GET /api/employees). */
  @IsOptional()
  @IsInt()
  @IsPositive()
  reportingManagerId?: number;

  @IsOptional()
  @IsInt()
  @IsPositive()
  shiftId?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  emergencyContact?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  positionId?: number;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @IsDateOnly()
  dateOfBirth?: string;

  @IsOptional()
  @IsIn(CONTRACT_TYPES)
  contractType?: ContractType;

  @IsOptional()
  @IsDateOnly()
  contractStart?: string;

  @IsOptional()
  @IsDateOnly()
  contractEnd?: string;

  /** Starting monthly basic salary. Only Hr_manager, Hr_executive and Super Admin may set it. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  salary?: number;
}

/** Email, password and role are not changed here. null clears a link. */
export class UpdateEmployeeDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @Transform(trim)
  @Matches(PHONE, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  departmentId?: number;

  @IsOptional()
  @IsDateOnly()
  hireDate?: string;

  @IsOptional()
  @IsEnum(UserProfileStatus)
  status?: UserProfileStatus;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  emergencyContact?: string;

  /** null removes the Reporting Person. */
  @IsOptional()
  @IsInt()
  @IsPositive()
  reportingManagerId?: number | null;

  /** null removes the shift. */
  @IsOptional()
  @IsInt()
  @IsPositive()
  shiftId?: number | null;

  /** null removes the position. */
  @IsOptional()
  @IsInt()
  @IsPositive()
  positionId?: number | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @IsDateOnly()
  dateOfBirth?: string;

  @IsOptional()
  @IsIn(CONTRACT_TYPES)
  contractType?: ContractType;

  @IsOptional()
  @IsDateOnly()
  contractStart?: string;

  /** null makes the contract open-ended. */
  @IsOptional()
  @IsDateOnly()
  contractEnd?: string | null;
}

export class EmployeeQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  departmentId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  reportingManagerId?: number;

  @IsOptional()
  @IsEnum(UserProfileStatus)
  status?: UserProfileStatus;

  /** Matches name or email. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class CreateSalaryChangeDto {
  @IsDateOnly()
  effectiveDate: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  reason: string;
}
