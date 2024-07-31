import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { AWS_REGION } from '@common/constanst/constants';

@Injectable()
export class UploadService {
  private readonly s3: S3Client;

  constructor(private readonly config: AppConfigService) {
    this.s3 = new S3Client({
      region: AWS_REGION,
      credentials: defaultProvider(),
    });
  }

  async uploadBase64Image(base64Image: string): Promise<string> {
    const buffer = Buffer.from(
      base64Image.replace(/^data:image\/\w+;base64,/, ''),
      'base64',
    );
    const type = base64Image.split(';')[0].split('/')[1];
    const key = `${uuid()}.${type}`;
    const Bucket = this.config.awsS3BucketNameOpPlan;

    const params = {
      Bucket,
      Key: key,
      Body: buffer,
      ContentEncoding: 'base64',
      ContentType: `image/${type}`,
    };

    try {
      await this.s3.send(new PutObjectCommand(params));
      return `https://${Bucket}.s3.${AWS_REGION}.amazonaws.com/${key}`;
    } catch (error) {
      throw new InternalServerErrorException('Failed to upload image');
    }
  }

  async deleteImage(imageUrl: string): Promise<void> {
    const key = imageUrl.split('/').pop();

    const params = {
      Bucket: this.config.awsS3BucketNameOpPlan,
      Key: key,
    };

    try {
      await this.s3.send(new DeleteObjectCommand(params));
    } catch (error) {
      throw new NotFoundException('Failed to delete image');
    }
  }
}
