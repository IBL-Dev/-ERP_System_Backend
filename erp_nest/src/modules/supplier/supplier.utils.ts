import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { EntityManager, EntityTarget, FindManyOptions, FindOptionsWhere, ObjectLiteral } from 'typeorm';
import { Like } from 'typeorm';
import type { ListQuery } from './dto/supplier.dto.js';

export const round2 = (n: number) => Math.round(n * 100) / 100;
export const round1 = (n: number) => Math.round(n * 10) / 10;
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
export const bad = (message: string): never => {
  throw new BadRequestException(message);
};

export async function findOr404<T extends ObjectLiteral>(m: EntityManager, entity: EntityTarget<T>, id: number, label: string, options: Omit<FindManyOptions<T>, 'where'> = {}): Promise<T> {
  const found = await m.findOne(entity, { ...options, where: { id } as unknown as FindOptionsWhere<T> });
  if (!found) throw new NotFoundException(`${label} not found`);
  return found;
}

/** Row lock: concurrent requests on the same record wait for each other. */
export const lock = <T extends ObjectLiteral>(m: EntityManager, entity: EntityTarget<T>, id: number, label: string) =>
  findOr404(m, entity, id, label, { lock: { mode: 'pessimistic_write' } });

/** Paging, sorting and search shared by every list. `sortable` and `searchable` are allow-lists of column properties. */
export async function paginate<T extends ObjectLiteral>(
  m: EntityManager,
  entity: EntityTarget<T>,
  q: ListQuery,
  options: { where?: object; searchable?: string[]; sortable: string[]; relations?: object },
) {
  const sort = q.sort ?? options.sortable[0];
  if (!options.sortable.includes(sort)) bad(`sort must be one of: ${options.sortable.join(', ')}`);
  const base = options.where ?? {};
  const where = q.search && options.searchable?.length
    ? options.searchable.map((column) => ({ ...base, [column]: Like(`%${q.search!.replace(/[\\%_]/g, '\\$&')}%`) }))
    : base;
  const [items, total] = await m.findAndCount(entity, {
    where: where as FindOptionsWhere<T>,
    relations: options.relations as FindManyOptions<T>['relations'],
    order: { [sort]: q.order, ...(sort === 'id' ? {} : { id: q.order }) } as FindManyOptions<T>['order'],
    skip: (q.page - 1) * q.limit,
    take: q.limit,
  });
  return { items, total, page: q.page, limit: q.limit };
}
