import { User } from '@common/database/models/user.model';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import {
  IAddUsersFromFileResponse,
  ICreateUserRequest,
} from '@modules/user/interfaces/user.interface';
import { UserRepository } from '@modules/user/user.repository';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { hasDuplicateEmails } from '@common/helpers/csv-validation';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { Transaction } from 'sequelize';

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

  async create(
    createUserDto: ICreateUserRequest | ICreateUserRequest[],
  ): Promise<User> {
    return this.userRepository.create(createUserDto);
  }

  async findAll(): Promise<User[]> {
    return this.userRepository.findAll();
  }

  async findAllByEmails(emails: string[]): Promise<User[]> {
    return this.userRepository.findAllByEmails(emails);
  }

  async findAllByIds(ids: number[]): Promise<User[]> {
    return this.userRepository.findAllByIds(ids);
  }

  async processFile(
    file: Express.Multer.File,
  ): Promise<IAddUsersFromFileResponse> {
    const records = parse(file.buffer, {
      columns: true,
      skip_empty_lines: true,
    });

    const emailsFormFile = records.map(
      (record: ICreateUserRequest) => record.email,
    );
    const duplicatesInCsv = hasDuplicateEmails(emailsFormFile);

    if (duplicatesInCsv) {
      throw new BadRequestException(
        CONTENT_ERROR_VOCABULARY.DUPLICATE_EMAIL_IN_USERS_CSV,
      );
    }

    const existUsers = await this.findAllByEmails(emailsFormFile);

    if (existUsers.length) {
      const existUsersEmails = existUsers.map(
        (existUser: { email: string }) => existUser.email,
      );

      return {
        success: false,
        duplicateEmails: existUsersEmails,
        usersAdded: 0,
      };
    }

    await this.create(records);

    return {
      success: true,
      duplicateEmails: [],
      usersAdded: records.length,
    };
  }

  async findById(
    id: number,
    throwError = false,
    transaction?: Transaction,
  ): Promise<User> {
    const user = await this.userRepository.findOne(id, transaction);

    if (!user && throwError) {
      throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
    }

    return user;
  }

  async checkIfAllUsersExistInDb(ids: number[]): Promise<void> {
    const users = await this.findAllByIds(ids);
    if (ids.length > users.length) {
      throw new NotFoundException(USER_ERROR_VOCABULARY.USER_NOT_FOUND);
    }
  }
}
