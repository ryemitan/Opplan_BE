import { IPostgresAbstractRepository } from '@common/interfaces/postgres-abstract-repository.interface';
import { Injectable } from '@nestjs/common';
import { Model, ModelCtor } from 'sequelize-typescript';
import { UpdateOptions, DestroyOptions } from 'sequelize/types/model';
import { Transaction, WhereOptions, Attributes } from 'sequelize/types';

@Injectable()
export abstract class PostgresAbstractRepository<T extends Model<T>>
  implements IPostgresAbstractRepository<T>
{
  protected constructor(private readonly model: ModelCtor<T>) {}

  async create(item: any, transaction?: Transaction): Promise<T> {
    return this.model.create(item, { transaction });
  }

  async bulkCreate(items: any[], transaction?: Transaction): Promise<T[]> {
    return this.model.bulkCreate(items, { transaction });
  }

  async findAll(
    transaction?: Transaction,
    where?: WhereOptions<Attributes<T>>,
    include?: object[],
  ): Promise<T[]> {
    return this.model.findAll({ where, transaction, include });
  }

  async findAndCountAll(data: {
    page?: number;
    limit?: number;
    where?: any;
    include?: object[];
    order?: [string, 'ASC' | 'DESC'][];
    transaction?: Transaction;
    subQuery?: boolean;
  }): Promise<{ rows: T[]; count: number }> {
    const {
      page,
      limit,
      order,
      where,
      include,
      transaction,
      subQuery = true,
    } = data;
    const offset = (page - 1) * limit;

    return this.model.findAndCountAll({
      where: where ? where : {},
      order: order ? order : [['createdAt', 'DESC']],
      distinct: true,
      limit,
      offset,
      transaction,
      include,
      subQuery,
    });
  }

  async findOne(
    id: string | number,
    transaction?: Transaction,
    include?: object[],
  ): Promise<T | null> {
    return this.model.findByPk(id, { transaction, include });
  }

  async update(
    values: Partial<T>,
    options: UpdateOptions<T>,
    rawInstance?: boolean,
  ): Promise<T | null> {
    const result = await this.model.update(values, {
      ...options,
      returning: true,
    });
    if (result.length && result[0] > 0 && result[1].length) {
      return rawInstance ? result[1][0] : result[1][0].toJSON();
    }
    return null;
  }

  async delete(
    options: DestroyOptions<T>,
    transaction?: Transaction,
  ): Promise<number> {
    return this.model.destroy({ ...options, transaction });
  }

  async count(
    whereOptions: WhereOptions<T>,
    transaction?: Transaction,
  ): Promise<number> {
    return this.model.count({
      transaction,
      where: whereOptions,
    });
  }

  async findOneWithConditions(
    transaction?: Transaction,
    where?: WhereOptions<Attributes<T>>,
    include?: object[],
  ): Promise<T> {
    return this.model.findOne({ where, transaction, include });
  }
}
