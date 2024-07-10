import { Model } from 'sequelize-typescript';
import {
  UpdateOptions,
  CreationAttributes,
  DestroyOptions,
} from 'sequelize/types/model';

export interface IPostgresAbstractRepository<T extends Model> {
  create(item: CreationAttributes<T>): Promise<T>;
  findAll(): Promise<T[]>;
  findOne(id: string): Promise<T>;
  update(
    values: Partial<T>,
    options: UpdateOptions,
  ): Promise<[affectedCount: number]>;
  delete(options: DestroyOptions<T>): Promise<number>;
}
