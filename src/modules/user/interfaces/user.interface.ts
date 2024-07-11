export interface ICreateUserRequest {
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
}

export interface IAddUsersFromFileResponse {
  success: boolean;
  duplicateEmails: string[];
  usersAdded: number;
}
