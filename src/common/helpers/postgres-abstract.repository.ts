import { IPostgresAbstractRepository } from '@common/interfaces/postgres-abstract-repository.interface';
import { Injectable } from '@nestjs/common';
import { Model, ModelCtor } from 'sequelize-typescript';
import { UpdateOptions, DestroyOptions } from 'sequelize/types/model';

@Injectable()
export abstract class PostgresAbstractRepository<T extends Model<T>>
  implements IPostgresAbstractRepository<T>
{
  protected constructor(private readonly model: ModelCtor<T>) {}

  async create(item: any): Promise<T> {
    return this.model.create(item);
  }

  async findAll(): Promise<T[]> {
    return this.model.findAll();
  }

  async findOne(id: string | number): Promise<T | null> {
    return this.model.findByPk(id);
  }

  async update(
    values: Partial<T>,
    options: UpdateOptions<T>,
  ): Promise<T | null> {
    const result = await this.model.update(values, {
      ...options,
      returning: true,
    });
    if (result.length && result[0] > 0 && result[1].length) {
      return result[1][0].toJSON();
    }
    return null;
  }

  async delete(options: DestroyOptions<T>): Promise<number> {
    return this.model.destroy(options);
  }
}
