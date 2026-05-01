import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RedisService } from '@modules/redis/redis.service';
import { Observable } from 'rxjs';
import {
  getOPOnEditEventKey,
  getOPCommentsEventKey,
  SseEvent,
} from '@modules/operation-plan/events/operation-plan.events';
import { OperationPlanSseCommentsUpdatedData } from '@modules/operation-plan/events/operation-plan-sse.types';
import { EOperationPlanSSEEventsType } from '@common/enums/operation-plan.enum';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { UserService } from '@modules/user/user.service';
import { User } from '@common/database/models/user.model';

@Injectable()
export class OperationPlanEventService {
  constructor(
    private readonly userService: UserService,
    private readonly eventEmitter: EventEmitter2,
    private readonly redisService: RedisService,
    private readonly logger: AppLogger,
  ) {}

  async publishUserUpdate(operationPlanId: string): Promise<void> {
    this.logger.log('CALL_PUBLISH_USER_UPDATE_EVENT', {
      operationPlanId,
    });

    const channel =
      this.redisService.getUserStartedOPEditRedisKey(operationPlanId);
    const activeUsersIds = (
      await this.redisService.getEditingUsers(operationPlanId)
    ).map((id) => +id);
    const users = await this.userService.getBaseDataByIds(activeUsersIds);
    await this.redisService.publishRedisEvent(channel, JSON.stringify(users));

    this.logger.log('NEW_USER_UPDATE_EVENT_PUBLISHED_TO_THE_CHANEL', {
      channel,
      operationPlanId,
    });
  }

  async addUserToEditList(
    operationPlanId: string,
    userId: string,
  ): Promise<void> {
    this.logger.log('ADD_USER_TO_OP_EDIT_LIST', {
      userId,
      operationPlanId,
    });
    await this.redisService.addUserToEditList(operationPlanId, userId);
    await this.publishUserUpdate(operationPlanId);
  }

  async removeUserFromEditList(
    operationPlanId: string,
    userId: string,
  ): Promise<void> {
    this.logger.log('REMOVE_USER_FROM_OP_EDIT_LIST', {
      userId,
      operationPlanId,
    });
    await this.redisService.removeUserFromEditList(operationPlanId, userId);
    await this.publishUserUpdate(operationPlanId);
  }

  emitDocumentUpdate(key: string, user: Partial<User>): void {
    this.eventEmitter.emit(key, user);
  }

  emitCommentsUpdate(
    operationPlanId: string,
    payload: OperationPlanSseCommentsUpdatedData,
  ): void {
    this.eventEmitter.emit(getOPCommentsEventKey(operationPlanId), payload);
  }

  async sendSSEEvents(operationPlanId: string) {
    const userStartedOPEditRedisKey =
      this.redisService.getUserStartedOPEditRedisKey(operationPlanId);

    const redisSubscriber = await this.redisService.createRedisSubscriber();
    await redisSubscriber.subscribe(userStartedOPEditRedisKey);

    return new Observable<SseEvent>((subscriber) => {
      redisSubscriber.on('message', (channel, message) => {
        const data = JSON.parse(message);
        let eventType: string;

        if (channel === userStartedOPEditRedisKey) {
          eventType = EOperationPlanSSEEventsType.ACTIVE_UPDATERS;
        } else {
          return;
        }

        subscriber.next({ type: eventType, data });
      });

      const documentUpdateListener = (data: Partial<User>) => {
        subscriber.next({
          type: EOperationPlanSSEEventsType.MAIN_DOCUMENT_UPDATED,
          data,
        });
      };

      const commentsUpdateListener = (
        data: OperationPlanSseCommentsUpdatedData,
      ) => {
        subscriber.next({
          type: EOperationPlanSSEEventsType.COMMENTS_UPDATED,
          data,
        });
      };

      this.eventEmitter.on(
        getOPOnEditEventKey(operationPlanId),
        documentUpdateListener,
      );
      this.eventEmitter.on(
        getOPCommentsEventKey(operationPlanId),
        commentsUpdateListener,
      );

      return () => {
        redisSubscriber.unsubscribe();
        redisSubscriber.quit();
        this.eventEmitter.off(
          getOPOnEditEventKey(operationPlanId),
          documentUpdateListener,
        );
        this.eventEmitter.off(
          getOPCommentsEventKey(operationPlanId),
          commentsUpdateListener,
        );
      };
    });
  }
}
