import { Transaction } from 'sequelize';

export interface IAddFeedbackParams {
  reviewId: string;
  userId: number;
  content: string;
  leftBy: string;
  transaction?: Transaction;
}
