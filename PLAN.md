# ab-testing-engine — Plan

Build a backend A/B testing engine that handles experiment management, deterministic user bucketing, traffic rollout, event tracking, and conversion analytics.

## Progress

- [x] Phase 1 — Project setup: NestJS scaffold, Drizzle, schema, migrations
- [x] Phase 2 — Assignment endpoint: deterministic bucketing, two-step hashing
- [ ] Phase 3 — Experiment CRUD + status transitions *(in progress: create ✓, GET list ✓, GET by key ✓, update ✓, status transitions ✓ — remaining: soft delete)*
- [ ] Phase 4 — Event tracking: impressions + conversions
- [ ] Phase 5 — Results endpoint: conversion rate per variant
- [ ] Phase 6 — Redis caching: experiment config on hot path
- [ ] Phase 7 — Statistical significance: z-test for proportions

---

## Phase 1 — Project Setup

**Goal:** Scaffold NestJS project, configure Drizzle ORM, write schema, run migrations.

**Tasks:**
- `pnpm dlx @nestjs/cli new . --package-manager pnpm`
- Install `drizzle-orm`, `pg`, `drizzle-kit`, `@types/pg`, `@nestjs/config`, `zod`
- Set up env validation: `src/config/env.ts` with Zod schema, wire `ConfigModule` in `app.module.ts`
- Write schema: `experiments`, `variants`, `events`
- Configure `drizzle.config.ts`
- Run first migration, verify tables exist in Postgres

**Key Concepts:** Drizzle schema definition, migration workflow, NestJS module structure, env validation with Zod.

**Done when:** `pnpm db:migrate` succeeds and all 3 tables exist in the database.

---

## Phase 2 — Assignment Endpoint

**Goal:** `GET /experiments/:key/assign?userId=xxx` returns a deterministic variant assignment.

**Tasks:**
- Implement two-step hashing: enrollment check + variant assignment
- Hash function: `murmurhash` or Node's `crypto.createHash`
- Cumulative weight mapping for variant selection
- Return `null` for users outside traffic percentage

**Key Concepts:** Deterministic bucketing, stateless assignment, cumulative weight distribution, two-hash approach (enrollment ≠ variant).

**Done when:** Same userId always returns same variant. Users outside traffic % get `null`. Verified with Postman across multiple userIds.

---

## Phase 3 — Experiment CRUD + Status Transitions

**Goal:** Full lifecycle management for experiments via REST API.

**Tasks:**
- `POST /experiments` — create with variants (validate weights sum to 100)
- `GET /experiments` / `GET /experiments/:key` — list and detail
- `PATCH /experiments/:key/status` — transitions: `draft → running → paused → concluded`
- `DELETE /experiments/:key` — soft delete

**Key Concepts:** Status machine, app-layer validation, soft delete pattern.

**Done when:** All endpoints work, invalid status transitions are rejected, deleted experiments don't appear in list.

---

## Phase 4 — Event Tracking

**Goal:** Track impressions and conversions per user per experiment.

**Tasks:**
- `POST /experiments/:key/track` — record event (impression | conversion | custom)
- Validate userId + variantId belong to this experiment
- Store with `occurred_at` timestamp and optional metadata (JSONB)

**Key Concepts:** Append-only event log, JSONB for flexible metadata.

**Done when:** Events stored correctly, queryable by experiment + variant.

---

## Phase 5 — Results Endpoint

**Goal:** Return conversion rates per variant for a given experiment.

**Tasks:**
- `GET /experiments/:key/results`
- Aggregate: impressions count, conversions count, conversion rate per variant
- Group by variant

**Key Concepts:** SQL aggregation, GROUP BY, computed metrics.

**Done when:** Returns `{ variant, impressions, conversions, rate }` for each variant.

---

## Phase 6 — Redis Caching

**Goal:** Cache experiment configs so the assignment endpoint never hits Postgres on the hot path.

**Tasks:**
- On assignment request: check Redis first, fall back to Postgres, write to cache
- TTL strategy for cache entries
- Invalidate cache on experiment update or status change

**Key Concepts:** Cache-aside pattern, TTL, cache invalidation triggers.

**Done when:** Assignment endpoint reads from Redis on repeat calls. Cache clears on experiment update.

---

## Phase 7 — Statistical Significance

**Goal:** Report whether the difference in conversion rates between variants is statistically significant.

**Tasks:**
- Implement z-test for proportions
- Add `significance` and `confidence` fields to results response
- Understand p-value intuitively — when to trust the result

**Key Concepts:** Z-test for proportions, p-value intuition, confidence level, when to stop an experiment.

**Done when:** Results endpoint returns confidence level and significant/not flag per variant pair.
