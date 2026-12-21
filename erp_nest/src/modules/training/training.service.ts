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
  CreateTrainingDto,
  CreateTrainingRecordDto,
  EnrollEmployeeDto,
  TrainingRecordQueryDto,
  UpdateTrainingRecordDto,
  UpdateEnrollmentDto,
  UpdateTrainingDto,
} from './dto/training.dto.js';
import {
  EnrollmentStatus,
  TrainingEnrollment,
} from './entities/training-enrollment.entity.js';
import { Training } from './entities/training.entity.js';

const DUPLICATE = 'A training with this title and start date already exists';

const toTraining = (training: Training) => ({
  id: training.id,
  title: training.title,
  description: training.description,
  provider: training.provider,
  startDate: training.startDate,
  endDate: training.endDate,
  createdBy: training.createdBy,
  createdAt: training.createdAt,
  updatedAt: training.updatedAt,
});

const toParticipant = (enrollment: TrainingEnrollment) => ({
  id: enrollment.id,
  employee: personRef(enrollment.user),
  status: enrollment.status,
  completedOn: enrollment.completedOn,
});

const toRecord = (enrollment: TrainingEnrollment) => ({
  id: enrollment.id,
  trainingId: enrollment.trainingId,
  employee: personRef(enrollment.user),
  name: enrollment.training.title,
  description: enrollment.training.description,
  trainer: enrollment.training.provider,
  startDate: enrollment.training.startDate,
  endDate: enrollment.training.endDate,
  status: enrollment.status,
  completedOn: enrollment.completedOn,
});

const today = () => new Date().toISOString().slice(0, 10);

@Injectable()
export class TrainingService {
  constructor(
    @InjectRepository(Training)
    private readonly trainings: Repository<Training>,
    @InjectRepository(TrainingEnrollment)
    private readonly enrollments: Repository<TrainingEnrollment>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findAll() {
    const rows = await this.trainings.find({
      relations: { enrollments: true },
      order: { startDate: 'DESC', id: 'DESC' },
    });
    return rows.map((training) => ({
      ...toTraining(training),
      participantCount: training.enrollments.length,
    }));
  }

  /** The training with everyone enrolled in it. */
  async findOne(id: number) {
    const training = await this.trainings.findOne({
      where: { id },
      relations: { enrollments: { user: { profile: true } } },
    });
    if (!training) throw new NotFoundException('Training not found');
    return {
      ...toTraining(training),
      participants: training.enrollments.map(toParticipant),
    };
  }

  async create(dto: CreateTrainingDto, actor: AuthenticatedUser) {
    assertDateOrder(dto.startDate, dto.endDate, 'startDate/endDate');
    await this.assertUnique(dto.title, dto.startDate);
    try {
      const saved = await this.trainings.save(
        this.trainings.create({
          title: dto.title,
          description: dto.description ?? null,
          provider: dto.provider ?? null,
          startDate: dto.startDate,
          endDate: dto.endDate,
          createdBy: actor.id,
        }),
      );
      return await this.findOne(saved.id);
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(DUPLICATE);
      throw error;
    }
  }

  async update(id: number, dto: UpdateTrainingDto) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const training = await this.trainings.findOneBy({ id });
    if (!training) throw new NotFoundException('Training not found');

    const title = dto.title ?? training.title;
    const startDate = dto.startDate ?? training.startDate;
    const endDate = dto.endDate ?? training.endDate;
    assertDateOrder(startDate, endDate, 'startDate/endDate');
    if (title !== training.title || startDate !== training.startDate) {
      await this.assertUnique(title, startDate, id);
    }
    training.title = title;
    training.startDate = startDate;
    training.endDate = endDate;
    if (dto.description !== undefined) training.description = dto.description;
    if (dto.provider !== undefined) training.provider = dto.provider;
    try {
      await this.trainings.save(training);
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(DUPLICATE);
      throw error;
    }
    return this.findOne(id);
  }

  async enroll(trainingId: number, dto: EnrollEmployeeDto) {
    if (!(await this.trainings.existsBy({ id: trainingId }))) {
      throw new NotFoundException('Training not found');
    }
    await assertEmployeeExists(this.users, dto.employeeId);
    const duplicate = 'This employee is already enrolled in this training';
    if (
      await this.enrollments.existsBy({ trainingId, userId: dto.employeeId })
    ) {
      throw new ConflictException(duplicate);
    }
    try {
      await this.enrollments.save(
        this.enrollments.create({ trainingId, userId: dto.employeeId }),
      );
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(duplicate);
      throw error;
    }
    return this.findOne(trainingId);
  }

  async updateEnrollment(
    trainingId: number,
    enrollmentId: number,
    dto: UpdateEnrollmentDto,
  ) {
    const enrollment = await this.enrollments.findOneBy({
      id: enrollmentId,
      trainingId,
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    if (dto.completedOn && dto.status !== EnrollmentStatus.COMPLETED) {
      throw new BadRequestException(
        'completedOn can only be set when the status is COMPLETED',
      );
    }
    enrollment.status = dto.status;
    enrollment.completedOn =
      dto.status === EnrollmentStatus.COMPLETED
        ? (dto.completedOn ?? today())
        : null;
    await this.enrollments.save(enrollment);
    return this.findOne(trainingId);
  }

  /** Every training one employee is (or was) enrolled in. */
  async findByEmployee(employeeId: number) {
    await assertEmployeeExists(this.users, employeeId);
    const rows = await this.enrollments.find({
      where: { userId: employeeId },
      relations: { training: true },
      order: { id: 'DESC' },
    });
    return rows.map((enrollment) => ({
      enrollmentId: enrollment.id,
      status: enrollment.status,
      completedOn: enrollment.completedOn,
      training: toTraining(enrollment.training),
    }));
  }

  private async assertUnique(title: string, startDate: string, exceptId?: number) {
    const found = await this.trainings.findOneBy({ title, startDate });
    if (found && found.id !== exceptId) throw new ConflictException(DUPLICATE);
  }

  // ---- one record per employee (what the Training screen shows) ----

  async findRecords(filter: TrainingRecordQueryDto) {
    const rows = await this.enrollments.find({
      where: filter.employeeId !== undefined ? { userId: filter.employeeId } : {},
      relations: { training: true, user: { profile: true } },
      order: { id: 'DESC' },
    });
    return rows.map(toRecord);
  }

  async createRecord(dto: CreateTrainingRecordDto, actor: AuthenticatedUser) {
    assertDateOrder(dto.startDate, dto.endDate, 'startDate/endDate');
    await assertEmployeeExists(this.users, dto.employeeId);
    const training = await this.findOrCreateTraining(
      {
        title: dto.name,
        description: dto.description ?? null,
        provider: dto.trainer ?? null,
        startDate: dto.startDate,
        endDate: dto.endDate,
      },
      actor.id,
    );
    if (
      await this.enrollments.existsBy({
        trainingId: training.id,
        userId: dto.employeeId,
      })
    ) {
      throw new ConflictException(
        'This employee is already enrolled in this training',
      );
    }
    const status = dto.status ?? EnrollmentStatus.SCHEDULED;
    const saved = await this.enrollments.save(
      this.enrollments.create({
        trainingId: training.id,
        userId: dto.employeeId,
        status,
        completedOn: status === EnrollmentStatus.COMPLETED ? today() : null,
      }),
    );
    return this.getRecord(saved.id);
  }

  async updateRecord(
    enrollmentId: number,
    dto: UpdateTrainingRecordDto,
    actor: AuthenticatedUser,
  ) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to update');
    }
    const enrollment = await this.enrollments.findOne({
      where: { id: enrollmentId },
      relations: { training: true },
    });
    if (!enrollment) throw new NotFoundException('Training record not found');
    if (dto.completedOn && dto.status !== EnrollmentStatus.COMPLETED) {
      throw new BadRequestException(
        'completedOn can only be set when the status is COMPLETED',
      );
    }

    const current = enrollment.training;
    const next = {
      title: dto.name ?? current.title,
      description:
        dto.description !== undefined ? dto.description : current.description,
      provider: dto.trainer !== undefined ? dto.trainer : current.provider,
      startDate: dto.startDate ?? current.startDate,
      endDate: dto.endDate ?? current.endDate,
    };
    assertDateOrder(next.startDate, next.endDate, 'startDate/endDate');
    const changed =
      next.title !== current.title ||
      next.description !== current.description ||
      next.provider !== current.provider ||
      next.startDate !== current.startDate ||
      next.endDate !== current.endDate;

    if (changed) {
      const sharedWith = await this.enrollments.countBy({
        trainingId: current.id,
      });
      if (sharedWith > 1) {
        // Others attend the same training: move only this person to a
        // training with the new details.
        const target = await this.findOrCreateTraining(next, actor.id);
        if (
          target.id !== current.id &&
          (await this.enrollments.existsBy({
            trainingId: target.id,
            userId: enrollment.userId,
          }))
        ) {
          throw new ConflictException(
            'This employee is already enrolled in that training',
          );
        }
        enrollment.trainingId = target.id;
      } else {
        const clash = await this.trainings.findOneBy({
          title: next.title,
          startDate: next.startDate,
        });
        if (clash && clash.id !== current.id) {
          throw new ConflictException(DUPLICATE);
        }
        Object.assign(current, next);
        await this.trainings.save(current);
      }
    }

    if (dto.status !== undefined) {
      enrollment.status = dto.status;
      enrollment.completedOn =
        dto.status === EnrollmentStatus.COMPLETED
          ? (dto.completedOn ?? enrollment.completedOn ?? today())
          : null;
    }
    // `training` is a loaded relation; the foreign key column is what is saved.
    await this.enrollments.update(enrollment.id, {
      trainingId: enrollment.trainingId,
      status: enrollment.status,
      completedOn: enrollment.completedOn,
    });
    return this.getRecord(enrollmentId);
  }

  private async getRecord(enrollmentId: number) {
    const row = await this.enrollments.findOne({
      where: { id: enrollmentId },
      relations: { training: true, user: { profile: true } },
    });
    if (!row) throw new NotFoundException('Training record not found');
    return toRecord(row);
  }

  private async findOrCreateTraining(
    details: {
      title: string;
      description: string | null;
      provider: string | null;
      startDate: string;
      endDate: string;
    },
    actorId: number,
  ): Promise<Training> {
    const found = await this.trainings.findOneBy({
      title: details.title,
      startDate: details.startDate,
    });
    if (found) return found;
    try {
      return await this.trainings.save(
        this.trainings.create({ ...details, createdBy: actorId }),
      );
    } catch (error) {
      if (isDuplicateEntry(error)) throw new ConflictException(DUPLICATE);
      throw error;
    }
  }
}
