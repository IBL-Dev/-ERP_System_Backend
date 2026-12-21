import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { assertDateOrder, isDuplicateEntry } from '../../common/utils/person.js';
import type {
  CreatePayrollRunDto,
  UpdatePayrollRunStatusDto,
} from './dto/payroll-run.dto.js';
import { PayrollRun, PayrollRunStatus } from './entities/payroll-run.entity.js';

const DUPLICATE = 'A payroll run for this period already exists';

const toResponse = (run: PayrollRun) => ({
  id: run.id,
  periodStart: run.periodStart,
  periodEnd: run.periodEnd,
  status: run.status,
  totalPayout: run.totalPayout,
  createdAt: run.createdAt,
  updatedAt: run.updatedAt,
});

const NEXT: Record<PayrollRunStatus, PayrollRunStatus | null> = {
  [PayrollRunStatus.DRAFT]: PayrollRunStatus.FINALIZED,
  [PayrollRunStatus.FINALIZED]: PayrollRunStatus.PAID,
  [PayrollRunStatus.PAID]: null,
};

@Injectable()
export class PayrollRunsService {
  constructor(
    @InjectRepository(PayrollRun)
    private readonly runs: Repository<PayrollRun>,
  ) {}

  async findAll() {
    const rows = await this.runs.find({ order: { periodStart: 'DESC', id: 'DESC' } });
    return rows.map(toResponse);
  }

  async create(dto: CreatePayrollRunDto, actor: AuthenticatedUser) {
    assertDateOrder(dto.periodStart, dto.periodEnd, 'periodStart/periodEnd');
    if (
      await this.runs.existsBy({
        periodStart: dto.periodStart,
        periodEnd: dto.periodEnd,
      })
    ) {
      throw new ConflictException(DUPLICATE);
    }
    try {
      const saved = await this.runs.save(
        this.runs.create({
          periodStart: dto.periodStart,
          periodEnd: dto.periodEnd,
          createdBy: actor.id,
        }),
      );
      return toResponse(saved);
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(DUPLICATE);
      throw error;
    }
  }

  /** Moves a run one step forward. Nothing goes backwards. */
  async updateStatus(id: number, dto: UpdatePayrollRunStatusDto) {
    const run = await this.runs.findOneBy({ id });
    if (!run) throw new NotFoundException('Payroll run not found');
    if (NEXT[run.status] !== dto.status) {
      throw new ConflictException(
        `A ${run.status} payroll run cannot be changed to ${dto.status}`,
      );
    }
    if (dto.status === PayrollRunStatus.FINALIZED) {
      if (dto.totalPayout === undefined) {
        throw new BadRequestException('totalPayout is needed to finalize a run');
      }
      run.totalPayout = dto.totalPayout;
    } else if (dto.totalPayout !== undefined) {
      throw new BadRequestException(
        'totalPayout is fixed when the run is finalized',
      );
    }
    run.status = dto.status;
    return toResponse(await this.runs.save(run));
  }
}
