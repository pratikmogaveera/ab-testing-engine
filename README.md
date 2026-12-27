# ab-testing-engine

Deterministic A/B testing engine — experiment management, stateless user bucketing, traffic rollout control, event tracking, and conversion analytics.

## Purpose

A backend service for running controlled experiments. The core idea: assign the same user to the same variant every time, without storing the assignment — purely via deterministic hashing. Built to understand how systems like Optimizely and LaunchDarkly work under the hood.

## Tech Stack

- **Backend:** NestJS, TypeScript
- **Database:** PostgreSQL (Drizzle ORM)
- **Cache:** Redis
- **Deployment:** Railway

## How to Run

```bash
# Install dependencies
pnpm install

# Set up environment
cp .env.example .env

# Run migrations
pnpm db:migrate

# Start development server
pnpm start:dev
```

## File Structure

```
ab-testing-engine/
├── src/
│   ├── app.module.ts           — root module
│   ├── main.ts                 — entry point
│   ├── config/
│   │   └── env.ts              — Zod env schema + validation
│   ├── db/
│   │   ├── schema.ts           — Drizzle schema (experiments, variants, events)
│   │   ├── database.module.ts  — global DB module
│   │   └── database.service.ts — Drizzle connection via pg
│   ├── pipes/
│   │   └── zod-validation-pipe.ts — reusable Zod validation pipe
│   ├── experiments/            — experiment CRUD + status transitions
│   │   ├── experiments.module.ts
│   │   ├── experiments.controller.ts
│   │   ├── experiments.service.ts
│   │   └── experiments.dto.ts  — Zod DTOs for create/update/status
│   ├── assignment/             — deterministic bucketing logic
│   │   ├── assignment.module.ts
│   │   ├── assignment.controller.ts
│   │   └── assignment.service.ts
│   ├── events/                 — impression + conversion tracking
│   │   ├── events.module.ts
│   │   ├── events.controller.ts
│   │   ├── events.service.ts
│   │   └── events.dto.ts
│   ├── results/                — aggregated conversion stats per variant
│   │   ├── results.module.ts
│   │   ├── results.controller.ts
│   │   └── results.service.ts
│   └── lib/
│       └── helpers.ts          — generateHash + state machine
├── drizzle/                    — migration files
├── drizzle.config.ts           — Drizzle kit config
├── .env.example                — environment variable template
├── AB Testing Engine.postman_collection.json — Postman collection
├── PLAN.md                     — build roadmap
└── NOTES.md                    — concepts and learnings
```

## Resources

- [Drizzle ORM Docs](https://orm.drizzle.team)
- [NestJS Docs](https://docs.nestjs.com)
- [How Optimizely bucketing works](https://docs.developers.optimizely.com/full-stack/docs/how-bucketing-works)
