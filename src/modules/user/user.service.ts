import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { UpdateUserDto } from '@modules/user/dto/update-user.dto';
import { ICreateUserResponse } from '@modules/user/interfaces/create-user-response.interface';
import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import {
  IAddUsersFromFileResponse,
  ICreateUserRequest,
} from '@modules/user/interfaces/user.interface';
import { UserRepository } from '@modules/user/user.repository';
import { hasDuplicateEmails } from '@common/helpers/csv-validation';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { USER_ERROR_VOCABULARY } from '@common/error-vocabularies/user.error.vocabulary';
import { Op, literal, Transaction } from 'sequelize';
import { GetUserDto } from '@modules/user/dto/get-user.dto';
import { Sequelize } from 'sequelize-typescript';

@Injectable()
export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly userRoleService: UserRoleService,
    private readonly sequelize: Sequelize,
  ) {}

  async create(
    createUserDto: ICreateUserRequest,
  ): Promise<ICreateUserResponse> {
    const emailExists = await this.userRepository.findOneByEmail(
      createUserDto.email,
    );
    if (emailExists) {
      throw new BadRequestException(USER_ERROR_VOCABULARY.EMAIL_ALREADY_EXISTS);
    }

    const employeeIdExists = await this.userRepository.findOneByEmployeeId(
      createUserDto.employeeId,
    );
    if (employeeIdExists) {
      throw new BadRequestException(
        USER_ERROR_VOCABULARY.EMPLOYEE_ID_ALREADY_EXISTS,
      );
    }

    const transaction = await this.sequelize.transaction();
    try {
      const roles = [ERole.STANDARD_USER, ...createUserDto.roles];
      this.userRoleService.validateRoles(roles, createUserDto.assignment);
      const user = await this.userRepository.create(createUserDto, transaction);
      const userRoles = roles.map((role) => ({
        userId: user.id,
        role,
      }));
      const userObject = user.toJSON();
      userObject.roles = await this.userRoleService.addRolesToUser(
        userRoles,
        createUserDto.assignment,
        createUserDto.assignmentId,
        transaction,
      );

      await transaction.commit();

      return userObject;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async findAll(data: GetUserDto) {
    const { search } = data;
    let where = {};

    if (search) {
      where = {
        [Op.or]: [
          { [Op.like]: literal(`LOWER("firstName") LIKE '%${search}%'`) },
          { [Op.like]: literal(`LOWER("lastName") LIKE '%${search}%'`) },
        ],
      };
    }

    return this.userRepository.findAndCountAll({
      where,
      page: data.page,
      limit: data.limit,
      order: [['firstName', 'ASC']],
      include: [
        {
          model: UserRole,
          as: 'roles',
          required: true,
        },
      ],
    });
  }

  async update(id: number, data: UpdateUserDto) {
    if (data.email) {
      const emailExists = await this.userRepository.findOneByEmail(data.email);
      if (emailExists) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.EMAIL_ALREADY_EXISTS,
        );
      }
    }

    if (data.employeeId) {
      const employeeIdExists = await this.userRepository.findOneByEmployeeId(
        data.employeeId,
      );
      if (employeeIdExists) {
        throw new BadRequestException(
          USER_ERROR_VOCABULARY.EMPLOYEE_ID_ALREADY_EXISTS,
        );
      }
    }

    return this.userRepository.update({ ...data }, { where: { id } });
  }

  async delete(id: number) {
    return this.userRepository.delete({ where: { id } });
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
