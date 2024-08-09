import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';

import { Test, TestingModule } from '@nestjs/testing';
import { SesEmailService } from './ses-email-sender.service';
import { EMAIL_MODULE_OPTIONS } from '../../providers/email-module-options.provider';
import { getMockedInstance } from '../../../../../test/utils/get-mocked-instance.util';
import { EmailTemplateType } from '../../enums/email-template-type.enum';

// eslint-disable-next-line max-lines-per-function
describe('EmailService', () => {
  let sesEmailService: SesEmailService;
  let sesClient: SESClient;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SesEmailService,
        {
          provide: EMAIL_MODULE_OPTIONS,
          useValue: {},
        },
      ],
    }).compile();

    sesEmailService = module.get<SesEmailService>(SesEmailService);
    sesClient = getMockedInstance(SESClient);
    //@ts-expect-error access to private field
    SesEmailService.sesClient = sesClient;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(SesEmailService).toBeDefined();
  });

  // eslint-disable-next-line max-lines-per-function
  describe('sendEmail()', () => {
    it('should send an email successfully', async () => {
      const sendSpy = jest
        .spyOn(sesClient, 'send')
        .mockResolvedValue({} as any);

      const recipientEmail = 'recipient@example.com';
      const payload = {
        type: EmailTemplateType.TEST,
        body: { code: 123456 },
      };

      const result = await SesEmailService.sendEmail(recipientEmail, payload);

      expect(result).toBe(true);
      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect(sendSpy).toHaveBeenCalledWith(expect.any(SendEmailCommand));
    });

    it('should throw an error for unsupported email type', async () => {
      const recipientEmail = 'recipient@example.com';
      const payload = {
        type: 'UNSUPPORTED_TYPE' as EmailTemplateType,
        body: { code: 123456 },
      };

      await expect(
        SesEmailService.sendEmail(recipientEmail, payload),
      ).rejects.toThrow('No such email type');
    });

    it('should throw an error if sending email fails', async () => {
      const sendSpy = jest
        .spyOn(sesClient, 'send')
        .mockRejectedValue(new Error('AWS SES error'));

      const recipientEmail = 'recipient@example.com';
      const payload = {
        type: EmailTemplateType.TEST,
        body: { code: 123456 },
      };

      await expect(
        SesEmailService.sendEmail(recipientEmail, payload),
      ).rejects.toThrow('Failed to send an email');
      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect(sendSpy).toHaveBeenCalledWith(expect.any(SendEmailCommand));
    });
  });
});
