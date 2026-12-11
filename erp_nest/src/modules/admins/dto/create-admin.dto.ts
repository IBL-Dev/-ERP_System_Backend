import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Body of POST /api/admins.
 * There is deliberately no roleId and no departmentId: the role is always
 * "admin" and the department is always the Administration department. The
 * global ValidationPipe (forbidNonWhitelisted) rejects both if a client
 * sends them.
 */
export class CreateAdminDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(100)
  email: string;

  // bcrypt only uses the first 72 bytes, so that is the upper limit.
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

  @IsOptional()
  @Transform(trim)
  @Matches(/^[0-9+()\-\s]{7,20}$/, {
    message: 'phone must contain 7-20 digits, spaces or + - ( )',
  })
  phone?: string;

  /** Format: YYYY-MM-DD */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hireDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  hireDate?: string;
}
