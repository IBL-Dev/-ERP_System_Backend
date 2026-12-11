import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Body of PATCH /api/admins/:id. Every field is optional, but at least one
 * must be sent. Email, password and role are intentionally not here: the
 * ValidationPipe rejects them as unknown fields.
 */
export class UpdateAdminDto {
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
  @Matches(/^[0-9+()\-\s]{7,20}$/, {
    message: 'phone must contain 7-20 digits, spaces or + - ( )',
  })
  phone?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  departmentId?: number;

  /** Format: YYYY-MM-DD */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hireDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  hireDate?: string;

  /** Account active status (users.is_active). */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
