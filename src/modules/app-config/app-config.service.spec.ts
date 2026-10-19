import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AppConfigService } from '@modules/app-config/app-config.service';

const mockConfigService = () => ({ get: jest.fn() });

describe('AppConfigService', () => {
  let service: AppConfigService;
  let configService: { get: jest.Mock };

  const givenConfig = (values: Record<string, string | undefined>) => {
    configService.get.mockImplementation((key: string) => values[key]);
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppConfigService,
        { provide: ConfigService, useFactory: mockConfigService },
      ],
    }).compile();

    service = module.get<AppConfigService>(AppConfigService);
    configService = module.get(ConfigService);
  });

  describe('seqServiceName', () => {
    it('uses seqLogger.serviceName when set', () => {
      givenConfig({
        'seqLogger.serviceName': 'op-plan-api',
        'app.name': 'operation-plan-be-prod',
      });
      expect(service.seqServiceName).toBe('op-plan-api');
    });

    it('falls back to app.name', () => {
      givenConfig({ 'app.name': 'operation-plan-be-prod' });
      expect(service.seqServiceName).toBe('operation-plan-be-prod');
    });

    it('falls back to operation-plan-be when neither key is set', () => {
      givenConfig({});
      expect(service.seqServiceName).toBe('operation-plan-be');
    });
  });

  describe('seqApplicationName', () => {
    it('uses seqLogger.applicationName when set', () => {
      givenConfig({ 'seqLogger.applicationName': 'OP Plan' });
      expect(service.seqApplicationName).toBe('OP Plan');
    });

    it('falls back to Operation Plan when the key is not set', () => {
      givenConfig({ 'app.name': 'operation-plan-be' });
      expect(service.seqApplicationName).toBe('Operation Plan');
    });
  });
});
