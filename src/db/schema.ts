import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const experimentsTable = pgTable('experiments', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: text('key').unique().notNull(),
  name: text('name').notNull(),
  description: text('description'),
  status: text('status', { enum: ['draft', 'running', 'paused', 'concluded'] })
    .notNull()
    .default('draft'),
  trafficPercentage: integer('traffic_percentage').notNull().default(100),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export const variantsTable = pgTable('variants', {
  id: uuid('id').primaryKey().defaultRandom(),
  experimentId: uuid('experiment_id')
    .notNull()
    .references(() => experimentsTable.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  weight: integer('weight').notNull().default(100),
});

export const eventsTable = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  experimentId: uuid('experiment_id')
    .notNull()
    .references(() => experimentsTable.id, { onDelete: 'restrict' }),
  variantId: uuid('variant_id')
    .notNull()
    .references(() => variantsTable.id, { onDelete: 'restrict' }),
  userId: text('user_id').notNull(),
  eventType: text('event_type', {
    enum: ['impression', 'conversion', 'custom'],
  }).notNull(),
  metadata: jsonb('metadata'),
  occurredAt: timestamp('occurred_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Relations

export const experimentsRelations = relations(experimentsTable, ({ many }) => ({
  variants: many(variantsTable),
}));

export const variantsRelations = relations(variantsTable, ({ one }) => ({
  experiments: one(experimentsTable, {
    fields: [variantsTable.experimentId],
    references: [experimentsTable.id],
  }),
}));
