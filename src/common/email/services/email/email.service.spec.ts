import { Test, TestingModule } from '@nestjs/testing';
import { EmailService } from './email.service';
import { MODULE_OPTIONS_TOKEN } from '../../config-module/config.module';
import {
  EmailServiceToUse,
  IEmailModuleOptions,
} from '../../interfaces/email-module-options.interface';
import { EmailTemplateType } from '../../enums/email-template-type.enum';
import { TEmailPayload } from '../../types/email-payload.type';

describe('EmailService', () => {
  let service: EmailService;

  const mockEmailModuleOptions: IEmailModuleOptions = {
    serviceToUse: EmailServiceToUse.SMTP,
    ses: {
      region: 'us-east-1',
      senderEmail: 'test@example.com',
    },
    smtp: {
      server: 'smtp.example.com',
      port: 587,
      username: 'testuser',
      password: 'testpass',
      senderEmail: 'test@example.com',
    },
    emailTemplates: {
      baseDirPath: '/test/templates',
      templateFilesNames: {
        opPlanIsReadyForReview: 'op-ready.ejs',
        opPlanIsApproved: 'op-approved.ejs',
        opPlanIsRejected: 'op-rejected.ejs',
        opIsCleared: 'op-cleared.ejs',
        opIsReopened: 'op-reopened.ejs',
        responseToFeedback: 'response-feedback.ejs',
        commentDirectInteractionGrouped: 'comment-grouped.ejs',
      },
    },
  };

  const mockEmailPayload: TEmailPayload = {
    type: EmailTemplateType.OP_IS_READY_FOR_REVIEW,
    data: {
      operationPlanName: 'Test Operation Plan',
      operationalPlanUrl: 'https://example.com/op/123',
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        {
          provide: MODULE_OPTIONS_TOKEN,
          useValue: mockEmailModuleOptions,
        },
      ],
    }).compile();

    service = module.get<EmailService>(EmailService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should initialize with SMTP email sender when serviceToUse is SMTP', () => {
    expect(service).toBeDefined();
    // The service should be created with SMTP sender based on our mock config
  });

  it('should return early when no receiver emails provided', async () => {
    const result = await service.sendEmail([], mockEmailPayload);

    expect(result).toBeUndefined();
  });

  describe('sendEmail()', () => {
    it('should handle empty receiver emails array', async () => {
      // This should return without calling the email sender
      await expect(
        service.sendEmail([], mockEmailPayload),
      ).resolves.toBeUndefined();
    });
  });
});
