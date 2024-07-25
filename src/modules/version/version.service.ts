import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as process from 'process';

@Injectable()
export class VersionService {
  private readonly version: string;

  constructor() {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf-8'),
    );
    this.version = packageJson.version;
  }

  getVersion(): string {
    return this.version;
  }
}
