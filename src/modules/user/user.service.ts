import { User } from '@common/database/models/user.model';
import { ICreateUserRequest } from '@modules/user/interfaces/user.interface';
import { UserRepository } from '@modules/user/user.repository';
import { Injectable } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly config: AppConfigService,
    private readonly logger: AppLogger,
  ) {}

  hello(): string {
    this.logger.error('NEW_LOG', { data: 'Hello' });
    return `Hello World! port: ${this.config.appEnv}`;
  }

  async create(createUserDto: ICreateUserRequest): Promise<User> {
    return this.userRepository.create(createUserDto);
  }

  async findAll(): Promise<User[]> {
    return this.userRepository.findAll();
  }
}
