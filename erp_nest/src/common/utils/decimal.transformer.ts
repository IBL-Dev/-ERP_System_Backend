import type { ValueTransformer } from 'typeorm';

/** MySQL returns DECIMAL as a string; the API returns numbers. */
export const decimalTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};
