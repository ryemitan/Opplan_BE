import * as Joi from 'joi';
import { ENodeEnv } from '@common/enums/node-env.enum';

export const configValidationSchema = Joi.object({
  app: Joi.object({
    port: Joi.number().required(),
    name: Joi.string().required(),
    apiUrl: Joi.string().required(),
    env: Joi.string()
      .valid(...Object.values(ENodeEnv))
      .required(),
    logging: Joi.boolean().default(true).optional(),
  }).required(),
  seqLogger: Joi.object({
    apiKey: Joi.string().required(),
    serverUrl: Joi.string().required(),
    apiUrl: Joi.string().required(),
    serviceName: Joi.string().optional(),
    applicationName: Joi.string().optional(),
  }),
  mongoDatabase: Joi.object({
    name: Joi.string().required(),
    username: Joi.string().optional(),
    password: Joi.string().optional(),
    host: Joi.string().required(),
    port: Joi.number().required(),
  }).required(),
  postgresDatabase: Joi.object({
    name: Joi.string().required(),
    username: Joi.string().required(),
    password: Joi.string().required(),
    host: Joi.string().required(),
    port: Joi.number().required(),
    logging: Joi.boolean().required(),
  }).required(),
  okta: Joi.object({
    issuer: Joi.string().required(),
    clientId: Joi.string().required(),
    audience: Joi.string().required(),
  }).required(),
  aws: Joi.object({
    s3: Joi.object({
      opPlanBucketName: Joi.string().required(),
      usersBulkUploadTemplateBucketName: Joi.string().required(),
      usersBulkUploadTemplateFileName: Joi.string().required(),
    }),
    ses: Joi.object({
      senderEmail: Joi.string().required(),
    }),
  }),
  mailing: Joi.object({
    smtp: Joi.object({
      server: Joi.string().required(),
      port: Joi.number().required(),
      username: Joi.string().required(),
      password: Joi.string().required(),
      senderEmail: Joi.string().required(),
    }),
  }),
});
