// Ensure NODE_ENV=test so the app loads config.test.json
process.env.NODE_ENV = 'test';

jest.setTimeout(30000);

// ─── AWS SDK Mocks ───────────────────────────────────────────────────────────
// S3 Client - used in FileService
jest.mock('@aws-sdk/client-s3', () => {
  const send = jest.fn().mockResolvedValue({
    Body: {
      transformToByteArray: jest.fn().mockResolvedValue(new Uint8Array()),
    },
    ContentType: 'application/octet-stream',
    ContentLength: 0,
    $metadata: { httpStatusCode: 200 },
  });
  return {
    S3Client: jest.fn().mockImplementation(() => ({ send })),
    PutObjectCommand: jest.fn(),
    GetObjectCommand: jest.fn(),
    DeleteObjectCommand: jest.fn(),
    HeadObjectCommand: jest.fn(),
    GetObjectAclCommand: jest.fn(),
    ListObjectsV2Command: jest.fn(),
  };
});

jest.mock('@aws-sdk/lib-storage', () => ({
  Upload: jest.fn().mockImplementation(() => ({
    done: jest.fn().mockResolvedValue({ Location: 'https://s3.test/fake-key' }),
  })),
}));

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn().mockResolvedValue('https://s3.test/presigned-url'),
}));

// SQS Client - used in SqsService
jest.mock('@aws-sdk/client-sqs', () => {
  const send = jest.fn().mockResolvedValue({
    MessageId: 'test-message-id',
    $metadata: { httpStatusCode: 200 },
  });
  return {
    SQSClient: jest.fn().mockImplementation(() => ({ send })),
    SendMessageCommand: jest.fn(),
    ReceiveMessageCommand: jest.fn(),
    DeleteMessageCommand: jest.fn(),
  };
});

// SES Client - used in SesEmailSenderService (production only, but mock defensively)
jest.mock('@aws-sdk/client-ses', () => {
  const send = jest.fn().mockResolvedValue({
    MessageId: 'test-ses-message-id',
    $metadata: { httpStatusCode: 200 },
  });
  return {
    SESClient: jest.fn().mockImplementation(() => ({ send })),
    SendEmailCommand: jest.fn(),
  };
});

// Secrets Manager - used at startup for non-local envs (won't be called in test env,
// but mock defensively to prevent any accidental real calls)
jest.mock('@aws-sdk/client-secrets-manager', () => {
  const send = jest.fn().mockResolvedValue({
    SecretString: '{}',
    $metadata: { httpStatusCode: 200 },
  });
  return {
    SecretsManagerClient: jest.fn().mockImplementation(() => ({ send })),
    GetSecretValueCommand: jest.fn(),
  };
});

// Credential provider - used by some AWS SDK internals
jest.mock('@aws-sdk/credential-provider-node', () => ({
  defaultProvider: jest.fn().mockReturnValue(() =>
    Promise.resolve({
      accessKeyId: 'test-access-key-id',
      secretAccessKey: 'test-secret-access-key',
    }),
  ),
}));

// ─── Email / Nodemailer Mock ──────────────────────────────────────────────────
// Used by SmtpEmailSenderService (the non-production email sender)
jest.mock('nodemailer', () => ({
  createTransport: jest.fn().mockReturnValue({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'test-email-id' }),
    verify: jest.fn().mockResolvedValue(true),
  }),
}));

// ─── Puppeteer Mock ───────────────────────────────────────────────────────────
// Used by PdfService for PDF generation
jest.mock('puppeteer', () => ({
  launch: jest.fn().mockResolvedValue({
    newPage: jest.fn().mockResolvedValue({
      setContent: jest.fn().mockResolvedValue(undefined),
      pdf: jest.fn().mockResolvedValue(Buffer.from('fake-pdf-content')),
      goto: jest.fn().mockResolvedValue(undefined),
      waitForSelector: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
    }),
    close: jest.fn().mockResolvedValue(undefined),
    pages: jest.fn().mockResolvedValue([]),
  }),
}));

// ─── Okta JWT Verifier Mock ───────────────────────────────────────────────────
// The actual guard is overridden in createTestApp(), but mock the constructor
// to prevent any attempted network call during module instantiation
jest.mock('@okta/jwt-verifier', () =>
  jest.fn().mockImplementation(() => ({
    verifyAccessToken: jest.fn().mockResolvedValue({
      claims: { sub: 'test@test.com', uid: 'test-uid' },
    }),
  })),
);
