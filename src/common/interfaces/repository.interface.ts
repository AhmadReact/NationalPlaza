export interface IRepository<
  T,
  CreateInput = Partial<T>,
  UpdateInput = Partial<T>,
> {
  findById(id: string): Promise<T | null>;
  findMany(params?: unknown): Promise<T[]>;
  create(data: CreateInput): Promise<T>;
  update(id: string, data: UpdateInput): Promise<T>;
  delete(id: string): Promise<T>;
  count(params?: unknown): Promise<number>;
}
