import { InternalServerErrorException } from '@nestjs/common';
import { FileService } from './file.service';
import { ENodeEnv } from '../../common/enums/node-env.enum';

/**
 * Slim unit tests for the S3 attachments bucket guard (Bug 2).
 *
 * `FileService` has many deps, but the bucket-name check only reads
 * `appConfigService` + `logger`. We instantiate the service via
 * `Object.create(prototype)` and attach only those, plus a mocked `s3`
 * client to confirm we never reach S3 when the config is missing.
 */
describe('FileService attachments bucket guard', () => {
  const buildService = (
    overrides: {
      bucketName?: string | undefined;
      appEnv?: ENodeEnv;
    } = {},
  ) => {
    const service = Object.create(FileService.prototype) as FileService;
    const errorLog = jest.fn();
    const s3Send = jest.fn();
    (service as any).appConfigService = {
      appEnv: overrides.appEnv ?? ENodeEnv.STAGING,
      awsS3AttachmentsBucketName: overrides.bucketName,
    };
    (service as any).logger = { error: errorLog };
    (service as any).s3 = { send: s3Send };
    return { service, errorLog, s3Send };
  };

  describe('uploadAttachments', () => {
    it('throws InternalServerErrorException when bucket is not configured', async () => {
      const { service, s3Send } = buildService({ bucketName: undefined });

      await expect(
        service.uploadAttachments([
          {
            path: 'file.pdf',
            file: {
              buffer: Buffer.from('x'),
              mimetype: 'application/pdf',
            } as any,
          },
        ]),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      expect(s3Send).not.toHaveBeenCalled();
    });

    it('logs ATTACHMENTS_BUCKET_NOT_CONFIGURED before throwing', async () => {
      const { service, errorLog } = buildService({ bucketName: '' });

      await expect(
        service.uploadAttachments([
          {
            path: 'file.pdf',
            file: {
              buffer: Buffer.from('x'),
              mimetype: 'application/pdf',
            } as any,
          },
        ]),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      expect(errorLog).toHaveBeenCalledWith(
        'ATTACHMENTS_BUCKET_NOT_CONFIGURED',
        expect.stringContaining('attachmentsBucketName'),
      );
    });

    it('does nothing in LOCAL env regardless of bucket presence', async () => {
      const { service, s3Send, errorLog } = buildService({
        bucketName: undefined,
        appEnv: ENodeEnv.LOCAL,
      });

      await expect(
        service.uploadAttachments([
          {
            path: 'file.pdf',
            file: {
              buffer: Buffer.from('x'),
              mimetype: 'application/pdf',
            } as any,
          },
        ]),
      ).resolves.toBeUndefined();

      expect(s3Send).not.toHaveBeenCalled();
      expect(errorLog).not.toHaveBeenCalled();
    });
  });

  describe('downloadAttachmentFromS3', () => {
    it('throws InternalServerErrorException when bucket is not configured', async () => {
      const { service, s3Send } = buildService({ bucketName: undefined });

      await expect(
        service.downloadAttachmentFromS3('file.pdf'),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      expect(s3Send).not.toHaveBeenCalled();
    });
  });

  describe('deleteAttachmentFromS3', () => {
    it('throws InternalServerErrorException when bucket is not configured', async () => {
      const { service, s3Send } = buildService({ bucketName: undefined });

      await expect(
        service.deleteAttachmentFromS3('file.pdf'),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      expect(s3Send).not.toHaveBeenCalled();
    });
  });
});
