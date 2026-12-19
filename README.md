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
│   │   └── index.ts            — DB connection
│   ├── experiments/            — experiment CRUD + status transitions
│   ├── assignment/             — deterministic bucketing logic
│   ├── events/                 — impression + conversion tracking
│   └── results/                — conversion rates + statistical significance
├── drizzle/                    — migration files
├── drizzle.config.ts           — Drizzle config
├── .env.example                — environment variable template
├── PLAN.md                     — build roadmap
└── NOTES.md                    — concepts and learnings
```

## Resources

- [Drizzle ORM Docs](https://orm.drizzle.team)
- [NestJS Docs](https://docs.nestjs.com)
- [How Optimizely bucketing works](https://docs.developers.optimizely.com/full-stack/docs/how-bucketing-works)
