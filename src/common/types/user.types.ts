import { User } from '@common/database/models/user.model';

export type TUserBase = Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>;
