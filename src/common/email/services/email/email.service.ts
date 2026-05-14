import { Inject, Injectable, Logger } from '@nestjs/common';
import { TEmailPayload } from '@common/email/types/email-payload.type';
import { IEmailData } from '@common/email/interfaces/email-data.interface';
import { EmailTemplateType } from '@common/email/enums/email-template-type.enum';
import { IEmailSender } from '@common/email/interfaces/email-sender.interface';
import {
  EmailServiceToUse,
  IEmailModuleOptions,
} from '@common/email/interfaces/email-module-options.interface';
import { SesEmailSenderService } from '@common/email/services/senders/ses-sender/ses-email-sender.service';
import { SmtpEmailSenderService } from '@common/email/services/senders/smtp-sender/smtp-email-sender.service';
import { MODULE_OPTIONS_TOKEN } from '@common/email/config-module/config.module';
import * as path from 'node:path';
import * as ejs from 'ejs';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly emailSender: IEmailSender;

  constructor(
    @Inject(MODULE_OPTIONS_TOKEN) private moduleOptions: IEmailModuleOptions,
  ) {
    const { serviceToUse, ses, smtp } = moduleOptions;

    this.emailSender =
      serviceToUse === EmailServiceToUse.SES
        ? new SesEmailSenderService(ses)
        : new SmtpEmailSenderService(smtp);
  }

  async sendEmail(
    receiverEmails: string[],
    payload: TEmailPayload,
    ccEmails?: string[],
    customSubject?: string,
  ): Promise<void> {
    if (!receiverEmails.length) {
      return;
    }

    const { subject, body } = await this.getEmailData(payload);

    await this.emailSender
      .send(receiverEmails, ccEmails ?? [], customSubject ?? subject, body)
      .catch((err) => {
        this.logger.error('Failed to send email', err);
        throw err;
      });
  }

  private async getEmailData(payload: TEmailPayload): Promise<IEmailData> {
    const {
      opPlanIsReadyForReview,
      opPlanIsApproved,
      opPlanIsRejected,
      opIsCleared,
      opIsReopened,
      responseToFeedback,
      commentDirectInteractionGrouped,
    } = this.moduleOptions.emailTemplates.templateFilesNames;
    const { type, data } = payload;

    if (type === EmailTemplateType.OP_IS_READY_FOR_REVIEW) {
      const templatePath = this.getTemplatePath(opPlanIsReadyForReview);
      const body = await ejs.renderFile(templatePath, {
        operational_plan_name: data.operationPlanName,
        operational_plan_url: data.operationalPlanUrl,
      });

      return {
        subject: `Request for Review of ${data.operationPlanName}`,
        body,
      };
    }
    if (type === EmailTemplateType.OP_IS_CLEARED) {
      const templatePath = this.getTemplatePath(opIsCleared);
      const body = await ejs.renderFile(templatePath, {
        operational_plan_name: data.operationPlanName,
        operational_plan_url: data.operationalPlanUrl,
        approver_first_name: data.approverFirstName,
        approver_last_name: data.approverLastName,
      });

      return {
        subject: `${data.operationPlanName} Is Cleared`,
        body,
      };
    }
    if (type === EmailTemplateType.OP_IS_APPROVED) {
      const templatePath = this.getTemplatePath(opPlanIsApproved);
      const body = await ejs.renderFile(templatePath, {
        operational_plan_name: data.operationPlanName,
        operational_plan_url: data.operationalPlanUrl,
        approved_by: data.approvedBy,
      });

      return {
        subject: `${data.operationPlanName} Is Approved`,
        body,
      };
    }
    if (type === EmailTemplateType.OP_IS_REJECTED) {
      const templatePath = this.getTemplatePath(opPlanIsRejected);
      const body = await ejs.renderFile(templatePath, {
        operational_plan_name: data.operationPlanName,
        operational_plan_url: data.operationalPlanUrl,
        rejected_by: data.rejectedBy,
        feedback_content: data.feedbackContent,
      });

      return {
        subject: `${data.operationPlanName} Requires Revision`,
        body,
      };
    }
    if (type === EmailTemplateType.OP_IS_REOPENED) {
      const templatePath = this.getTemplatePath(opIsReopened);
      const body = await ejs.renderFile(templatePath, {
        link_to_op: data.linkToOp,
        reopened_by: data.reopenedBy,
        operational_plan_name: data.operationPlanName,
      });

      return {
        subject: `Re-open Notification: ${data.operationPlanName}`,
        body,
      };
    }
    if (type === EmailTemplateType.RESPONSE_TO_FEEDBACK) {
      const templatePath = this.getTemplatePath(responseToFeedback);
      const body = await ejs.renderFile(templatePath, {
        response_content: data.response,
        response_url: data.linkToResponse,
        feedback_created_at: data.feedbackCreatedAt,
        operational_plan_name: data.operationPlanName,
      });

      return {
        subject: `New Response to Your Feedback on ${data.operationPlanName}.`,
        body,
      };
    }
    if (type === EmailTemplateType.COMMENT_DIRECT_INTERACTION_GROUPED) {
      const templatePath = this.getTemplatePath(
        commentDirectInteractionGrouped,
      );
      const body = await ejs.renderFile(templatePath, {
        ...data,
      });

      return {
        subject: data.email_subject,
        body,
      };
    }

    throw new Error('No such email type');
  }

  private getTemplatePath(templateFileName: string): string {
    return path.resolve(
      this.moduleOptions.emailTemplates.baseDirPath,
      templateFileName,
    );
  }
}
