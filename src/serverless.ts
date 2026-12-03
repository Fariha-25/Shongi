import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.js';

type RequestHandler = (request: unknown, response: unknown) => unknown;

let pending: Promise<RequestHandler> | undefined;

/** Initializes and caches the NestJS Express handler for serverless requests. */
export function getHandler(): Promise<RequestHandler> {
  if (!pending) {
    pending = NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'] })
      .then(async app => {
        await app.init();
        return app.getHttpAdapter().getInstance() as RequestHandler;
      })
      .catch(error => {
        pending = undefined;
        throw error;
      });
  }
  return pending;
}
