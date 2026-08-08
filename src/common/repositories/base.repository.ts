import { Logger } from '@nestjs/common';
import { IRepository } from '../interfaces/repository.interface';

/**
 * Abstract base repository implementing the Repository Pattern.
 * Domain repositories extend this and inject PrismaService for data access.
 *
 * SOLID:
 * - Single Responsibility: data access only
 * - Open/Closed: extend for new entities without modifying this class
 * - Liskov Substitution: concrete repos are interchangeable via IRepository
 * - Interface Segregation: consumers depend on IRepository
 * - Dependency Inversion: high-level modules depend on abstractions
 */
export abstract class BaseRepository<
  T,
  CreateInput = Partial<T>,
  UpdateInput = Partial<T>,
> implements IRepository<T, CreateInput, UpdateInput> {
  protected readonly logger: Logger;

  protected constructor(context: string) {
    this.logger = new Logger(context);
  }

  abstract findById(id: string): Promise<T | null>;

  abstract findMany(params?: unknown): Promise<T[]>;

  abstract create(data: CreateInput): Promise<T>;

  abstract update(id: string, data: UpdateInput): Promise<T>;

  abstract delete(id: string): Promise<T>;

  abstract count(params?: unknown): Promise<number>;
}
