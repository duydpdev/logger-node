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

  public constructor(public logger: CommonLoggerService) {}

  public publish({ exchange, routingKey, eventName, payload }: RabbitMQClientPublishInput) {
    const message = `Send ${eventName} to ${exchange}`;
    const params = {
      module: this.module,
      exchange,
      routingKey,
      eventName,
      payload: this.logger.cutOffString(this.logger.stringifyForLog(payload)),
    };
    this.logger.info(message, params, { functionDepth: 1 });
  }
}
