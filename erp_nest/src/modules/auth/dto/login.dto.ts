import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(100)
  email: string;

  // bcrypt only uses the first 72 bytes, so longer passwords are not accepted.
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}
