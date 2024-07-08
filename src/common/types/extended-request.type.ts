import { User } from '@modules/user/interfaces/user.interface';
import { Request } from 'express';

export type TExtendedRequest = Request & { user: User };
