import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  Max,
  Min,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '../../../common/dto/validators.js';
import { GoalStatus } from '../entities/goal.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateGoalDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsDateOnly()
  targetDate?: string;

  /** Optional starting to-do list. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((v) => (typeof v === 'string' ? v.trim() : v))
      : value,
  )
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(255, { each: true })
  tasks?: string[];
}

/** The employee cannot be changed; the status has its own endpoint. */
export class UpdateGoalDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsDateOnly()
  targetDate?: string;
}

export class UpdateGoalStatusDto {
  @IsEnum(GoalStatus)
  status: GoalStatus;
}

export class GoalQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  employeeId?: number;

  @IsOptional()
  @IsEnum(GoalStatus)
  status?: GoalStatus;
}

/** Only for a goal without a to-do list; otherwise progress follows the tasks. */
export class UpdateGoalProgressDto {
  @IsInt()
  @Min(0)
  @Max(100)
  progress: number;
}

export class CreateGoalTaskDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  text: string;
}

export class UpdateGoalTaskDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  text?: string;

  @IsOptional()
  @IsBoolean()
  done?: boolean;
}

export class CreateGoalCommentDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text: string;
}
