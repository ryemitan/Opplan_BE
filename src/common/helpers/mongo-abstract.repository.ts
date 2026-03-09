import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { IMongoAbstractRepository } from '@common/interfaces/mongo-abstract-repository.interface';

export class MongoAbstractRepository<T> implements IMongoAbstractRepository<T> {
  constructor(@InjectModel('MODEL') private readonly model: Model<T>) {}

  async create(item: any): Promise<any> {
    const newItem = new this.model(item);
    const result = await newItem.save();

    return result.toObject();
  }

  async insertMany(items: T[]): Promise<void> {
    await this.model.insertMany(items);
  }

  async findAll(): Promise<T[]> {
    const result = await this.model.find().lean().exec();
    return result as T[];
  }

  async findAndCountAll(
    filter: any,
    options: { page?: number; limit?: number; sort?: any } = {},
  ): Promise<{ rows: T[]; count: number }> {
    const { page, limit, sort } = options;
    const [rows, count] = await Promise.all([
      this.model
        .find(filter)
        .skip((page - 1) * limit)
        .limit(limit ? limit : 10)
        .sort(sort)
        .lean()
        .exec(),
      this.model.countDocuments(filter).exec(),
    ]);

    return { rows: rows as T[], count };
  }

  async findOne(id: string): Promise<any> {
    return this.model.findById(id).lean().exec();
  }

  async update(id: string, item: Partial<T>): Promise<T> {
    const doc = await this.model.findById(id).exec();
    if (!doc) return null;
    doc.set(item);
    return doc.save() as unknown as T;
  }

  async delete(id: string): Promise<void> {
    await this.model.findByIdAndDelete(id).exec();
  }
}
