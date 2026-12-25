---
title: The latest row per key
description: Reading current state out of an append-only event stream, why MAX on a timestamp does not give you the row, and what to do when two events share a second.
kind: lesson
track: sql
block: J · Interview queries
order: 78
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Number the rows per key with ROW_NUMBER() OVER (PARTITION BY key ORDER BY recorded_at DESC) and keep the first, or join the table to a subquery that selects MAX(recorded_at) per key. The window form is safer because it can force exactly one row per key when two events share a timestamp.
faq:
  - question: Why can I not just use MAX(recorded_at) with the other columns?
    answer: Because the other columns are not aggregated, so the database either rejects the query or returns a row that is not the one the maximum came from.
  - question: Why does the MAX join return two rows for one key?
    answer: Because two events share the maximum timestamp, so both match. The join has no way to break the tie; ROW_NUMBER with a unique tie-break does.
  - question: Is ROW_NUMBER or the MAX join faster?
    answer: The join can use an index to find each maximum and is often faster on a wide table. The window form reads every row once, which wins when most rows are current anyway.
  - question: What if a key has no current row at all?
    answer: Then it does not appear. If the key list must be complete, start from the key table and LEFT JOIN the latest row onto it.
---

**Difficulty: Medium** · Needs: `PARTITION BY`, or a join to an aggregate

The orders service never updates a row. Every status change appends an event,
and the current status of an order is whichever event came last.

## The problem

| Rule | Why it is there |
| --- | --- |
| One row per order | The screen shows a status, not a history |
| The latest event wins | The stream is append-only, so recency is the truth |
| Exactly one row, always | Two rows for one order breaks the join downstream |
| Return the whole event | The screen needs the status and who set it |

Rule 3 is the one the obvious query cannot promise. Two events can carry the
same timestamp, and in this data two of them do.

## The data

```sql setup
CREATE TABLE order_event (
    event_id    INTEGER PRIMARY KEY,
    order_id    INTEGER NOT NULL,
    status      TEXT    NOT NULL,
    set_by      TEXT    NOT NULL,
    recorded_at TEXT    NOT NULL
) STRICT;

INSERT INTO order_event (event_id, order_id, status, set_by, recorded_at) VALUES
    (1,  501, 'placed',    'checkout',  '2026-03-01T09:14:02Z'),
    (2,  501, 'paid',      'payments',  '2026-03-01T09:14:40Z'),
    (3,  501, 'shipped',   'warehouse', '2026-03-02T11:02:17Z'),
    (4,  502, 'placed',    'checkout',  '2026-03-01T10:31:55Z'),
    (5,  502, 'cancelled', 'customer',  '2026-03-01T10:48:09Z'),
    -- 503: two systems wrote in the same second
    (6,  503, 'placed',    'checkout',  '2026-03-03T08:00:00Z'),
    (7,  503, 'paid',      'payments',  '2026-03-03T08:20:31Z'),
    (8,  503, 'shipped',   'warehouse', '2026-03-04T16:45:00Z'),
    (9,  503, 'delivered', 'courier',   '2026-03-04T16:45:00Z'),
    -- 504: one event only
    (10, 504, 'placed',    'checkout',  '2026-03-05T07:22:13Z');
```

```sql
SELECT event_id, order_id, status, set_by, recorded_at
FROM order_event
ORDER BY order_id, recorded_at, event_id;
```

```output
event_id | order_id | status    | set_by    | recorded_at
---------+----------+-----------+-----------+---------------------
1        | 501      | placed    | checkout  | 2026-03-01T09:14:02Z
2        | 501      | paid      | payments  | 2026-03-01T09:14:40Z
3        | 501      | shipped   | warehouse | 2026-03-02T11:02:17Z
4        | 502      | placed    | checkout  | 2026-03-01T10:31:55Z
5        | 502      | cancelled | customer  | 2026-03-01T10:48:09Z
6        | 503      | placed    | checkout  | 2026-03-03T08:00:00Z
7        | 503      | paid      | payments  | 2026-03-03T08:20:31Z
8        | 503      | shipped   | warehouse | 2026-03-04T16:45:00Z
9        | 503      | delivered | courier   | 2026-03-04T16:45:00Z
10       | 504      | placed    | checkout  | 2026-03-05T07:22:13Z
(10 rows)
```

Ten events, four orders. Order 503 has two events at the same instant: the
warehouse marked it shipped and the courier marked it delivered, both at
16:45:00.

:::syntax
```sql
SELECT order_id, status, set_by, recorded_at FROM (
    SELECT *, ROW_NUMBER() OVER (
        PARTITION BY order_id ORDER BY recorded_at DESC, event_id DESC
    ) AS recency
    FROM order_event
) WHERE recency = 1;
```

"Number each order's events newest first, then keep number one."
:::

| Approach | One row per key | Needs a tie-break | Jump to |
| --- | --- | --- | --- |
| `GROUP BY` with `MAX` | Yes, and the wrong row | — | [below](#the-answer-that-looks-right) |
| Join to `MAX(recorded_at)` | No, not on a tie | Unavoidable | [Solution 1](#solution-1-join-to-the-maximum) |
| `ROW_NUMBER() = 1` | Yes | Yes, and it is written down | [Solution 2](#solution-2-row-number) |

## The answer that looks right

```sql
SELECT order_id, status, set_by, MAX(recorded_at) AS latest
FROM order_event
GROUP BY order_id
ORDER BY order_id;
```

```output
order_id | status    | set_by    | latest
---------+-----------+-----------+---------------------
501      | shipped   | warehouse | 2026-03-02T11:02:17Z
502      | cancelled | customer  | 2026-03-01T10:48:09Z
503      | shipped   | warehouse | 2026-03-04T16:45:00Z
504      | placed    | checkout  | 2026-03-05T07:22:13Z
(4 rows)
```

Four rows, one per order, and the statuses look right. Order 503 is already
arguable — `shipped` and `delivered` share its latest timestamp, so the engine
returned one of the two. The rest are right by accident. SQLite has a narrow rule: with **exactly one** `MIN` or `MAX` in the
select list, bare columns are read from that extreme row. The rule is
documented SQLite behaviour rather than standard SQL, and the word "one" is
load-bearing.

Support asks for one more column — a link to the start of each history, which
is the first event id:

```sql
SELECT order_id, status,
       MAX(recorded_at) AS latest,
       MIN(event_id)    AS first_event
FROM order_event
GROUP BY order_id
ORDER BY order_id;
```

```output
order_id | status | latest               | first_event
---------+--------+----------------------+------------
501      | placed | 2026-03-02T11:02:17Z | 1
502      | placed | 2026-03-01T10:48:09Z | 4
503      | placed | 2026-03-04T16:45:00Z | 6
504      | placed | 2026-03-05T07:22:13Z | 10
(4 rows)
```

Every order now reports `placed`. Order 501 shipped two days earlier and the
screen says it is waiting to be paid for, next to a timestamp taken from the
`shipped` event it is not showing.

Two extremes, and the bare column followed the wrong one. There is no error,
no null, no duplicate row — just a status that belongs to a different event.

PostgreSQL rejects both of these queries. MySQL under `ONLY_FULL_GROUP_BY`
rejects them too. SQLite answers them, which is how this reaches production.

:::warning
`MAX(recorded_at)` gives you the **timestamp** of the latest row, never the
row. Any other column beside it is a different row's value unless something
guarantees otherwise.
:::

## Solution 1: join to the maximum

Compute the maximum per key, then go back for the matching rows:

```sql
SELECT e.order_id, e.status, e.set_by, e.recorded_at
FROM order_event AS e
JOIN (
    SELECT order_id, MAX(recorded_at) AS latest
    FROM order_event
    GROUP BY order_id
) AS newest
  ON newest.order_id = e.order_id
 AND newest.latest   = e.recorded_at
ORDER BY e.order_id, e.event_id;
```

```output
order_id | status    | set_by    | recorded_at
---------+-----------+-----------+---------------------
501      | shipped   | warehouse | 2026-03-02T11:02:17Z
502      | cancelled | customer  | 2026-03-01T10:48:09Z
503      | shipped   | warehouse | 2026-03-04T16:45:00Z
503      | delivered | courier   | 2026-03-04T16:45:00Z
504      | placed    | checkout  | 2026-03-05T07:22:13Z
(5 rows)
```

**Five rows for four orders.** Order 503 matched twice, because both of its
16:45:00 events equal the maximum. The join cannot choose between them, and
rule 3 is broken.

That is not a flaw in the method. It is the method telling the truth: two rows
really do hold the latest timestamp. Anything returning one of them has
applied a rule, and the join was never given one.

```sql
SELECT order_id, COUNT(*) AS rows_returned
FROM (
    SELECT e.order_id
    FROM order_event AS e
    JOIN (
        SELECT order_id, MAX(recorded_at) AS latest
        FROM order_event GROUP BY order_id
    ) AS newest
      ON newest.order_id = e.order_id AND newest.latest = e.recorded_at
)
GROUP BY order_id
ORDER BY order_id;
```

```output
order_id | rows_returned
---------+--------------
501      | 1
502      | 1
503      | 2
504      | 1
(4 rows)
```

One order out of four returns two rows. On a table of millions, that is a
duplicate the downstream join silently doubles.

## Solution 2: ROW_NUMBER

```sql
SELECT order_id, status, set_by, recorded_at
FROM (
    SELECT order_id, status, set_by, recorded_at,
           ROW_NUMBER() OVER (
               PARTITION BY order_id ORDER BY recorded_at DESC, event_id DESC
           ) AS recency
    FROM order_event
)
WHERE recency = 1
ORDER BY order_id;
```

```output
order_id | status    | set_by    | recorded_at
---------+-----------+-----------+---------------------
501      | shipped   | warehouse | 2026-03-02T11:02:17Z
502      | cancelled | customer  | 2026-03-01T10:48:09Z
503      | delivered | courier   | 2026-03-04T16:45:00Z
504      | placed    | checkout  | 2026-03-05T07:22:13Z
(4 rows)
```

Four rows for four orders. Order 503 resolves to `delivered`, because
`event_id DESC` breaks the timestamp tie in favour of the later-written event.

That tie-break is the whole point. It encodes a rule — "when two events share
a second, the one written later wins" — which is defensible for an
append-only log where the id is assigned in write order.

Without it:

```sql
SELECT order_id, status, recorded_at,
       ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY recorded_at DESC) AS recency
FROM order_event
WHERE order_id = 503
ORDER BY recency;
```

```output
order_id | status    | recorded_at          | recency
---------+-----------+----------------------+--------
503      | shipped   | 2026-03-04T16:45:00Z | 1
503      | delivered | 2026-03-04T16:45:00Z | 2
503      | paid      | 2026-03-03T08:20:31Z | 3
503      | placed    | 2026-03-03T08:00:00Z | 4
(4 rows)
```

One of `shipped` and `delivered` is numbered 1 and the other 2, and nothing in
the query says which. A different plan can swap them, and the order's status
flips between runs.

:::tip
On an append-only table the primary key is usually a perfect tie-break: it is
unique and assigned in insertion order. `ORDER BY recorded_at DESC, event_id
DESC` is both correct and meaningful.
:::

## Keeping keys with no events

Both solutions start from the event table, so an order with no events cannot
appear:

```sql setup
CREATE TABLE tracked_order (
    order_id INTEGER PRIMARY KEY,
    channel  TEXT NOT NULL
) STRICT;

INSERT INTO tracked_order (order_id, channel) VALUES
    (501, 'web'), (502, 'web'), (503, 'app'), (504, 'web'), (505, 'app');
```

Order 505 exists and has never emitted an event — created a moment ago, or
created by a service whose writes failed.

```sql
SELECT o.order_id, o.channel,
       COALESCE(latest.status, 'no events') AS status,
       latest.recorded_at
FROM tracked_order AS o
LEFT JOIN (
    SELECT order_id, status, recorded_at,
           ROW_NUMBER() OVER (
               PARTITION BY order_id ORDER BY recorded_at DESC, event_id DESC
           ) AS recency
    FROM order_event
) AS latest
  ON latest.order_id = o.order_id AND latest.recency = 1
ORDER BY o.order_id;
```

```output
order_id | channel | status    | recorded_at
---------+---------+-----------+---------------------
501      | web     | shipped   | 2026-03-02T11:02:17Z
502      | web     | cancelled | 2026-03-01T10:48:09Z
503      | app     | delivered | 2026-03-04T16:45:00Z
504      | web     | placed    | 2026-03-05T07:22:13Z
505      | app     | no events | NULL
(5 rows)
```

Five rows for five orders. `latest.recency = 1` is in the `ON` clause, not in
`WHERE` — moved to `WHERE` it would test order 505's `NULL` recency against 1,
that test would be unknown, and the outer join would collapse into an inner
one.

## Why it works

An append-only table stores history, and "current state" is a projection of
it: one row per key, chosen by recency. The problem is that SQL has two
different tools for "per key", and only one of them keeps the row.

| | Keeps the row | Gives one row per key |
| --- | --- | --- |
| `GROUP BY` + `MAX` | No — collapses to aggregates | Yes |
| Join to `MAX` | Yes | Only if the maximum is unique |
| `ROW_NUMBER() = 1` | Yes | Yes |

`GROUP BY` answers "what is the largest timestamp". It cannot answer "which
row has it", because aggregating already destroyed the rows. The join gets
them back by asking the table again, and inherits the uniqueness of whatever
it matched on.

`ROW_NUMBER` is the only one of the three that collapses nothing. It labels
each row with its position inside its key, so the rows are still there to
select from. Its `ORDER BY` is where the tie rule lives.

```text
order_event                        recency (recorded_at DESC, event_id DESC)
  503  placed     08:00:00   →  4
  503  paid       08:20:31   →  3
  503  shipped    16:45:00   →  2     ← tie on timestamp,
  503  delivered  16:45:00   →  1     ← broken by event_id
```

The deeper point is that **a tie is not a bug in the query**. Two events
genuinely share an instant, so "the latest row" has no answer until somebody
supplies one. The window's `ORDER BY` is where that answer gets written down.
An engine picking one quietly is the alternative.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `MAX(recorded_at)` beside unaggregated columns | A different row's status next to the latest timestamp | Join back, or `ROW_NUMBER` |
| Joining on the maximum with no tie-break | Two rows for a key whose latest timestamp is shared | `ROW_NUMBER` with a unique tie-break |
| `ORDER BY recorded_at DESC` alone | A key with tied events flips between runs | Append the primary key |
| `ORDER BY recorded_at` without `DESC` | Returns the *first* event, not the latest | `DESC` |
| `WHERE recency = 1` on the outer side of a `LEFT JOIN` | Keys with no events disappear | Put it in the `ON` clause |
| Storing timestamps in a format that does not sort | Lexical and chronological order disagree | ISO 8601, zero-padded |

## Practice

<details><summary><strong>Medium.</strong> The screen also wants history: current status, how many events the order has had, and how long it has been in its current state.</summary>

Three facts at three different scopes. All of them are windows over the same
partition, so one pass computes them all.

```sql
SELECT order_id, status, set_by, recorded_at,
       events_total,
       ROUND(
           (julianday('2026-03-06T00:00:00Z') - julianday(recorded_at)) * 24, 1
       ) AS hours_in_status,
       previous_status
FROM (
    SELECT order_id, status, set_by, recorded_at,
           COUNT(*) OVER (PARTITION BY order_id) AS events_total,
           LAG(status) OVER (
               PARTITION BY order_id ORDER BY recorded_at, event_id
           ) AS previous_status,
           ROW_NUMBER() OVER (
               PARTITION BY order_id ORDER BY recorded_at DESC, event_id DESC
           ) AS recency
    FROM order_event
)
WHERE recency = 1
ORDER BY order_id;
```

```output
order_id | status    | set_by    | recorded_at          | events_total | hours_in_status | previous_status
---------+-----------+-----------+----------------------+--------------+-----------------+----------------
501      | shipped   | warehouse | 2026-03-02T11:02:17Z | 3            | 85.0            | paid
502      | cancelled | customer  | 2026-03-01T10:48:09Z | 2            | 109.2           | placed
503      | delivered | courier   | 2026-03-04T16:45:00Z | 4            | 31.3            | shipped
504      | placed    | checkout  | 2026-03-05T07:22:13Z | 1            | 16.6            | NULL
(4 rows)
```

Note that `LAG` is ordered **ascending** while `ROW_NUMBER` is ordered
descending. `LAG` asks "what came before this row", which means stepping backwards along
time's own direction. Reverse it and `LAG` returns the *next* status instead.
Two windows on one row can disagree about direction and both be right.

`COUNT(*) OVER (PARTITION BY order_id)` has no `ORDER BY`, so its frame is the
whole partition. It counts every event, not just those up to this row. Add an
`ORDER BY` and it becomes a running count, and order 503 reports 1 instead
of 4.

The reference timestamp is a literal rather than `datetime('now')`. A report
whose numbers move every time it runs cannot be checked against the last one.

</details>

<details><summary><strong>Hard.</strong> Audit the stream instead. Find orders whose events arrived out of order, where a later timestamp carries an earlier stage of the lifecycle.</summary>

Nothing in the four orders above is out of order, so the audit would have
nothing to report. A fifth order gives it something real: order 505's payment
webhook timed out and was retried, and the retry carried the retry's own
timestamp, so `paid` landed after `shipped`.

```sql setup
CREATE TABLE audit_stream AS SELECT * FROM order_event;

INSERT INTO audit_stream (event_id, order_id, status, set_by, recorded_at) VALUES
    (11, 505, 'placed',  'checkout',  '2026-03-05T12:00:00Z'),
    (12, 505, 'shipped', 'warehouse', '2026-03-06T09:00:00Z'),
    (13, 505, 'paid',    'payments',  '2026-03-06T10:30:00Z');
```

The lifecycle has to be expressed as data. A `CASE` turns each status into a
stage number, and a backwards step in stage against a forwards step in time is
the finding.

```sql
WITH staged AS (
    SELECT order_id, event_id, status, recorded_at,
           CASE status
               WHEN 'placed'    THEN 1
               WHEN 'paid'      THEN 2
               WHEN 'shipped'   THEN 3
               WHEN 'delivered' THEN 4
               WHEN 'cancelled' THEN 9
           END AS stage
    FROM audit_stream
),
stepped AS (
    SELECT order_id, event_id, status, recorded_at, stage,
           LAG(stage)  OVER (PARTITION BY order_id ORDER BY recorded_at, event_id) AS prev_stage,
           LAG(status) OVER (PARTITION BY order_id ORDER BY recorded_at, event_id) AS prev_status
    FROM staged
)
SELECT order_id, prev_status, status, recorded_at,
       prev_stage, stage,
       CASE
           WHEN stage = 9 THEN 'cancellation, not a regression'
           ELSE 'out of order'
       END AS verdict
FROM stepped
WHERE prev_stage IS NOT NULL
  AND stage < prev_stage
ORDER BY order_id, event_id;
```

```output
order_id | prev_status | status | recorded_at          | prev_stage | stage | verdict
---------+-------------+--------+----------------------+------------+-------+-------------
505      | shipped     | paid   | 2026-03-06T10:30:00Z | 3          | 2     | out of order
(1 row)
```

One finding: order 505 stepped from `shipped` back to `paid`. The retried
webhook is now its newest event, so the `ROW_NUMBER` query above would report
the order as awaiting shipment after it had already gone out.

Order 502's cancellation does **not** appear, which is the stage encoding
doing its job. `placed` to `cancelled` is stage 1 to stage 9 — forwards, not
backwards — so it is not a regression.

The tie in order 503 does **not** show up here, and that is worth sitting
with. Its two events share a timestamp, so `ORDER BY recorded_at, event_id`
puts `shipped` before `delivered` and the stages step forwards. Order the tie
the other way and the same stream reports a regression. An audit over tied
timestamps reports on the tie-break as much as on the data.

Encoding `cancelled` as 9 rather than 5 is deliberate. It is not a later stage
of the same path. It is a terminal state reachable from any of them, and a
number far above the others keeps "the stage went backwards" meaning what it
says.

</details>

:::keypoints
- `MAX(timestamp)` gives the timestamp, never the row it came from.
- A bare column beside an aggregate is an arbitrary row, and SQLite will not warn you.
- Joining back to the maximum returns two rows whenever the maximum is shared.
- `ROW_NUMBER() = 1` keeps the whole row and forces exactly one, if the `ORDER BY` is total.
- On an append-only table the primary key is the natural tie-break.
- A tie is a real fact about the data; the window's `ORDER BY` is where you answer it.
:::
