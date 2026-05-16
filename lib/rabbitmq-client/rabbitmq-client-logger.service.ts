import type { Logger as PinoLogger } from "pino";

import { CommonLoggerService } from "../common-logger.service";

// ----------------------------------------------

export interface RabbitMQClientPublishInput {
  exchange: string;
  routingKey: string;
  eventName: string;
  payload: unknown;
}

export class RabbitMQClientLoggerService {
  private readonly module = "rabbitmq-client";
  private readonly pino: PinoLogger;

  public constructor(public logger: CommonLoggerService) {
    this.pino = logger.child({ module: this.module });
  }

  public publish({ exchange, routingKey, eventName, payload }: RabbitMQClientPublishInput) {
    const params = {
      exchange,
      routingKey,
      eventName,
      payload,
    };
    this.pino.info(params, `Send ${eventName} to ${exchange}`);
  }
}
