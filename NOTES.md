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
