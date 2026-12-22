import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Env } from '../config/env.js';
import * as schema from './schema.js';

@Injectable()
export class DatabaseService implements OnModuleInit {
  private logger = new Logger('DatabaseService');
  constructor(private config: ConfigService) {}

  public db!: ReturnType<typeof drizzle<typeof schema>>;

  onModuleInit() {
    this.db = drizzle(
      this.config.get<Env['DATABASE_URL']>('DATABASE_URL') || '',
      { schema },
    );
    this.logger.log('Postgres Database connected');
  }
}
