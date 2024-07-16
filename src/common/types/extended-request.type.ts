import { User } from '@common/database/models/user.model';
import { Request } from 'express';

export type TExtendedRequest = Request & { user: User };
