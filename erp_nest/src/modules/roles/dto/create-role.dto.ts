import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength } from 'class-validator';

/** Body of POST /api/roles. */
export class CreateRoleDto {
  // Same style as the existing roles: letters, digits and underscores,
  // starting with a letter. roles.name is VARCHAR(50).
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(50)
  @Matches(/^[A-Za-z][A-Za-z0-9_]{1,49}$/, {
    message:
      'name must be 2-50 characters: letters, digits or underscore, starting with a letter',
  })
  name: string;
}
