import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { IMongoAbstractRepository } from '@common/interfaces/mongo-abstract-repository.interface';

export class MongoAbstractRepository<T> implements IMongoAbstractRepository<T> {
  constructor(@InjectModel('MODEL') private readonly model: Model<T>) {}

  async create(item: Partial<T>): Promise<any> {
    const newItem = new this.model(item);
    return newItem.save();
  }

  async findAll(): Promise<T[]> {
    return this.model.find().exec();
  }

  async findOne(id: string): Promise<T> {
    return this.model.findById(id).exec();
  }

  async update(id: string, item: T): Promise<T> {
    return this.model.findByIdAndUpdate(id, item, { new: true }).exec();
  }

  async delete(id: string): Promise<void> {
    await this.model.findByIdAndDelete(id).exec();
  }
}
