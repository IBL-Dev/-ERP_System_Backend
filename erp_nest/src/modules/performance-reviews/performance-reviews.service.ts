import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertDateOrder,
  assertEmployeeExists,
  isDuplicateEntry,
  personRef,
} from '../../common/utils/person.js';
import { User } from '../users/entities/user.entity.js';
import type {
  AdvanceReviewDto,
  CreateReviewCommentDto,
  CreateReviewDto,
  ReviewQueryDto,
  UpdateReviewDto,
} from './dto/performance-review.dto.js';
import { PerformanceReview } from './entities/performance-review.entity.js';
import type { ReviewStage } from './entities/performance-review.entity.js';
import { ReviewComment } from './entities/review-comment.entity.js';

const DUPLICATE = 'A review for this employee and period already exists';

const fullName = (user: User | null): string => {
  if (!user) return 'Unknown';
  const name = `${user.profile?.firstName ?? ''} ${user.profile?.lastName ?? ''}`.trim();
  return name || user.email;
};

const today = () => new Date().toISOString().slice(0, 10);

function toResponse(review: PerformanceReview, thread: ReviewComment[]) {
  return {
    id: review.id,
    employee: personRef(review.user),
    reviewer: personRef(review.reviewer),
    cycle: review.cycle,
    stage: review.stage,
    score: review.score,
    reviewDate: review.reviewDate,
    approvedBy: personRef(review.approver),
    commentThread: thread.map((c) => ({
      id: c.id,
      by: fullName(c.author),
      at: c.createdAt,
      text: c.text,
    })),
    // Phase 5 fields, kept for old rows.
    periodStart: review.periodStart,
    periodEnd: review.periodEnd,
    rating: review.rating,
    comments: review.comments,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

const RELATIONS = {
  user: { profile: true },
  reviewer: { profile: true },
  approver: { profile: true },
} as const;

@Injectable()
export class PerformanceReviewsService {
  constructor(
    @InjectRepository(PerformanceReview)
    private readonly reviews: Repository<PerformanceReview>,
    @InjectRepository(ReviewComment)
    private readonly thread: Repository<ReviewComment>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findAll(filter: ReviewQueryDto) {
    const reviews = await this.reviews.find({
      where: filter.employeeId !== undefined ? { userId: filter.employeeId } : {},
      relations: RELATIONS,
      order: { id: 'DESC' },
    });
    return this.withThreads(reviews);
  }

  async findOne(id: number) {
    return (await this.withThreads([await this.getOrFail(id)]))[0];
  }

  async create(dto: CreateReviewDto, actor: AuthenticatedUser) {
    const hasPeriod = dto.periodStart !== undefined && dto.periodEnd !== undefined;
    if (!dto.cycle && !hasPeriod) {
      throw new BadRequestException(
        'Send a cycle, or periodStart and periodEnd',
      );
    }
    if ((dto.periodStart === undefined) !== (dto.periodEnd === undefined)) {
      throw new BadRequestException('Send both periodStart and periodEnd');
    }
    if (dto.periodStart && dto.periodEnd) {
      assertDateOrder(dto.periodStart, dto.periodEnd, 'periodStart/periodEnd');
    }
    await assertEmployeeExists(this.users, dto.employeeId);
    this.assertNotSelf(dto.employeeId, actor);

    const score = dto.score ?? (dto.rating !== undefined ? dto.rating * 20 : undefined);
    const stage: ReviewStage =
      dto.stage ?? (score !== undefined ? 'completed' : 'self-review');
    if (stage === 'completed' && score === undefined) {
      throw new BadRequestException('A completed review needs a score');
    }
    await this.assertFree(dto.employeeId, dto.cycle, dto.periodStart, dto.periodEnd);

    try {
      const saved = await this.reviews.save(
        this.reviews.create({
          userId: dto.employeeId,
          reviewerId: actor.id,
          cycle: dto.cycle ?? null,
          stage,
          score: stage === 'completed' ? (score ?? null) : null,
          reviewDate:
            stage === 'completed' ? (dto.reviewDate ?? today()) : null,
          approvedBy: stage === 'completed' ? actor.id : null,
          periodStart: dto.periodStart ?? null,
          periodEnd: dto.periodEnd ?? null,
          rating: dto.rating ?? null,
          comments: dto.comments ?? null,
        }),
      );
      if (dto.comment) {
        await this.thread.save(
          this.thread.create({
            reviewId: saved.id,
            authorId: actor.id,
            text: dto.comment,
          }),
        );
      }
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
    if (periodStart && periodEnd) {
      assertDateOrder(periodStart, periodEnd, 'periodStart/periodEnd');
    }
    const cycle = dto.cycle ?? review.cycle;
    if (
      periodStart !== review.periodStart ||
      periodEnd !== review.periodEnd ||
      cycle !== review.cycle
    ) {
      await this.assertFree(
        review.userId,
        cycle ?? undefined,
        periodStart ?? undefined,
        periodEnd ?? undefined,
        id,
      );
    }
    review.periodStart = periodStart;
    review.periodEnd = periodEnd;
    review.cycle = cycle;
    if (dto.score !== undefined) review.score = dto.score;
    if (dto.reviewDate !== undefined) review.reviewDate = dto.reviewDate;
    if (dto.rating !== undefined) review.rating = dto.rating;
    if (dto.comments !== undefined) review.comments = dto.comments;
    await this.reviews.save(review);
    return this.findOne(id);
  }

  /** Moves a review to its next stage. The last step needs a score. */
  async advance(id: number, dto: AdvanceReviewDto, actor: AuthenticatedUser) {
    const review = await this.getOrFail(id);
    this.assertNotSelf(review.userId, actor);
    if (review.stage === 'completed') {
      throw new ConflictException('This review is already completed');
    }
    if (review.stage === 'self-review') {
      review.stage = 'manager-review';
    } else {
      if (dto.score === undefined) {
        throw new BadRequestException('A score is needed to complete a review');
      }
      review.stage = 'completed';
      review.score = dto.score;
      review.reviewDate = dto.reviewDate ?? today();
      review.approvedBy = actor.id;
    }
    await this.reviews.save(review);
    return this.findOne(id);
  }

  async addComment(
    id: number,
    dto: CreateReviewCommentDto,
    actor: AuthenticatedUser,
  ) {
    await this.getOrFail(id);
    await this.thread.save(
      this.thread.create({ reviewId: id, authorId: actor.id, text: dto.text }),
    );
    return this.findOne(id);
  }

  /** One review per employee and cycle (or period). */
  private async assertFree(
    userId: number,
    cycle?: string,
    periodStart?: string,
    periodEnd?: string,
    exceptId?: number,
  ) {
    const query = this.reviews
      .createQueryBuilder('r')
      .where('r.userId = :userId', { userId });
    if (cycle) {
      query.andWhere('r.cycle = :cycle', { cycle });
    } else {
      query.andWhere(
        'r.periodStart = :periodStart AND r.periodEnd = :periodEnd',
        { periodStart, periodEnd },
      );
    }
    if (exceptId !== undefined) query.andWhere('r.id != :exceptId', { exceptId });
    if (await query.getExists()) throw new ConflictException(DUPLICATE);
  }

  /** Nobody writes or edits a review of themselves. */
  private assertNotSelf(employeeId: number, actor: AuthenticatedUser) {
    if (employeeId === actor.id) {
      throw new BadRequestException('You cannot review yourself');
    }
  }

  private async withThreads(reviews: PerformanceReview[]) {
    if (reviews.length === 0) return [];
    const comments = await this.thread.find({
      where: { reviewId: In(reviews.map((r) => r.id)) },
      relations: { author: { profile: true } },
      order: { id: 'DESC' },
    });
    return reviews.map((r) =>
      toResponse(r, comments.filter((c) => c.reviewId === r.id)),
    );
  }

  private async getOrFail(id: number): Promise<PerformanceReview> {
    const review = await this.reviews.findOne({
      where: { id },
      relations: RELATIONS,
    });
    if (!review) throw new NotFoundException('Performance review not found');
    return review;
  }
}
