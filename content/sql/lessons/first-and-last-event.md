---
title: First and last event per user
description: Getting both ends of a group in one pass, why MIN and MAX cannot bring their row along, and the FIRST_VALUE and LAST_VALUE frame trap.
kind: lesson
track: sql
block: J · Interview queries
order: 70
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use FIRST_VALUE and LAST_VALUE over a window partitioned by user and ordered by time — but set the frame to ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING, or LAST_VALUE returns the current row.
faq:
  - question: Why does LAST_VALUE return the wrong row?
    answer: Because the default frame ends at the current row, so "last" means "last so far". Set the frame to UNBOUNDED FOLLOWING to make it the partition's real last row.
  - question: Can I just use MIN and MAX?
    answer: For the timestamps, yes. For the other columns of those rows, no — GROUP BY destroys the rows, so you cannot get the event type that went with the earliest time.
  - question: What if two events share the earliest timestamp?
    answer: Add a tie-break to the ORDER BY. Without one the chosen row is unspecified and can differ between runs.
  - question: Is two ROW_NUMBER passes better than FIRST_VALUE?
    answer: It is often clearer and lets you return whole rows. FIRST_VALUE is better when you want the ends as extra columns beside every row.
---

A reporting staple: for each user, what did they do first and what did they do
last. The timestamps are easy; carrying the rest of the row along is the
question.

```sql setup
CREATE TABLE events (
    id       INTEGER PRIMARY KEY,
    user_id  INTEGER NOT NULL,
    kind     TEXT    NOT NULL,
    at       TEXT    NOT NULL,
    device   TEXT    NOT NULL
) STRICT;

INSERT INTO events (id, user_id, kind, at, device) VALUES
    (1, 1, 'signup',   '2026-01-05T09:00:00Z', 'web'),
    (2, 1, 'purchase', '2026-02-11T14:20:00Z', 'ios'),
    (3, 1, 'support',  '2026-03-02T11:05:00Z', 'web'),
    (4, 2, 'signup',   '2026-01-20T08:00:00Z', 'android'),
    (5, 2, 'cancel',   '2026-01-22T17:45:00Z', 'web'),
    (6, 3, 'signup',   '2026-02-01T10:00:00Z', 'web'),
    -- Two events sharing a timestamp, deliberately
    (7, 3, 'purchase', '2026-02-01T10:00:00Z', 'ios'),
    (8, 3, 'purchase', '2026-04-18T19:30:00Z', 'web'),
    (9, 4, 'signup',   '2026-03-15T12:00:00Z', 'web');
```

```sql
SELECT user_id, kind, at, device FROM events ORDER BY user_id, at, id;
```

```output
user_id | kind     | at                   | device
--------+----------+----------------------+--------
1       | signup   | 2026-01-05T09:00:00Z | web
1       | purchase | 2026-02-11T14:20:00Z | ios
1       | support  | 2026-03-02T11:05:00Z | web
2       | signup   | 2026-01-20T08:00:00Z | android
2       | cancel   | 2026-01-22T17:45:00Z | web
3       | signup   | 2026-02-01T10:00:00Z | web
3       | purchase | 2026-02-01T10:00:00Z | ios
3       | purchase | 2026-04-18T19:30:00Z | web
4       | signup   | 2026-03-15T12:00:00Z | web
(9 rows)
```

**User 3 has two events at the same instant.** That tie is what separates a
deterministic answer from one that merely looks right.

:::syntax
```sql
FIRST_VALUE(kind) OVER (
    PARTITION BY user_id ORDER BY at, id
) AS first_kind,
LAST_VALUE(kind) OVER (
    PARTITION BY user_id ORDER BY at, id
    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING   -- REQUIRED
) AS last_kind
```
:::

:::warning
`LAST_VALUE` with the **default** frame ends at the current row, so it returns
the current row's value — and every row appears to show the first value. The
explicit frame is not optional.
:::

| Need | Tool |
| --- | --- |
| The first/last **value** on every row | `FIRST_VALUE` / `LAST_VALUE` with a full frame |
| One row per user | `ROW_NUMBER() = 1`, ascending and descending |
| Just the timestamps | `MIN(at)`, `MAX(at)` with `GROUP BY` |

## What MIN and MAX cannot do

```sql
SELECT user_id, MIN(at) AS first_at, MAX(at) AS last_at, COUNT(*) AS events
FROM events
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | first_at             | last_at              | events
--------+----------------------+----------------------+-------
1       | 2026-01-05T09:00:00Z | 2026-03-02T11:05:00Z | 3
2       | 2026-01-20T08:00:00Z | 2026-01-22T17:45:00Z | 2
3       | 2026-02-01T10:00:00Z | 2026-04-18T19:30:00Z | 3
4       | 2026-03-15T12:00:00Z | 2026-03-15T12:00:00Z | 1
(4 rows)
```

Correct, and incomplete. The moment the question becomes "what *kind* of event
was first", `GROUP BY` has nothing to offer — the rows are gone, and `kind` is
not determined by `user_id`.

```sql
SELECT user_id, MIN(at) AS first_at, kind AS first_kind
FROM events
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | first_at             | first_kind
--------+----------------------+-----------
1       | 2026-01-05T09:00:00Z | signup
2       | 2026-01-20T08:00:00Z | signup
3       | 2026-02-01T10:00:00Z | signup
4       | 2026-03-15T12:00:00Z | signup
(4 rows)
```

SQLite answers it anyway, because of its bare-columns extension: with `MIN` or
`MAX`, the other columns come from the matching row. **PostgreSQL and SQL
Server reject this query**, and MySQL returns an arbitrary row. It is a
convenience to know about and not a technique to rely on — the
[department top earner](/sql/department-top-earner/) page shows it breaking as
soon as the aggregate changes.

## FIRST_VALUE and LAST_VALUE

```sql
SELECT DISTINCT user_id,
       FIRST_VALUE(kind) OVER w AS first_kind,
       LAST_VALUE(kind)  OVER w AS last_kind
FROM events
WINDOW w AS (PARTITION BY user_id ORDER BY at, id)
ORDER BY user_id;
```

```output
user_id | first_kind | last_kind
--------+------------+----------
1       | signup     | signup
1       | signup     | purchase
1       | signup     | support
2       | signup     | signup
2       | signup     | cancel
3       | signup     | signup
3       | signup     | purchase
4       | signup     | signup
(8 rows)
```

Eight rows for four users, which is the first sign something is wrong — the
`DISTINCT` was supposed to collapse each user to one row.

It could not, because `last_kind` **differs on every row**. User 1 gets
`signup`, then `purchase`, then `support`: the value is growing as the query
walks through the partition. And the first row of each partition reports its
own `kind` as the "last" one.

That is the single most common window-function bug, and the cause is the
default frame:

```text
default frame    RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW

So LAST_VALUE means "the last row SO FAR" — which on row 1 is row 1, on
row 2 is row 2, and only on the final row is the answer you wanted.
```

`FIRST_VALUE` is unaffected because the frame always starts at the
partition's beginning. `LAST_VALUE` is broken by default, which is a genuinely
unfortunate piece of standard design.

## The fix: name the frame

```sql
SELECT DISTINCT user_id,
       FIRST_VALUE(kind) OVER w AS first_kind,
       LAST_VALUE(kind)  OVER w AS last_kind,
       FIRST_VALUE(at)   OVER w AS first_at,
       LAST_VALUE(at)    OVER w AS last_at
FROM events
WINDOW w AS (
    PARTITION BY user_id
    ORDER BY at, id
    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
)
ORDER BY user_id;
```

```output
user_id | first_kind | last_kind | first_at             | last_at
--------+------------+-----------+----------------------+---------------------
1       | signup     | support   | 2026-01-05T09:00:00Z | 2026-03-02T11:05:00Z
2       | signup     | cancel    | 2026-01-20T08:00:00Z | 2026-01-22T17:45:00Z
3       | signup     | purchase  | 2026-02-01T10:00:00Z | 2026-04-18T19:30:00Z
4       | signup     | signup    | 2026-03-15T12:00:00Z | 2026-03-15T12:00:00Z
(4 rows)
```

Now `last_kind` is the real last event. The frame covers the whole partition
in both directions, so both functions see every row.

**Write the frame explicitly whenever you use `LAST_VALUE`.** There is no
situation in which the default is what you meant.

## The two-row-numbers alternative

Often clearer, and it returns whole rows rather than picked-out columns:

```sql
WITH numbered AS (
    SELECT user_id, kind, at, device,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at ASC,  id ASC)  AS rn_first,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at DESC, id DESC) AS rn_last
    FROM events
)
SELECT user_id,
       MAX(CASE WHEN rn_first = 1 THEN kind   END) AS first_kind,
       MAX(CASE WHEN rn_first = 1 THEN at     END) AS first_at,
       MAX(CASE WHEN rn_first = 1 THEN device END) AS first_device,
       MAX(CASE WHEN rn_last  = 1 THEN kind   END) AS last_kind,
       MAX(CASE WHEN rn_last  = 1 THEN at     END) AS last_at,
       MAX(CASE WHEN rn_last  = 1 THEN device END) AS last_device
FROM numbered
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | first_kind | first_at             | first_device | last_kind | last_at              | last_device
--------+------------+----------------------+--------------+-----------+----------------------+------------
1       | signup     | 2026-01-05T09:00:00Z | web          | support   | 2026-03-02T11:05:00Z | web
2       | signup     | 2026-01-20T08:00:00Z | android      | cancel    | 2026-01-22T17:45:00Z | web
3       | signup     | 2026-02-01T10:00:00Z | web          | purchase  | 2026-04-18T19:30:00Z | web
4       | signup     | 2026-03-15T12:00:00Z | web          | signup    | 2026-03-15T12:00:00Z | web
(4 rows)
```

Two rankings — one from each end — then a pivot to put both rows on one line.
Note the `ORDER BY at DESC, id DESC` for the reverse ranking: reversing the
tie-break too is what makes the last row the genuine last rather than an
arbitrary one among ties.

For user 4, who has exactly one event, `first` and `last` are the same row,
which is correct.

## The tie, handled and unhandled

```sql
SELECT user_id, kind, at,
       ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at)     AS without_tiebreak,
       ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at, id) AS with_tiebreak
FROM events
WHERE user_id = 3
ORDER BY at, id;
```

```output
user_id | kind     | at                   | without_tiebreak | with_tiebreak
--------+----------+----------------------+------------------+--------------
3       | signup   | 2026-02-01T10:00:00Z | 1                | 1
3       | purchase | 2026-02-01T10:00:00Z | 2                | 2
3       | purchase | 2026-04-18T19:30:00Z | 3                | 3
(3 rows)
```

Both columns agree here, and the first one is agreeing by accident. User 3's
`signup` and `purchase` share a timestamp, so with no tie-break the engine may
number them in either order — and "the user's first event" would alternate
between `signup` and `purchase` between runs, plans or engine versions.

**A tie-break is not optional in a query whose answer is one row per group.**
`id` is the natural choice: it is unique, so the order becomes total.

## Both ends beside every row

`FIRST_VALUE` earns its place when you want the ends as context on each row
rather than as a summary:

```sql
SELECT user_id, kind, at,
       FIRST_VALUE(at) OVER w AS journey_start,
       LAST_VALUE(at)  OVER w AS journey_end,
       ROUND(julianday(at) - julianday(FIRST_VALUE(at) OVER w), 1) AS days_since_start,
       ROUND(julianday(LAST_VALUE(at) OVER w) - julianday(at), 1)  AS days_until_end
FROM events
WINDOW w AS (
    PARTITION BY user_id ORDER BY at, id
    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
)
ORDER BY user_id, at, id;
```

```output
user_id | kind     | at                   | journey_start        | journey_end          | days_since_start | days_until_end
--------+----------+----------------------+----------------------+----------------------+------------------+---------------
1       | signup   | 2026-01-05T09:00:00Z | 2026-01-05T09:00:00Z | 2026-03-02T11:05:00Z | 0.0              | 56.1
1       | purchase | 2026-02-11T14:20:00Z | 2026-01-05T09:00:00Z | 2026-03-02T11:05:00Z | 37.2             | 18.9
1       | support  | 2026-03-02T11:05:00Z | 2026-01-05T09:00:00Z | 2026-03-02T11:05:00Z | 56.1             | 0.0
2       | signup   | 2026-01-20T08:00:00Z | 2026-01-20T08:00:00Z | 2026-01-22T17:45:00Z | 0.0              | 2.4
2       | cancel   | 2026-01-22T17:45:00Z | 2026-01-20T08:00:00Z | 2026-01-22T17:45:00Z | 2.4              | 0.0
3       | signup   | 2026-02-01T10:00:00Z | 2026-02-01T10:00:00Z | 2026-04-18T19:30:00Z | 0.0              | 76.4
3       | purchase | 2026-02-01T10:00:00Z | 2026-02-01T10:00:00Z | 2026-04-18T19:30:00Z | 0.0              | 76.4
3       | purchase | 2026-04-18T19:30:00Z | 2026-02-01T10:00:00Z | 2026-04-18T19:30:00Z | 76.4             | 0.0
4       | signup   | 2026-03-15T12:00:00Z | 2026-03-15T12:00:00Z | 2026-03-15T12:00:00Z | 0.0              | 0.0
(9 rows)
```

Every row keeps its own identity and gains the shape of the journey it belongs
to. A `GROUP BY` cannot produce this at all, and the two-row-numbers version
would need a join back — this is the case `FIRST_VALUE` exists for.

## Why it works

`MIN` and `MAX` reduce a group to one value, and a value carries nothing with
it. That is the whole reason this question is harder than it sounds: you want
the *row* at an extreme, and an aggregate only gives you the extreme itself.

Every solution is a way of getting back to the row. `FIRST_VALUE` does it by
reading a column from a designated position in the frame. `ROW_NUMBER` does
it by labelling the position so you can filter on it. The bare-column
extension does it by the engine quietly remembering which row produced the
`MIN` — which works, is not portable, and stops working the moment the
aggregate is not `MIN` or `MAX`.

The `LAST_VALUE` trap comes from the frame default, and it is worth
understanding rather than memorising. A window frame is defined relative to
the current row, and the default stops *at* the current row because that is
what makes running totals work. `FIRST_VALUE` is immune because its answer
lives at the start of the frame, which the default does include.
`LAST_VALUE`'s answer lives at the end, which the default excludes — so the
same default that makes `SUM` cumulative makes `LAST_VALUE` useless.

And the tie-break requirement follows from what "first" means. An order that
does not distinguish two rows cannot say which comes first, so the engine
picks one and is entitled to pick differently next time. Adding a unique
column makes the order total, and a total order has exactly one first element
— which is what a one-row-per-group answer requires to be reproducible.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LAST_VALUE` with the default frame | Returns the current row, so every row shows the first value | An explicit full frame |
| `MIN(at)` with a bare `kind` | Rejected by PostgreSQL, arbitrary on MySQL | Rank, or use a window |
| No tie-break in the window's `ORDER BY` | Unspecified when timestamps collide | Add `, id` |
| Forgetting to reverse the tie-break for the descending ranking | The "last" row becomes arbitrary among ties | Reverse it too |
| Two separate queries joined on `user_id` | Works, reads badly, scans twice | One pass with windows |
| `DISTINCT` to collapse window output without checking | Hides the `LAST_VALUE` bug rather than revealing it | Check the values first |

## Practice

<details><summary>For each user, report their first and last event, the span between them, and whether they ever purchased after signing up.</summary>

```sql
WITH numbered AS (
    SELECT user_id, kind, at, device,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at ASC,  id ASC)  AS rn_first,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at DESC, id DESC) AS rn_last,
           COUNT(*)     OVER (PARTITION BY user_id)                           AS total_events
    FROM events
),
ends AS (
    SELECT user_id, total_events,
           MAX(CASE WHEN rn_first = 1 THEN kind END) AS first_kind,
           MAX(CASE WHEN rn_first = 1 THEN at   END) AS first_at,
           MAX(CASE WHEN rn_last  = 1 THEN kind END) AS last_kind,
           MAX(CASE WHEN rn_last  = 1 THEN at   END) AS last_at
    FROM numbered
    GROUP BY user_id, total_events
)
SELECT e.user_id,
       e.total_events,
       e.first_kind, e.first_at,
       e.last_kind,  e.last_at,
       CAST(julianday(e.last_at) - julianday(e.first_at) AS INTEGER) AS span_days,
       CASE WHEN EXISTS (
           SELECT 1 FROM events AS p
           WHERE p.user_id = e.user_id
             AND p.kind = 'purchase'
             AND p.at > e.first_at
       ) THEN 'yes' ELSE 'no' END AS purchased_after_first
FROM ends AS e
ORDER BY e.user_id;
```

```output
user_id | total_events | first_kind | first_at             | last_kind | last_at              | span_days | purchased_after_first
--------+--------------+------------+----------------------+-----------+----------------------+-----------+----------------------
1       | 3            | signup     | 2026-01-05T09:00:00Z | support   | 2026-03-02T11:05:00Z | 56        | yes
2       | 2            | signup     | 2026-01-20T08:00:00Z | cancel    | 2026-01-22T17:45:00Z | 2         | no
3       | 3            | signup     | 2026-02-01T10:00:00Z | purchase  | 2026-04-18T19:30:00Z | 76        | yes
4       | 1            | signup     | 2026-03-15T12:00:00Z | signup    | 2026-03-15T12:00:00Z | 0         | no
(4 rows)
```

Four users, four journeys. Two results are worth reading closely.

**User 3** signed up and purchased at the same instant, and
`purchased_after_first` is `yes` — because the April purchase is strictly
after the first event, even though the February one is not. Had user 3 only
had the simultaneous purchase, the answer would be `no`, since `p.at > first_at`
is false for an identical timestamp. Whether that is right depends entirely on
what the question means by "after", and it is the kind of boundary a
specification should settle rather than a query.

**User 4** has one event, so `first` and `last` are the same row and
`span_days` is 0. That is correct and worth distinguishing from a user who
was active for less than a day — the `total_events` column is what tells them
apart, which is why it is there.

```text
rn_first / rn_last        both ends in one pass, with reversed tie-breaks
COUNT(*) OVER             the group size, kept alongside the ends
p.at > e.first_at         strictly after — a decision, not a default
```

</details>

:::keypoints
- `LAST_VALUE` needs `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.
- Without it the frame stops at the current row, which is the classic silent wrong answer.
- Always tie-break the window's `ORDER BY`, and reverse it for the descending pass.
- For one row per user, `ROW_NUMBER() = 1` in both directions is clearer.
- `MIN`/`MAX` with `GROUP BY` is right when you only need the timestamps.
:::
