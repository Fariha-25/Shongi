import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { Accounts, AuthController } from './accounts.js';
import { CareController } from './care.js';
import { CompanionController } from './companion.js';
import { Database } from './database.js';

@Controller()
class ServiceController {
  @Get()
  index() {
    return { service: 'Shongi API', health: '/health', app: '/app/' };
  }

  @Get('health')
  check() {
    return { status: 'ok' };
  }
}

@Module({
  controllers: [ServiceController, AuthController, CareController, CompanionController],
  providers: [Database, Accounts],
})
export class AppModule {}
