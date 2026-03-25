import { CommonLoggerService } from "../common-logger.service";
import { calcProcessingTime } from "../utils/helper-functions";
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

  public constructor(public logger: CommonLoggerService) {}

  private getErrorMessage(err: unknown): string {
    if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
      return err.message;
    }
    return "Unknown error";
  }

  public request({ rid, queue, eventName, payload }: RabbitMQInterceptorRequestLogInput) {
    const message = `Receive enter. ${eventName} from ${queue}`;
    const params = {
      module: this.module,
      rid,
      type: "Receive enter",
      queue,
      eventName,
      payload: this.logger.cutOffString(this.logger.stringifyForLog(payload)),
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public response({ rid, queue, eventName, startTime, endTime }: RabbitMQInterceptorResponseLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Receive exit. ${eventName} from ${queue} ${processingTime}`;
    const params = {
      module: this.module,
      rid,
      type: "Receive exit",
      queue,
      eventName,
      processingTime,
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }

  public fail({ rid, queue, eventName, startTime, endTime, err = {} }: RabbitMQInterceptorFailLogInput) {
    const processingTime = calcProcessingTime(startTime, endTime);
    const message = `Receive exit. ${eventName} from ${queue} ${processingTime}. Error: ${this.getErrorMessage(err)}`;
    const params = {
      module: this.module,
      rid,
      type: "Receive exit",
      queue,
      eventName,
      processingTime,
      err,
    };
    this.logger.warn(message, params, { functionDepth: 1 });
  }
}
