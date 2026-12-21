import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { assertDateOrder, personRef } from '../../common/utils/person.js';
import type { PayrollQueryDto } from './dto/payroll.dto.js';
import { PayrollRecord } from './entities/payroll-record.entity.js';

const toResponse = (record: PayrollRecord) => ({
  id: record.id,
  employee: personRef(record.user),
  periodStart: record.periodStart,
  periodEnd: record.periodEnd,
  basicSalary: record.basicSalary,
  allowances: record.allowances,
  deductions: record.deductions,
  netSalary: record.netSalary,
  paidOn: record.paidOn,
});

/** Read-only: this service has no create, update or delete. */
@Injectable()
export class PayrollService {
  constructor(
    @InjectRepository(PayrollRecord)
    private readonly records: Repository<PayrollRecord>,
  ) {}

  async findAll(filter: PayrollQueryDto) {
    if (filter.from && filter.to) assertDateOrder(filter.from, filter.to, 'from/to');
    const query = this.records
      .createQueryBuilder('record')
      .innerJoinAndSelect('record.user', 'user')
      .leftJoinAndSelect('user.profile', 'profile')
      .orderBy('record.periodEnd', 'DESC')
      .addOrderBy('record.id', 'DESC');
    if (filter.employeeId !== undefined) {
      query.andWhere('record.userId = :employeeId', {
        employeeId: filter.employeeId,
      });
    }
    if (filter.from) query.andWhere('record.periodEnd >= :from', { from: filter.from });
    if (filter.to) query.andWhere('record.periodStart <= :to', { to: filter.to });
    return (await query.getMany()).map(toResponse);
  }

  async findOne(id: number) {
    const record = await this.records.findOne({
      where: { id },
      relations: { user: { profile: true } },
    });
    if (!record) throw new NotFoundException('Payroll record not found');
    return toResponse(record);
  }
}
