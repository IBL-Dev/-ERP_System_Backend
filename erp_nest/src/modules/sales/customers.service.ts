import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Not } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import type { CommunicationDto, ContactDto, ContactPatch, CustomerDto, CustomerPatch, ListQuery } from './dto/sales.dto.js';
import { Communication, Customer, CustomerContact, Quotation, SalesOrder } from './entities/sales.entities.js';

@Injectable()
export class CustomersService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(q: ListQuery) {
    const qb = this.db.getRepository(Customer).createQueryBuilder('c').leftJoinAndSelect('c.contacts', 'p');
    if (q.search) {
      qb.andWhere('(c.companyName LIKE :s OR c.customerCode LIKE :s OR c.email LIKE :s OR p.contactName LIKE :s)', { s: `%${q.search}%` });
    }
    if (q.status) qb.andWhere('c.status = :status', { status: q.status });
    const sort = q.sort === 'companyName' || q.sort === 'customerCode' ? q.sort : 'id';
    const [items, total] = await qb.orderBy(`c.${sort}`, q.order).skip((q.page - 1) * q.limit).take(q.limit).getManyAndCount();
    return { items, total, page: q.page, limit: q.limit };
  }

  async get(id: number, m: EntityManager = this.db.manager) {
    const found = await m.findOne(Customer, { where: { id }, relations: { contacts: true } });
    if (!found) throw new NotFoundException('Customer not found');
    return found;
  }

  private async assertEmailFree(email: string | null | undefined, id?: number) {
    if (!email) return;
    const where = id ? { email, id: Not(id) } : { email };
    if (await this.db.getRepository(Customer).existsBy(where)) throw new ConflictException('A customer with this email already exists');
  }

  async create({ contactName, ...dto }: CustomerDto, by: string) {
    await this.assertEmailFree(dto.email);
    return this.db.transaction(async (m) => {
      const saved = await m.save(m.create(Customer, { ...dto, accountManager: by, customerCode: randomUUID() }));
      await m.update(Customer, saved.id, { customerCode: `C-${String(saved.id).padStart(3, '0')}` });
      await m.save(m.create(CustomerContact, {
        customerId: saved.id, contactName, email: dto.email, phone: dto.phone, isPrimary: true,
      }));
      return this.get(saved.id, m);
    });
  }

  async update(id: number, dto: CustomerPatch) {
    await this.get(id);
    await this.assertEmailFree(dto.email, id);
    if (Object.values(dto).some((v) => v !== undefined)) await this.db.getRepository(Customer).update(id, { ...dto });
    return this.get(id);
  }

  async remove(id: number) {
    await this.get(id);
    const used =
      (await this.db.getRepository(Quotation).existsBy({ customerId: id })) ||
      (await this.db.getRepository(SalesOrder).existsBy({ customerId: id })) ||
      (await this.db.getRepository(Communication).existsBy({ customerId: id }));
    if (used) throw new ConflictException('This customer has history. Deactivate it instead.');
    await this.db.getRepository(Customer).delete(id);
  }

  // ---- contacts ----
  async contacts(customerId: number) {
    await this.get(customerId);
    return this.db.getRepository(CustomerContact).find({ where: { customerId }, order: { isPrimary: 'DESC', id: 'ASC' } });
  }
  async contact(id: number) {
    const found = await this.db.getRepository(CustomerContact).findOneBy({ id });
    if (!found) throw new NotFoundException('Contact not found');
    return found;
  }
  async addContact(customerId: number, dto: ContactDto) {
    await this.get(customerId);
    const repo = this.db.getRepository(CustomerContact);
    const isPrimary = !(await repo.existsBy({ customerId, isPrimary: true }));
    return repo.save(repo.create({ ...dto, customerId, isPrimary }));
  }
  async updateContact(id: number, dto: ContactPatch) {
    await this.contact(id);
    if (Object.values(dto).some((v) => v !== undefined)) await this.db.getRepository(CustomerContact).update(id, { ...dto });
    return this.contact(id);
  }
  async setPrimary(id: number) {
    const contact = await this.contact(id);
    await this.db.transaction(async (m) => {
      await m.update(CustomerContact, { customerId: contact.customerId }, { isPrimary: false });
      await m.update(CustomerContact, id, { isPrimary: true });
    });
    return this.contact(id);
  }
  async removeContact(id: number) {
    const contact = await this.contact(id);
    if (contact.isPrimary) throw new ConflictException('Choose another primary contact before deleting this one');
    await this.db.getRepository(CustomerContact).delete(id);
  }

  // ---- communication log ----
  communications() {
    return this.db.getRepository(Communication).find({ order: { id: 'DESC' }, take: 1000 });
  }
  async log(customerId: number, dto: CommunicationDto, by: string) {
    await this.get(customerId);
    const repo = this.db.getRepository(Communication);
    return repo.save(repo.create({ ...dto, customerId, loggedBy: by }));
  }
}
