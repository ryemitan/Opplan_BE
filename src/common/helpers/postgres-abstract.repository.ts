import { IPostgresAbstractRepository } from '@common/interfaces/postgres-abstract-repository.interface';
import { Injectable } from '@nestjs/common';
import { Model, ModelCtor } from 'sequelize-typescript';
import { UpdateOptions, DestroyOptions } from 'sequelize/types/model';

@Injectable()
export abstract class PostgresAbstractRepository<T extends Model<T>>
  implements IPostgresAbstractRepository<T>
{
  protected constructor(private readonly model: ModelCtor<T>) {}

  create(item: any): Promise<T> {
    return this.model.create(item);
  }

  findAll(): Promise<T[]> {
    return this.model.findAll();
  }

  findOne(id: string): Promise<T> {
    return this.model.findByPk(id);
  }

  update(
    values: Partial<T>,
    options: UpdateOptions<T>,
  ): Promise<[affectedCount: number]> {
    return this.model.update(values, options);
  }

  delete(options: DestroyOptions<T>): Promise<number> {
    return this.model.destroy(options);
  }
}
