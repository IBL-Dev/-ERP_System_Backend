import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/** A calendar date written as YYYY-MM-DD. */
export const IsDateOnly = () =>
  applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'must be a date: YYYY-MM-DD' }),
    IsISO8601({ strict: true }),
  );

/** A time of day written as HH:mm or HH:mm:ss (24 hour). */
export const IsTimeOnly = () =>
  applyDecorators(
    Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
      message: 'must be a time: HH:mm or HH:mm:ss',
    }),
  );
