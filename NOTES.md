# ab-testing-engine — Learning Notes

---

## 1. Core Concepts

### What is an A/B Test?

A controlled experiment where you split your user base into groups, show each group a different variant of a feature, and measure which performs better (higher conversion rate, clicks, signups, etc.).

Key components:
- **Experiment** — the test (e.g., "checkout button color")
- **Variants** — the versions (control = current, treatment = new)
- **Traffic %** — what % of users are even in this experiment
- **Variant weights** — of enrolled users, how to split across variants
- **Events** — impressions (saw it) and conversions (did the goal action)

### Two-Level Bucketing

Most people think there's one decision: "which variant does this user get?" There are actually two:

1. **Enrollment** — is this user in the experiment at all? (controlled by `traffic_percentage`)
2. **Variant assignment** — of enrolled users, which variant do they get? (controlled by variant `weight`)

These are intentionally separate:
- You might want to roll out an experiment to 10% of users first, then ramp up
- The enrollment decision and variant decision use different hash salts to prevent statistical correlation

### Deterministic Bucketing

The assignment is stateless — no DB write, no lookup. Same user always gets the same variant for the same experiment.

How:
```
// Step 1 — Enrollment
bucket = hash(userId + experimentKey + "enrollment") % 100
enrolled = bucket < experiment.traffic_percentage

// Step 2 — Variant (only if enrolled)
bucket = hash(userId + experimentKey + "variant") % 100
// Map to variant using cumulative weights
// e.g., weights [50, 50]:
//   bucket 0–49  → control
//   bucket 50–99 → treatment
```

Why two separate hashes and not one?
If you used the same hash for both enrollment and variant, users near the boundary of the traffic % would always land in the same variant — introducing bias. Separate salts make them independent.

### Feature Flags vs A/B Tests

| | Feature Flag | A/B Test |
|---|---|---|
| Variants | Boolean (on/off) | Named variants with weights |
| Goal | Rollout control | Measure impact |
| Analytics | Not required | Core requirement |
| Traffic control | Optional | Built-in |

A/B tests are feature flags with analytics on top.

## 2. Schema Design (Phase 1)

### Tables

| Table | Purpose |
|-------|---------|
| `experiments` | The test definition — key, status, traffic %, timestamps |
| `variants` | The versions within an experiment — name, weight |
| `events` | Append-only log of impressions and conversions |

### Timestamp Handling

Always use `{ withTimezone: true }` on Drizzle timestamp columns — maps to `TIMESTAMPTZ` in Postgres, which stores values in UTC internally. Plain `TIMESTAMP` has no timezone awareness and can cause subtle bugs across environments.

### FK Delete Strategies

| Relationship | Strategy | Reason |
|---|---|---|
| `variants → experiments` | `cascade` | Variants have no meaning without their experiment |
| `events → experiments` | `restrict` | Events are the historical record — preserve them |
| `events → variants` | `restrict` | Same reasoning — event data must not be wiped |

### Soft Delete

`experiments` has a `deleted_at` nullable timestamp instead of hard delete. Reason: `events` reference experiment and variant IDs — hard deleting an experiment would orphan all its historical event data. Soft delete preserves the full audit trail while hiding the experiment from active queries.

### `$onUpdate` for `updated_at`

Drizzle's `.$onUpdate(() => new Date())` automatically sets `updated_at` to the current timestamp on every update — no need to manually set it in service code.

---

## Q&A

### Why not store the assignment in the DB?

Storing assignments means a DB write on every incoming request (or a lookup to check if already assigned). The hot path would be bottlenecked by DB throughput. Stateless hashing scales infinitely — same CPU cost regardless of user count.

### Why validate variant weights in the app layer, not the DB?

Postgres `CHECK` constraints apply per row. Enforcing that multiple rows in `variants` for the same `experiment_id` sum to 100 requires a constraint across rows — which would need a trigger or deferred constraint. App layer is simpler, testable, and gives better error messages.

### Why soft delete experiments?

Event data (`events` table) references experiment and variant IDs. Hard deleting an experiment would orphan historical events or require cascading deletes. Soft delete preserves the full audit trail.
---

## 3. Assignment Endpoint (Phase 2)

### Two-Step Hashing

Assignment is stateless — no DB write, no lookup. Same `userId` + `experimentKey` always produces the same result via deterministic hashing.

```ts
// Step 1 — Enrollment check
const enrollmentBucket = parseInt(hash(userId + key + 'enrollment').slice(0, 8), 16) % 100;
const enrolled = enrollmentBucket < experiment.trafficPercentage;

// Step 2 — Variant assignment (enrolled users only)
const variantBucket = parseInt(hash(userId + key + 'variant').slice(0, 8), 16) % 100;
// Map to variant using cumulative weights
```

### Why two separate hashes?

Using the same hash for both enrollment and variant assignment would create correlation — users near the traffic % boundary would always land in the same variant, skewing the distribution. Separate salts (`"enrollment"` / `"variant"`) make the two decisions independent.

### Cumulative Weight Mapping

Walk through variants accumulating weights. Stop at the first variant where `variantBucket < cumulative`:

```
variants: [{ name: "control", weight: 50 }, { name: "treatment", weight: 50 }]
variantBucket = 73

control:   cumulative = 50  → 73 < 50? No
treatment: cumulative = 100 → 73 < 100? Yes → treatment ✓
```

Use `for...of` with `break` — `forEach` has no `break`, causing the last matching variant to always win.

### Error Handling

| Situation | Response |
|---|---|
| Experiment not found | `404 Not Found` |
| Experiment not `running` | `404 Not Found` |
| Missing `userId` param | `400 Bad Request` |
| Enrolled but no variant resolved (misconfigured weights) | `500 Internal Server Error` |
| User outside traffic % | `{ enrolled: false, variant: null }` |

`{ enrolled: false, variant: null }` is reserved for the legitimate "not in experiment" state only — not for errors.

### Why `sha256` over murmurhash?

Node's built-in `crypto.createHash('sha256')` — no extra dependency, deterministic across all platforms. First 8 hex chars parsed as base-16 give a 32-bit integer, `% 100` maps it to a 0–99 bucket.

---

## 4. Experiment CRUD — Create (Phase 3)

### Zod DTO Design

Validation lives in a Zod schema, not in the service. Two schemas — one for variants, one for the experiment:

```ts
const CreateExperimentVariantDTO = z.object({
  name: z.string(),
  description: z.string().optional(),
  weight: z.int().min(1).max(99),  // max 99 — a single variant can't take 100% (not an A/B test)
});

const CreateExperimentDTO = z.object({
  key: z.string(),
  name: z.string(),
  trafficPercentage: z.int().min(1).max(100),
  variants: z.array(CreateExperimentVariantDTO)
    .min(2)                          // A/B test requires at least 2 variants
    .refine(sum === 100, { error: 'Variant weights must sum to 100' }),
});
```

### ZodValidationPipe

A reusable NestJS pipe that validates any request body against a Zod schema:

```ts
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private schema: z.ZodType) {}
  transform(value: unknown) {
    const result = z.safeParse(this.schema, value);
    if (!result.success) throw new BadRequestException(result.error.issues);
    return result.data;
  }
}
```

Used at the route level: `@Body(new ZodValidationPipe(CreateExperimentDTO))` — controller receives already-validated, typed data.

`result.error.issues` gives a structured array. `result.error.message` returns a stringified JSON — avoid it.

### Transaction for Experiment + Variants

Experiment and variants are created in a single transaction. If variants insert fails, the experiment insert rolls back — no partial state:

```ts
return await db.transaction(async (tx) => {
  const [experiment] = await tx.insert(experimentsTable).values({...}).returning();
  await Promise.all(dto.variants.map(v => tx.insert(variantsTable).values({...})));
  return experiment;
});
```

`.returning()` gives back the inserted row (including generated `id`) within the transaction — no need to commit first.

`Promise.all` with `.map()` for parallel inserts. The `.map()` callback must use implicit return (no `{}` braces) or explicit `return` — otherwise `Promise.all` receives `[undefined, ...]` and inserts are fire-and-forget.

### Postgres Error Codes

Catch specific Postgres errors using `DatabaseError` from `pg`:

```ts
import { DatabaseError } from 'pg';

} catch (error) {
  if (error instanceof DatabaseError && error.code === '23505')
    throw new ConflictException(`Key already exists`);
  throw error;
}
```

| Code | Meaning |
|---|---|
| `23505` | Unique constraint violation |
| `23503` | Foreign key violation |
| `23502` | Not null violation |

### State Machine

Experiments have a fixed set of allowed status transitions:

```
draft → running → paused → running → concluded
                         ↘ concluded
```

Enforced in the service via a transition map — invalid transitions throw `BadRequestException`. Terminal state: `concluded` (no transitions out).

---

## 5. Experiment CRUD — GET + UPDATE (Phase 3 continued)

### Drizzle Relations (v0.45)

Relations are defined using the `relations` function (not `defineRelations` — that's a newer RC API not available in v0.45). Relations live in `schema.ts` alongside the table definitions and are included in the schema export passed to `drizzle()`.

Two types:
- `many()` — one-to-many (experiment has many variants)
- `one()` with `fields` and `references` — many-to-one (variant belongs to experiment)

Relations don't affect the DB schema — they're application-level only. Foreign keys handle the DB constraint.

### Relational Query API

Once relations are defined and schema is passed to `drizzle({ schema })`, the relational query API becomes available:

- `db.query.experimentsTable.findMany({ with: { variants: true } })` — returns `[{ ...experiment, variants: [...] }]`
- `db.query.experimentsTable.findFirst({ ... })` — returns a single object or `undefined`

`with` is explicit — relations are only loaded when you ask for them. Without `with: { variants: true }`, variants are not included.

`findFirst` vs `findMany` — use `findFirst` for single-record lookups. It returns the object directly (not an array), so no destructuring needed.

### Soft-Delete Filter

All read and update queries must filter deleted experiments using `isNull(experimentsTable.deletedAt)`. Without it, deleted experiments appear in results.

### Update Endpoint Patterns

**Conditional spread for partial updates:**

Only update fields that are provided. Two different checks depending on the field:
- For fields that can be cleared (like `description`): use `!== undefined` — otherwise sending `""` or `null` would be skipped by a falsy check
- For fields that can't be empty (like `name` with `min(1)`): falsy check is safe since the DTO already rejects empty strings

**Empty body guard:**

If all fields are `undefined`, `.set({})` causes a Drizzle error. Guard against it at the top of the service method with a `BadRequestException`.

**404 after update:**

`.update().returning()` returns an empty array if no rows matched (experiment not found or already deleted). Destructure the first element and throw `NotFoundException` if undefined.

### Drizzle + Postgres Error Wrapping

Drizzle wraps Postgres errors in `DrizzleQueryError`. The original `DatabaseError` is in `error.cause`. Always check `(error as any)?.cause` before accessing `.code`:

```
error (DrizzleQueryError)
  └── cause (DatabaseError)
        └── code: '23505'
```

---

## 6. Status Transitions (Phase 3 continued)

### State Machine

Experiments follow a strict transition map defined in `src/lib/helpers.ts`:

| Current | Allowed next states |
|---|---|
| `draft` | `running`, `concluded` |
| `running` | `paused`, `concluded` |
| `paused` | `running`, `concluded` |
| `concluded` | — (terminal) |

`concluded` is a terminal state. The state machine uses `['no-next-state-available']` as a TypeScript workaround to avoid `never[]` inference — at runtime `dto.status` can never match that string, so the check always fails for concluded experiments.

### Implementation Pattern

1. Fetch current experiment (need current status to validate transition)
2. Check `stateMachine[currentStatus].includes(requestedStatus)` — if false, throw `BadRequestException`
3. Update status in DB
4. Return updated experiment

The state machine is a plain object constant — no library needed.

### DTO Enum

`ExperimentStatusChangeDTO` uses `z.enum(['running', 'paused', 'concluded'])` — `draft` is excluded since you can never transition TO draft. It's only set at creation.

---

## 7. Soft Delete (Phase 3 continued)

### Pattern

Soft delete sets `deletedAt` to `new Date()` instead of removing the row. This preserves historical event data that references experiment and variant IDs.

The where clause must include `isNull(experimentsTable.deletedAt)` — without it, an already-deleted experiment would have its `deletedAt` overwritten with a new timestamp and no 404 would be thrown.

If `.update().returning()` returns an empty array, the experiment either doesn't exist or is already deleted — both cases return `NotFoundException('No active experiment found')`.

All read queries (`get`, `getByKey`, `statusChange`, `update`) also filter by `isNull(deletedAt)` — deleted experiments are invisible to the API.

---

## 8. Event Tracking (Phase 4)

### Track Endpoint

`POST /experiments/:key/track` — appends an event (impression or conversion) to the event log for a specific experiment.

### Validation Steps

Before inserting, the service validates:
1. Experiment exists and is `running` — events on paused/concluded experiments are rejected with 404
2. `variantId` belongs to this experiment — prevents cross-experiment event pollution. Fetch experiment with `{ with: { variants: true } }` and check `experiment.variants.some(v => v.id === dto.variantId)`

If variant validation is skipped, a valid UUID from another experiment would pass the FK constraint and corrupt the analytics data.

### DTO

```
userId    — string, min(1)
variantId — UUID (z.uuidv4())
eventType — 'impression' | 'conversion' | 'custom'
metadata  — record<string, unknown>, optional JSONB
```

### Event Types

| Type | Meaning |
|---|---|
| `impression` | User was shown the variant |
| `conversion` | User completed the goal action |
| `custom` | Any other trackable event |

### Append-Only

Events are never updated or deleted — they are an immutable audit log. The results endpoint (Phase 5) aggregates them.

---

## 9. Results Endpoint (Phase 5)

### Goal

`GET /experiments/:key/results` — returns per-variant aggregated stats: impressions, conversions, and conversion rate. Works for any non-deleted experiment (not just `running`) — you need results for concluded experiments too.

### SQL Aggregation with GROUP BY

`GROUP BY` splits rows into groups — one per variant. Without it, aggregate functions like `COUNT` operate over the entire result set and return a single row. With `GROUP BY variant_id`, each `COUNT` runs independently per group.

### LEFT JOIN for Zero-Event Variants

A plain `INNER JOIN` between `variants` and `events` drops variants with no events. `LEFT JOIN` keeps all variants and fills event columns with `NULL` when no match exists. This matters for experiments that just started — a variant with no traffic yet should still appear in results with counts of 0.

Join chain: `experiments → variants → events`

The events join must be on `variant_id`, not `experiment_id`. Joining events to the experiment (not the variant) causes all events for the whole experiment to appear on every variant row before `GROUP BY` runs — every variant ends up with the same total count.

### Conditional COUNT Pattern

Two counts from one table in a single query:

```sql
COUNT(CASE WHEN event_type = 'impression' THEN 1 END)::int
COUNT(CASE WHEN event_type = 'conversion' THEN 1 END)::int
```

`CASE WHEN` returns `1` on match, `NULL` otherwise. `COUNT` ignores `NULL`s. `::int` casts Postgres's `bigint` output to a regular integer — without it, the value comes back as a string.

In Drizzle, use the `sql` template literal since conditional COUNT is not a built-in function:

```ts
sql<number>`COUNT(CASE WHEN ${eventsTable.eventType}='impression' THEN 1 END)::int`
```

### Conversion Rate

`conversionRate = conversions / impressions`

The denominator is impressions — not total events, not (impressions + conversions). Conversion rate answers: "of the users who *saw* this variant, how many converted?"

Edge case: `impression === 0` → return `0` instead of dividing. `0 / 0 = NaN` in JavaScript, which serializes to `null` in JSON. Guard it explicitly:

```ts
variant.impression === 0 ? 0 : variant.conversion / variant.impression
```

### 404 from an Aggregation Query

Unlike `findFirst`, an aggregation query always returns an array — even when no rows match. An empty array `[]` means the experiment doesn't exist. Check `.length` after the query:

```ts
if (!result.length) throw new NotFoundException('Experiment not found');
```

### Module Organization

Results (read/analytics) belongs in its own `ResultsModule`, separate from `EventsModule` (write/tracking). Mixing them turns `events.service.ts` into a file that handles both ingestion and aggregation — different responsibilities that grow independently (Phase 7 adds statistical significance on top of results).

| Module | Responsibility |
|---|---|
| `EventsModule` | Append event logs — write path |
| `ResultsModule` | Aggregate and report — read/analytics path |
