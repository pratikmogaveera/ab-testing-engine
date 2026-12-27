import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { envSchema } from './config/env.js';
import { DatabaseModule } from './db/database.module.js';
import { AssignmentModule } from './assignment/assignment.module.js';
import { ExperimentsModule } from './experiments/experiments.module.js';
import { EventsModule } from './events/events.module.js';
import { ResultsModule } from './results/results.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config) => envSchema.parse(config),
    }),
    DatabaseModule,
    AssignmentModule,
    ExperimentsModule,
    EventsModule,
    ResultsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
