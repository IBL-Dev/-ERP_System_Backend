import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertDateOrder,
  assertEmployeeExists,
  isDuplicateEntry,
  personRef,
} from '../../common/utils/person.js';
import { User } from '../users/entities/user.entity.js';
import type {
  CreateReviewDto,
  ReviewQueryDto,
  UpdateReviewDto,
} from './dto/performance-review.dto.js';
import { PerformanceReview } from './entities/performance-review.entity.js';

const DUPLICATE = 'A review for this employee and period already exists';

const toResponse = (review: PerformanceReview) => ({
  id: review.id,
  employee: personRef(review.user),
  reviewer: personRef(review.reviewer),
  periodStart: review.periodStart,
  periodEnd: review.periodEnd,
  rating: review.rating,
  comments: review.comments,
  createdAt: review.createdAt,
  updatedAt: review.updatedAt,
});

@Injectable()
export class PerformanceReviewsService {
  constructor(
    @InjectRepository(PerformanceReview)
    private readonly reviews: Repository<PerformanceReview>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findAll(filter: ReviewQueryDto) {
    const reviews = await this.reviews.find({
      where: filter.employeeId !== undefined ? { userId: filter.employeeId } : {},
      relations: {
        user: { profile: true },
        reviewer: { profile: true },
      },
      order: { periodEnd: 'DESC', id: 'DESC' },
    });
    return reviews.map(toResponse);
  }

  async findOne(id: number) {
    return toResponse(await this.getOrFail(id));
  }

  async create(dto: CreateReviewDto, actor: AuthenticatedUser) {
    assertDateOrder(dto.periodStart, dto.periodEnd, 'periodStart/periodEnd');
    await assertEmployeeExists(this.users, dto.employeeId);
    this.assertNotSelf(dto.employeeId, actor);
    if (
      await this.reviews.existsBy({
        userId: dto.employeeId,
        periodStart: dto.periodStart,
        periodEnd: dto.periodEnd,
      })
    ) {
      throw new ConflictException(DUPLICATE);
    }
    try {
      const saved = await this.reviews.save(
        this.reviews.create({
          userId: dto.employeeId,
          reviewerId: actor.id,
          periodStart: dto.periodStart,
          periodEnd: dto.periodEnd,
          rating: dto.rating,
          comments: dto.comments ?? null,
        }),
      );
      return this.findOne(saved.id);
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(DUPLICATE);
      throw error;
    }
  }

  async update(id: number, dto: UpdateReviewDto, actor: AuthenticatedUser) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const review = await this.getOrFail(id);
    this.assertNotSelf(review.userId, actor);
    const periodStart = dto.periodStart ?? review.periodStart;
    const periodEnd = dto.periodEnd ?? review.periodEnd;
    assertDateOrder(periodStart, periodEnd, 'periodStart/periodEnd');
    if (periodStart !== review.periodStart || periodEnd !== review.periodEnd) {
      const taken = await this.reviews.existsBy({
        userId: review.userId,
        periodStart,
        periodEnd,
      });
      if (taken) throw new ConflictException(DUPLICATE);
    }
    review.periodStart = periodStart;
    review.periodEnd = periodEnd;
    if (dto.rating !== undefined) review.rating = dto.rating;
    if (dto.comments !== undefined) review.comments = dto.comments;
    await this.reviews.save(review);
    return this.findOne(id);
  }

  /** Nobody writes or edits a review of themselves. */
  private assertNotSelf(employeeId: number, actor: AuthenticatedUser) {
    if (employeeId === actor.id) {
      throw new BadRequestException('You cannot review yourself');
    }
  }

  private async getOrFail(id: number): Promise<PerformanceReview> {
    const review = await this.reviews.findOne({
      where: { id },
      relations: {
        user: { profile: true },
        reviewer: { profile: true },
      },
    });
    if (!review) throw new NotFoundException('Performance review not found');
    return review;
  }
}
