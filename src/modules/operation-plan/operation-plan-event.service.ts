import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RedisService } from '@modules/redis/redis.service';
import { Observable } from 'rxjs';
import {
  getOPOnEditEventKey,
  SseEvent,
} from '@modules/operation-plan/events/operation-plan.events';
import { EOperationPlanSSEEventsType } from '@common/enums/operation-plan.enum';

@Injectable()
export class OperationPlanEventService {
  constructor(
    private readonly eventEmitter: EventEmitter2,
    private readonly redisService: RedisService,
  ) {}

  async publishUserUpdate(operationPlanId: string): Promise<void> {
    const channel =
      this.redisService.getUserStartedOPEditRedisKey(operationPlanId);
    await this.redisService.publishRedisEvent(channel, '');
  }

  async addUserToEditList(
    operationPlanId: string,
    userId: string,
  ): Promise<void> {
    await this.redisService.addUserToEditList(operationPlanId, userId);
    await this.publishUserUpdate(operationPlanId);
  }

  async removeUserFromEditList(
    operationPlanId: string,
    userId: string,
  ): Promise<void> {
    await this.redisService.removeUserFromEditList(operationPlanId, userId);
    await this.publishUserUpdate(operationPlanId);
  }

  emitDocumentUpdate(key: string, operationPlanId: string): void {
    this.eventEmitter.emit(key, operationPlanId);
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

      const documentUpdateListener = () => {
        subscriber.next({
          type: EOperationPlanSSEEventsType.MAIN_DOCUMENT_UPDATED,
        });
      };

      this.eventEmitter.on(
        getOPOnEditEventKey(operationPlanId),
        documentUpdateListener,
      );

      return () => {
        redisSubscriber.unsubscribe();
        redisSubscriber.quit();
        this.eventEmitter.off(
          getOPOnEditEventKey(operationPlanId),
          documentUpdateListener,
        );
      };
    });
  }
}
