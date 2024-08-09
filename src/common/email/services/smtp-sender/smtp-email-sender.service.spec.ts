import { Test, TestingModule } from '@nestjs/testing';
import { SmtpEmailSenderService } from './smtp-email-sender.service';

describe('SmtpEmailService', () => {
  let service: SmtpEmailSenderService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [SmtpEmailSenderService],
    }).compile();

    service = module.get<SmtpEmailSenderService>(SmtpEmailSenderService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
