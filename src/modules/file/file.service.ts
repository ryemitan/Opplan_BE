import {
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import {
  IAddUsersFromFileResponse,
  IMappedUsersFromCSV,
} from '@modules/user/interfaces/user.interface';
import { hasDuplicateRecords } from '@common/helpers/csv-validation';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { mapUserUploadCSVFields } from '@common/mappers/user.mapper';
import { JobTitleService } from '@modules/job-title/job-title.service';
import { UserService } from '@modules/user/user.service';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import { ClusterService } from '@modules/cluster/cluster.service';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { IJobTitleBase } from '@common/interfaces/job-title.interface';
import { IDepartmentByShortName } from '@common/interfaces/department.interface';
import { IDivisionByShortName } from '@common/interfaces/division.interface';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';
import * as dayjs from 'dayjs';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { findManagementUnitByShortName } from '@common/helpers/array.helper';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { AWS_REGION, ONE_HOUR_IN_SECONDS } from '@common/constanst/constants';
import * as crypto from 'node:crypto';
import { Readable } from 'stream';
import { ERole } from '@modules/user-role/enums/role.enum';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';
import { EFileType } from '@modules/file/enums/file-type.enum';
import { IUploadUserFromCSV } from '@modules/user/interfaces/user.interface';
import { UploadedFileRepository } from '@modules/file/uploaded-file.repository';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ISubsidiaryByShortName } from '@common/interfaces/subsidiary.interface';
import { SUBSIDIARY_ERROR_VOCABULARY } from '@common/error-vocabularies/subsidiary.error.vocabulary';
import { SubsidiaryService } from '@modules/subsidiary/subsidiary.service';

async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: any[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

@Injectable()
export class FileService {
  private readonly s3: S3Client;

  constructor(
    private readonly userService: UserService,
    private readonly userRoleService: UserRoleService,
    private readonly jobTitleService: JobTitleService,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    private readonly clusterService: ClusterService,
    private readonly subsidiaryService: SubsidiaryService,
    private readonly sequelize: Sequelize,
    private readonly appConfigService: AppConfigService,
    private logger: AppLogger,
    private readonly uploadedFileRepository: UploadedFileRepository,
  ) {
    this.s3 = new S3Client({
      region: AWS_REGION,
    });
  }

  async fetchUserGuideMeta() {
    const meta = await this.uploadedFileRepository.findUserGuide();

    if (!meta) {
      return {
        hasResponse: false,
        data: null,
      };
    }

    return this.buildSignedUrlResponse(meta.objectKey, {
      name: meta.name,
      size: meta.size,
      mimeType: meta.mimeType,
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
    });
  }

  async fetchUserGuidePreviewUrl() {
    const meta = await this.uploadedFileRepository.findUserGuide();

    if (!meta) {
      return {
        hasResponse: false,
        data: null,
      };
    }

    return this.buildSignedUrlResponse(meta.objectKey + '_preview', {
      mimeType: 'image/png',
    });
  }

  async uploadUserGuideStream(
    fileStream: Readable,
    originalName: string,
    mimeType: string,
    size: number,
  ): Promise<void> {
    const objectKey = 'user-guides/user_guide.pdf';

    await this.uploadFileStreamToS3(fileStream, objectKey, mimeType);

    await this.saveUploadedFileMeta(
      originalName,
      objectKey,
      mimeType,
      size,
      EFileType.USER_GUIDE,
    );
  }

  async deleteUserGuide(): Promise<void> {
    const userGuide = await this.uploadedFileRepository.findUserGuide();
    if (!userGuide) return;

    const previewKey = userGuide.objectKey + '_preview';

    await Promise.all([
      this.deleteFileFromS3(userGuide.objectKey),
      this.deleteFileFromS3(previewKey),
      this.uploadedFileRepository.deleteUserGuideMeta(),
    ]);
  }

  async fetchPdfFromS3(fileName: string) {
    return await this.buildSignedUrlResponse(fileName, {});
  }

  async saveUsersAssignment({
    firstName,
    lastName,
    employeeId,
    transaction,
    email,
    jobTitleId,
    role,
    entityId,
    assignmentType,
  }: {
    email: string;
    jobTitleId: number;
    firstName: string;
    lastName: string;
    employeeId: string;
    transaction: Transaction;
    role: ERole;
    entityId: number;
    assignmentType: EUserAssignment;
  }): Promise<void> {
    const newDepartmentUser = await this.userService.addNewUser(
      {
        email,
        jobTitleId,
        firstName,
        lastName,
        employeeId,
        isActive: true,
      },
      transaction,
    );

    await this.userRoleService.storeUserRole(
      newDepartmentUser.id,
      role,
      entityId,
      assignmentType,
      transaction,
    );

    if (role !== ERole.STANDARD_USER) {
      await this.userRoleService.storeUserRole(
        newDepartmentUser.id,
        ERole.STANDARD_USER,
        entityId,
        assignmentType,
        transaction,
      );
    }
  }

  async prepareUsersAndSave(
    mappedCSVUsersData: {
      mappedUsers: IMappedUsersFromCSV[];
      jobTitles: IJobTitleBase[];
      departmentsFromDb: IDepartmentByShortName[];
      divisionsFromDb: IDivisionByShortName[];
      clustersFromDb: IClusterByShortName[];
      subsidiariesFromDb: ISubsidiaryByShortName[];
    },
    transaction: Transaction,
  ): Promise<void> {
    const {
      jobTitles,
      mappedUsers,
      departmentsFromDb,
      divisionsFromDb,
      clustersFromDb,
      subsidiariesFromDb,
    } = mappedCSVUsersData;

    for (const userData of mappedUsers) {
      const {
        jobTitle: userJobTitle,
        employeeId,
        assignmentType,
        assignmentShortName,
        email,
        firstName,
        lastName,
        role,
      } = userData;

      const jobTitle = jobTitles.find((jt) => jt.fullName === userJobTitle);

      switch (assignmentType) {
        case EUserAssignment.DEPARTMENT:
          const department = findManagementUnitByShortName(
            departmentsFromDb,
            assignmentShortName,
          );

          await this.saveUsersAssignment({
            entityId: department.id,
            role,
            email,
            jobTitleId: jobTitle.id,
            transaction,
            employeeId,
            lastName,
            assignmentType,
            firstName,
          });
          break;
        case EUserAssignment.DIVISION:
          const division = findManagementUnitByShortName(
            divisionsFromDb,
            assignmentShortName,
          );

          await this.saveUsersAssignment({
            entityId: division.id,
            role,
            email,
            jobTitleId: jobTitle.id,
            transaction,
            employeeId,
            lastName,
            assignmentType,
            firstName,
          });
          break;
        case EUserAssignment.CLUSTER:
          const cluster = findManagementUnitByShortName(
            clustersFromDb,
            assignmentShortName,
          );
          await this.saveUsersAssignment({
            entityId: cluster.id,
            role,
            email,
            jobTitleId: jobTitle.id,
            transaction,
            employeeId,
            lastName,
            assignmentType,
            firstName,
          });
          break;
        case EUserAssignment.SUBSIDIARY:
          const subsidiary = findManagementUnitByShortName(
            subsidiariesFromDb,
            assignmentShortName,
          );
          await this.saveUsersAssignment({
            entityId: subsidiary.id,
            role,
            email,
            jobTitleId: jobTitle.id,
            transaction,
            employeeId,
            lastName,
            assignmentType,
            firstName,
          });
          break;
        default:
          break;
      }
    }
  }

  async processFile(
    file: Express.Multer.File,
  ): Promise<IAddUsersFromFileResponse> {
    const transaction = await this.sequelize.transaction();

    try {
      const records = parse<IUploadUserFromCSV>(file.buffer, {
        columns: true,
        relax_column_count: true,
        skip_empty_lines: true,
        delimiter: ',',
      });
      const departmentsFromDb: IDepartmentByShortName[] = [];
      const divisionsFromDb: IDivisionByShortName[] = [];
      const clustersFromDb: IClusterByShortName[] = [];
      const subsidiariesFromDb: ISubsidiaryByShortName[] = [];

      const usersData = mapUserUploadCSVFields(records);
      const { emails, mappedUsers, employeeIds, assignments, jobTitles } =
        usersData;

      const duplicateEmailsInCsv = hasDuplicateRecords(emails);
      if (duplicateEmailsInCsv) {
        throw new BadRequestException(
          CONTENT_ERROR_VOCABULARY.DUPLICATE_EMAIL_IN_USERS_CSV,
        );
      }

      const duplicateEmployeeIdsInCsv = hasDuplicateRecords(employeeIds);
      if (duplicateEmployeeIdsInCsv) {
        throw new BadRequestException(
          CONTENT_ERROR_VOCABULARY.DUPLICATE_EMPLOYEE_ID_IN_USERS_CSV,
        );
      }

      const jobTitlesFromDb =
        await this.jobTitleService.findAllByFullName(jobTitles);
      const uniqueJobTitles = Array.from(new Set(jobTitles));

      if (jobTitlesFromDb.length < uniqueJobTitles.length) {
        const wrongJobTitles = this.jobTitleService.getMissedJobTittles(
          uniqueJobTitles,
          jobTitlesFromDb,
        );

        throw new BadRequestException(
          `Wrong job titles: ${wrongJobTitles.join(' ,')}`,
        );
      }

      const existUsersByEmail = await this.userService.findAllByEmails(emails);
      if (existUsersByEmail.length) {
        const existUsersEmails = existUsersByEmail.map(
          (existUser: { email: string }) => existUser.email,
        );

        throw new BadRequestException(
          `Duplicate emails: ${existUsersEmails.join(' ,')}`,
        );
      }

      const existUsersByEmployeeId =
        await this.userService.findAllByEmployeeId(employeeIds);
      if (existUsersByEmployeeId.length) {
        const existUsersEmployeeIds = existUsersByEmployeeId.map(
          (existUser: { employeeId: string }) => existUser.employeeId,
        );

        throw new BadRequestException(
          `Duplicate employee ids: ${existUsersEmployeeIds.join(' ,')}`,
        );
      }

      if (assignments[EUserAssignment.DEPARTMENT].length) {
        const departmentShortNames = Array.from(
          new Set(assignments[EUserAssignment.DEPARTMENT]),
        );

        const departments =
          await this.departmentService.findByShortNamesArr(
            departmentShortNames,
          );

        if (departments.length < departmentShortNames.length) {
          throw new NotFoundException(
            DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
          );
        }

        departmentsFromDb.push(...departments);
      }

      if (assignments[EUserAssignment.DIVISION].length) {
        const divisionShortNames = Array.from(
          new Set(assignments[EUserAssignment.DIVISION]),
        );

        const divisions =
          await this.divisionService.findByShortNamesArr(divisionShortNames);

        if (divisions.length < divisionShortNames.length) {
          throw new NotFoundException(
            DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
          );
        }

        divisionsFromDb.push(...divisions);
      }

      if (assignments[EUserAssignment.CLUSTER].length) {
        const clusterShortNames = Array.from(
          new Set(assignments[EUserAssignment.CLUSTER]),
        );

        const clusters =
          await this.clusterService.findByShortNamesArr(clusterShortNames);

        if (clusters.length < clusterShortNames.length) {
          throw new NotFoundException(
            CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND,
          );
        }

        clustersFromDb.push(...clusters);
      }

      if (assignments[EUserAssignment.SUBSIDIARY].length) {
        const subsidiaryShortNames = Array.from(
          new Set(assignments[EUserAssignment.SUBSIDIARY]),
        );

        const subsidiaries =
          await this.subsidiaryService.findByShortNamesArr(
            subsidiaryShortNames,
          );

        if (subsidiaries.length < subsidiaryShortNames.length) {
          throw new NotFoundException(
            SUBSIDIARY_ERROR_VOCABULARY.SUBSIDIARY_NOT_FOUND,
          );
        }

        subsidiariesFromDb.push(...subsidiaries);
      }

      await this.prepareUsersAndSave(
        {
          mappedUsers,
          jobTitles: jobTitlesFromDb,
          departmentsFromDb,
          divisionsFromDb,
          clustersFromDb,
          subsidiariesFromDb,
        },
        transaction,
      );

      await transaction.commit();
      return {
        success: true,
        duplicateEmails: [],
        duplicateEmployeeIds: [],
        wrongJobTitles: [],
        usersAdded: records.length,
      };
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async uploadBase64ImageToS3(base64Image: string) {
    if (this.appConfigService.appEnv !== ENodeEnv.LOCAL) {
      const matches = base64Image.match(/^data:(.+);base64,(.*)$/);

      if (!matches) {
        throw new Error('Invalid base64 data URI');
      }
      const mimeType = matches[1];
      const base64 = matches[2];

      const fileName = `${crypto.randomUUID()}.jpg`;
      const buffer = Buffer.from(base64, 'base64');
      const command = new PutObjectCommand({
        Bucket: this.appConfigService.awsS3BucketNameOpPlan,
        Key: fileName,
        Body: buffer,
        ContentEncoding: 'base64',
        ContentType: mimeType,
      });
      await this.s3.send(command);

      return `https://${this.appConfigService.awsS3BucketNameOpPlan}.s3.${AWS_REGION}.amazonaws.com/${fileName}`;
    }

    return `https://${this.appConfigService.awsS3BucketNameOpPlan}.s3.${AWS_REGION}.amazonaws.com/${new Date().getTime()}`;
  }

  async getImageFromBucketAsBase64(url: string) {
    const res = url.split(
      `https://${this.appConfigService.awsS3BucketNameOpPlan}.s3.${AWS_REGION}.amazonaws.com/`,
    );

    if (res.length !== 2) {
      return url;
    }

    const fileName = res[1];

    const command = new GetObjectCommand({
      Bucket: this.appConfigService.awsS3BucketNameOpPlan,
      Key: fileName,
    });

    try {
      const result = await this.s3.send(command);

      const buffer = await streamToBuffer(result.Body as Readable);
      const base64Image = buffer.toString('base64');

      const dataUri = `data:${result.ContentType};base64,${base64Image}`;
      return dataUri;
    } catch (e) {
      this.logger.warn('FAILED_LOAD_IMAGE', {
        message: e.message,
        fileName,
      });
      return url;
    }
  }

  isBase64Image(str: string): boolean {
    const base64Regex = /^data:image\/[a-zA-Z]+;base64,/;
    return base64Regex.test(str);
  }

  isUrlImage(url: string): boolean {
    const res = url.split(
      `https://${this.appConfigService.awsS3BucketNameOpPlan}.s3.${AWS_REGION}.amazonaws.com/`,
    );

    if (res.length === 2) {
      return true;
    }
    return false;
  }

  async processObjectAndUploadImages(
    obj: OperationPlan | OperationPlanCopy,
  ): Promise<{
    updatedOpPlan: OperationPlan | OperationPlanCopy;
    newImageUrls: string[];
  }> {
    const newImageUrls: string[] = [];
    const processContent = async (
      content: Comment,
    ): Promise<string | Comment> => {
      if (typeof content === 'string') {
        try {
          const parsedContent = JSON.parse(content);

          return JSON.stringify(await processContent(parsedContent));
        } catch (e) {
          if (this.isBase64Image(content)) {
            const imageUrl = await this.uploadBase64ImageToS3(content);
            newImageUrls.push(imageUrl);
            return imageUrl;
          } else {
            return content;
          }
        }
      } else if (typeof content === 'object' && content !== null) {
        for (const key in content) {
          content[key] = await processContent(content[key]);
        }
        return content;
      } else {
        return content;
      }
    };

    for (const sectionKey in obj.sections) {
      const section = obj.sections[sectionKey];
      if (section && typeof section === 'object') {
        section.content = await processContent(section.content);
      }
    }

    return {
      updatedOpPlan: obj,
      newImageUrls,
    };
  }

  async processObjectAndDownloadImages(
    obj: OperationPlan | OperationPlanCopy,
  ): Promise<{
    updatedOpPlan: OperationPlan | OperationPlanCopy;
  }> {
    const processContent = async (
      content: Comment,
    ): Promise<string | Comment> => {
      if (typeof content === 'string') {
        try {
          const parsedContent = JSON.parse(content);

          return JSON.stringify(await processContent(parsedContent));
        } catch (e) {
          if (this.isUrlImage(content)) {
            const image = await this.getImageFromBucketAsBase64(content);
            return image;
          } else {
            return content;
          }
        }
      } else if (typeof content === 'object' && content !== null) {
        for (const key in content) {
          content[key] = await processContent(content[key]);
        }
        return content;
      } else {
        return content;
      }
    };

    for (const sectionKey in obj.sections) {
      const section = obj.sections[sectionKey];
      if (section && typeof section === 'object') {
        section.content = await processContent(section.content);
      }
    }

    return {
      updatedOpPlan: obj,
    };
  }

  async deleteImageFromS3(imageUrl: string): Promise<void> {
    if (this.appConfigService.appEnv !== ENodeEnv.LOCAL) {
      const key = imageUrl.split('/').pop();

      const deleteParams = {
        Bucket: this.appConfigService.awsS3BucketNameOpPlan,
        Key: key,
      };

      try {
        const command = new DeleteObjectCommand(deleteParams);
        await this.s3.send(command);
      } catch (error) {
        this.logger.error('Error deleting file from S3', imageUrl);
        throw new Error('Error deleting file from S3');
      }
    }
  }

  async getFileFromS3(bucketName: string, key: string): Promise<Readable> {
    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    });

    const response = await this.s3.send(command);
    return response.Body as Readable;
  }

  async uploadBase64PDFToS3(base64Pdf: string, filename: string) {
    const buffer = Buffer.from(base64Pdf, 'base64');
    const fileName = `${filename}-${dayjs().format('DD-MM-YYYY_HH:mm:ss')}.pdf`;
    const uploadParams = {
      Bucket: this.appConfigService.awsS3PdfBucketNameOpPlan,
      Key: fileName,
      Body: buffer,
      ContentEncoding: 'base64',
      ContentType: 'application/pdf',
    };

    const uploadCommand = new PutObjectCommand(uploadParams);
    await this.s3.send(uploadCommand);

    const downloadParams = {
      Bucket: this.appConfigService.awsS3PdfBucketNameOpPlan,
      Key: fileName,
    };

    const downloadCommand = new GetObjectCommand(downloadParams);
    const response = await this.s3.send(downloadCommand);

    return { stream: response.Body as Readable, fileName };
  }

  async downloadPdfFromS3(fileName: string) {
    const downloadParams = {
      Bucket: this.appConfigService.awsS3PdfBucketNameOpPlan,
      Key: fileName,
    };

    const downloadCommand = new GetObjectCommand(downloadParams);
    const response = await this.s3.send(downloadCommand);

    return { stream: response.Body as Readable, fileName };
  }

  async uploadAttachments(data: { path: string; file: Express.Multer.File }[]) {
    if (this.appConfigService.appEnv !== ENodeEnv.LOCAL) {
      const bucket = this.getAttachmentsBucketOrThrow();
      await Promise.all(
        data.map(async (value) => {
          const { file, path } = value;
          const uploadParams = {
            Bucket: bucket,
            Key: path,
            Body: file.buffer,
            ContentEncoding: 'base64',
            ContentType: file.mimetype,
          };

          const uploadCommand = new PutObjectCommand(uploadParams);
          await this.s3.send(uploadCommand);
        }),
      );
    }
  }

  async downloadAttachmentFromS3(path: string) {
    if (this.appConfigService.appEnv !== ENodeEnv.LOCAL) {
      const bucket = this.getAttachmentsBucketOrThrow();
      const downloadParams = {
        Bucket: bucket,
        Key: path,
      };

      const downloadCommand = new GetObjectCommand(downloadParams);
      const response = await this.s3.send(downloadCommand);

      return { stream: response.Body as Readable };
    }

    return { stream: new Readable() };
  }

  async deleteAttachmentFromS3(path: string) {
    if (this.appConfigService.appEnv !== ENodeEnv.LOCAL) {
      const bucket = this.getAttachmentsBucketOrThrow();
      const deleteParams = {
        Bucket: bucket,
        Key: path,
      };

      const downloadCommand = new DeleteObjectCommand(deleteParams);
      await this.s3.send(downloadCommand);
    }
  }

  /**
   * Resolves the S3 attachments bucket name from config and throws a readable
   * error if it is missing. Replaces the cryptic AWS SDK message
   * `"No value provided for input HTTP label: Bucket."` that occurs when the
   * `aws.s3.attachmentsBucketName` secret is not set for the environment.
   */
  private getAttachmentsBucketOrThrow(): string {
    const bucket = this.appConfigService.awsS3AttachmentsBucketName;
    if (!bucket) {
      this.logger.error(
        'ATTACHMENTS_BUCKET_NOT_CONFIGURED',
        'aws.s3.attachmentsBucketName is not configured for this environment',
      );
      throw new InternalServerErrorException(
        'Attachments storage is not configured. attachmentsBucketName key must be presented in Secret Manager.',
      );
    }
    return bucket;
  }

  private async uploadFileStreamToS3(
    fileStream: Readable,
    objectKey: string,
    mimeType: string,
  ): Promise<void> {
    const bucketName = this.appConfigService.awsS3PdfBucketNameOpPlan;

    const upload = new Upload({
      client: this.s3,
      params: {
        Bucket: bucketName,
        Key: objectKey,
        Body: fileStream,
        ContentType: mimeType,
      },
    });

    await upload.done();
  }

  private async saveUploadedFileMeta(
    originalName: string,
    objectKey: string,
    mimeType: string,
    size: number,
    fileType?: EFileType,
  ): Promise<void> {
    const uploadedFile = {
      name: originalName,
      objectKey,
      mimeType,
      size,
      fileType,
    };

    await this.uploadedFileRepository.storeUploadedFile(uploadedFile);
  }

  private async deleteFileFromS3(objectKey: string): Promise<void> {
    const bucketName = this.appConfigService.awsS3PdfBucketNameOpPlan;

    const deleteParams = {
      Bucket: bucketName,
      Key: objectKey,
    };

    const command = new DeleteObjectCommand(deleteParams);
    await this.s3.send(command);
  }

  private async generateSignedUrl(
    objectKey: string,
    expiresIn = ONE_HOUR_IN_SECONDS,
  ): Promise<string | null> {
    const bucket = this.appConfigService.awsS3PdfBucketNameOpPlan;

    try {
      await this.s3.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: objectKey,
        }),
      );
    } catch (err) {
      if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
        return null;
      }
    }

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: objectKey,
    });

    return getSignedUrl(this.s3, command, {
      expiresIn,
    });
  }

  private async buildSignedUrlResponse<T extends object = {}>(
    objectKey: string,
    extraData: T,
  ): Promise<
    | { hasResponse: true; data: { url: string } & T }
    | { hasResponse: false; data: null }
  > {
    const signedUrl = await this.generateSignedUrl(objectKey);

    if (!signedUrl) {
      return {
        hasResponse: false,
        data: null,
      };
    }

    return {
      hasResponse: true,
      data: {
        url: signedUrl,
        ...extraData,
      },
    };
  }
}
