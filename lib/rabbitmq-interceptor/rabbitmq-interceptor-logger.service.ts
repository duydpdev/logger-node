import type { Logger as PinoLogger } from "pino";

import { CommonLoggerService } from "../common-logger.service";
import { calcProcessingTime, getErrorMessage } from "../utils/helper-functions";
import type { Rid } from "../utils/service.i";

// ----------------------------------------------

export interface RabbitMQInterceptorRequestLogInput {
  rid: Rid;
  queue: string;
  eventName: string;
  payload: unknown;
}

export interface RabbitMQInterceptorResponseLogInput {
  rid: Rid;
  queue: string;
  eventName: string;
  startTime: number;
  endTime: number;
}

export interface RabbitMQInterceptorFailLogInput {
  rid: Rid;
  queue: string;
  eventName: string;
  startTime: number;
  endTime: number;
  err?: unknown;
}

export class RabbitMQInterceptorLoggerService {
  private readonly module = "rabbitmq-interceptor";
  private readonly pino: PinoLogger;

  public constructor(public logger: CommonLoggerService) {
    this.pino = logger.child({ module: this.module });
  }

  public request({ rid, queue, eventName, payload }: RabbitMQInterceptorRequestLogInput) {
    const params = {
      rid,
      type: "Receive enter",
      queue,
      eventName,
      payload,
    };
    this.pino.info(params, `Receive enter. ${eventName} from ${queue}`);
  }

  public response({ rid, queue, eventName, startTime, endTime }: RabbitMQInterceptorResponseLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      rid,
      type: "Receive exit",
      queue,
      eventName,
      processingTime,
    };
    this.pino.info(params, `Receive exit. ${eventName} from ${queue} ${processingTime}`);
  }

  public fail({ rid, queue, eventName, startTime, endTime, err = {} }: RabbitMQInterceptorFailLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const params = {
      rid,
      type: "Receive exit",
      queue,
      eventName,
      processingTime,
      err,
    };
    this.pino.warn(params, `Receive exit. ${eventName} from ${queue} ${processingTime}. Error: ${getErrorMessage(err)}`);
  }
}
