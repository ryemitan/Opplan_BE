import { Document } from 'mongoose';

export interface User extends Document {
  readonly name: string;
  readonly email: string;
}

export interface ICreateUserRequest {
  name: string;
  email: string;
}
