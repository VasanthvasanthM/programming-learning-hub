---
title: First and last event per group
description: Attributing a sale to the channel that opened and closed it, why MIN and MAX give you timestamps rather than rows, and three ways to get both on one row.
kind: lesson
track: sql
block: J · Interview queries
order: 70
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Use FIRST_VALUE and LAST_VALUE over the group, remembering that LAST_VALUE needs an explicit frame, or aggregate with MIN and MAX over a CASE that picks the first and last rows. MIN and MAX alone give the extreme timestamps, not the rows holding them.
faq:
  - question: Why does LAST_VALUE return the current row instead of the last one?
    answer: Because a window with an ORDER BY defaults to a frame ending at the current row. Add ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING to make it see the whole group.
  - question: Why not just use MIN and MAX?
    answer: They give you the first and last timestamps, which is often not what was asked. Attribution needs the channel on those rows, and an aggregate cannot carry an unaggregated column.
  - question: Can I get both ends in a single pass?
    answer: Yes. Two window functions over the same partition are computed together, so FIRST_VALUE and LAST_VALUE cost one scan rather than two.
  - question: What if a group has only one event?
    answer: First and last are the same row, which is correct. Attribution models usually need to know that, so return the event count alongside.
---

**Difficulty: Medium** · Needs: `FIRST_VALUE`, `LAST_VALUE`, a frame clause

Marketing splits credit for a sale between the channel that brought the
customer in and the channel that closed them. Both come out of the same
touch table.

## The problem

| Rule | Why it is there |
| --- | --- |
| First and last touch per customer | The two ends are what the attribution model pays on |
| Return the channel, not the time | A date cannot be credited with a sale |
| Both ends on one row | The report is one line per customer |
| Say when the two ends are the same touch | A single-touch journey is credited once, not twice |

## The data

```sql setup
CREATE TABLE touch (
    touch_id    INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    channel     TEXT    NOT NULL,
    happened_at TEXT    NOT NULL
) STRICT;

INSERT INTO touch (touch_id, customer_id, channel, happened_at) VALUES
    (1,  1, 'search',   '2026-02-02T09:00:00Z'),
    (2,  1, 'email',    '2026-02-09T18:30:00Z'),
    (3,  1, 'direct',   '2026-02-14T12:05:00Z'),
    (4,  2, 'social',   '2026-02-03T20:15:00Z'),
    (5,  2, 'search',   '2026-02-05T08:40:00Z'),
    (6,  2, 'affiliate','2026-02-11T16:20:00Z'),
    (7,  2, 'email',    '2026-02-19T07:55:00Z'),
    -- one touch only
    (8,  3, 'search',   '2026-02-07T13:10:00Z'),
    -- two touches in the same minute, from two trackers
    (9,  4, 'social',   '2026-02-10T11:00:00Z'),
    (10, 4, 'paid',     '2026-02-10T11:00:00Z'),
    (11, 4, 'direct',   '2026-02-17T09:45:00Z');
```

```sql
SELECT touch_id, customer_id, channel, happened_at
FROM touch ORDER BY customer_id, happened_at, touch_id;
```

```output
touch_id | customer_id | channel   | happened_at
---------+-------------+-----------+---------------------
1        | 1           | search    | 2026-02-02T09:00:00Z
2        | 1           | email     | 2026-02-09T18:30:00Z
3        | 1           | direct    | 2026-02-14T12:05:00Z
4        | 2           | social    | 2026-02-03T20:15:00Z
5        | 2           | search    | 2026-02-05T08:40:00Z
6        | 2           | affiliate | 2026-02-11T16:20:00Z
7        | 2           | email     | 2026-02-19T07:55:00Z
8        | 3           | search    | 2026-02-07T13:10:00Z
9        | 4           | social    | 2026-02-10T11:00:00Z
10       | 4           | paid      | 2026-02-10T11:00:00Z
11       | 4           | direct    | 2026-02-17T09:45:00Z
(11 rows)
```

Customer 3 has one touch. Customer 4 opened with two touches recorded in the
same minute, so its first touch depends on a tie-break.

:::syntax
```sql
SELECT DISTINCT customer_id,
       FIRST_VALUE(channel) OVER w AS first_touch,
       LAST_VALUE(channel)  OVER w AS last_touch
FROM touch
WINDOW w AS (
    PARTITION BY customer_id ORDER BY happened_at, touch_id
    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
);
```

"Look at the whole group from every row, and read off both ends."
:::

## MIN and MAX give the wrong thing

```sql
SELECT customer_id,
       MIN(happened_at) AS first_seen,
       MAX(happened_at) AS last_seen,
       COUNT(*)         AS touches
FROM touch
GROUP BY customer_id
ORDER BY customer_id;
```

```output
customer_id | first_seen           | last_seen            | touches
------------+----------------------+----------------------+--------
1           | 2026-02-02T09:00:00Z | 2026-02-14T12:05:00Z | 3
2           | 2026-02-03T20:15:00Z | 2026-02-19T07:55:00Z | 4
3           | 2026-02-07T13:10:00Z | 2026-02-07T13:10:00Z | 1
4           | 2026-02-10T11:00:00Z | 2026-02-17T09:45:00Z | 3
(4 rows)
```

Correct, and not the question. Attribution pays channels, and there is no
channel in that result. Adding one does not help:

```sql
SELECT customer_id, channel,
       MIN(happened_at) AS first_seen,
       MAX(happened_at) AS last_seen
FROM touch
GROUP BY customer_id
ORDER BY customer_id;
```

```output
customer_id | channel | first_seen           | last_seen
------------+---------+----------------------+---------------------
1           | direct  | 2026-02-02T09:00:00Z | 2026-02-14T12:05:00Z
2           | email   | 2026-02-03T20:15:00Z | 2026-02-19T07:55:00Z
3           | search  | 2026-02-07T13:10:00Z | 2026-02-07T13:10:00Z
4           | direct  | 2026-02-10T11:00:00Z | 2026-02-17T09:45:00Z
(4 rows)
```

One channel column for two ends. Whatever it holds, it cannot answer both
halves of the question, and here it holds the last touch every time — the
first-touch half of the model has nothing to read.

With two extremes in the select list, SQLite's single-`MIN`-or-`MAX` rule no
longer applies, so which row the bare `channel` comes from is not promised at
all. PostgreSQL rejects this query outright.

:::warning
An aggregate reduces a group to a value. It cannot also hand back a column
from the row that value came from — not reliably, and not at all in standard
SQL.
:::

## The frame trap

```sql
SELECT customer_id, channel, happened_at,
       FIRST_VALUE(channel) OVER (
           PARTITION BY customer_id ORDER BY happened_at, touch_id
       ) AS first_touch,
       LAST_VALUE(channel) OVER (
           PARTITION BY customer_id ORDER BY happened_at, touch_id
       ) AS last_touch
FROM touch
ORDER BY customer_id, happened_at, touch_id;
```

```output
customer_id | channel   | happened_at          | first_touch | last_touch
------------+-----------+----------------------+-------------+-----------
1           | search    | 2026-02-02T09:00:00Z | search      | search
1           | email     | 2026-02-09T18:30:00Z | search      | email
1           | direct    | 2026-02-14T12:05:00Z | search      | direct
2           | social    | 2026-02-03T20:15:00Z | social      | social
2           | search    | 2026-02-05T08:40:00Z | social      | search
2           | affiliate | 2026-02-11T16:20:00Z | social      | affiliate
2           | email     | 2026-02-19T07:55:00Z | social      | email
3           | search    | 2026-02-07T13:10:00Z | search      | search
4           | social    | 2026-02-10T11:00:00Z | social      | social
4           | paid      | 2026-02-10T11:00:00Z | social      | paid
4           | direct    | 2026-02-17T09:45:00Z | social      | direct
(11 rows)
```

`first_touch` is right on every row. `last_touch` is wrong on every row but
the last of each group: it keeps returning the row it is sitting on.

This is the most common window-function mistake, and it is not a bug. A
window with an `ORDER BY` and no frame clause defaults to:

```text
RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
```

So the window a row sees runs from the start of the partition up to itself.
`FIRST_VALUE` is unaffected: the first row is inside that range. `LAST_VALUE`
reads the far end of the range, which is the current row.

| Row of customer 2 | Frame covers | `LAST_VALUE` |
| --- | --- | --- |
| social | social | social |
| search | social, search | search |
| affiliate | social, search, affiliate | affiliate |
| email | all four | email |

Widening the frame fixes it:

```sql
SELECT customer_id, channel, happened_at,
       FIRST_VALUE(channel) OVER w AS first_touch,
       LAST_VALUE(channel)  OVER w AS last_touch
FROM touch
WINDOW w AS (
    PARTITION BY customer_id ORDER BY happened_at, touch_id
    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
)
ORDER BY customer_id, happened_at, touch_id;
```

```output
customer_id | channel   | happened_at          | first_touch | last_touch
------------+-----------+----------------------+-------------+-----------
1           | search    | 2026-02-02T09:00:00Z | search      | direct
1           | email     | 2026-02-09T18:30:00Z | search      | direct
1           | direct    | 2026-02-14T12:05:00Z | search      | direct
2           | social    | 2026-02-03T20:15:00Z | social      | email
2           | search    | 2026-02-05T08:40:00Z | social      | email
2           | affiliate | 2026-02-11T16:20:00Z | social      | email
2           | email     | 2026-02-19T07:55:00Z | social      | email
3           | search    | 2026-02-07T13:10:00Z | search      | search
4           | social    | 2026-02-10T11:00:00Z | social      | direct
4           | paid      | 2026-02-10T11:00:00Z | social      | direct
4           | direct    | 2026-02-17T09:45:00Z | social      | direct
(11 rows)
```

Both ends correct on every row. The `WINDOW` clause names the window once, so
the two functions cannot drift apart. That is a real hazard when the frame is
spelled out twice.

## The answer

```sql
SELECT DISTINCT customer_id,
       FIRST_VALUE(channel)     OVER w AS first_touch,
       LAST_VALUE(channel)      OVER w AS last_touch,
       FIRST_VALUE(happened_at) OVER w AS first_at,
       LAST_VALUE(happened_at)  OVER w AS last_at,
       COUNT(*)                 OVER (PARTITION BY customer_id) AS touches
FROM touch
WINDOW w AS (
    PARTITION BY customer_id ORDER BY happened_at, touch_id
    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
)
ORDER BY customer_id;
```

```output
customer_id | first_touch | last_touch | first_at             | last_at              | touches
------------+-------------+------------+----------------------+----------------------+--------
1           | search      | direct     | 2026-02-02T09:00:00Z | 2026-02-14T12:05:00Z | 3
2           | social      | email      | 2026-02-03T20:15:00Z | 2026-02-19T07:55:00Z | 4
3           | search      | search     | 2026-02-07T13:10:00Z | 2026-02-07T13:10:00Z | 1
4           | social      | direct     | 2026-02-10T11:00:00Z | 2026-02-17T09:45:00Z | 3
(4 rows)
```

Four rows for four customers. Customer 3's two ends are the same touch,
which the `touches` column makes visible — one line of the report that must
not be credited twice.

Customer 4's first touch is `social`, decided by `touch_id` rather than by
time. Both trackers fired in the same minute, so the data cannot say which
came first. The query says which it chose.

`DISTINCT` collapses the per-row window output to one row per group. It works
because every row of a group now carries identical values, which is what the
full frame guarantees.

## Without window functions

Where windows are unavailable, the same answer comes from `MIN`/`MAX` over a
`CASE` that selects the end rows:

```sql
WITH numbered AS (
    SELECT customer_id, channel, happened_at,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY happened_at, touch_id) AS from_start,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY happened_at DESC, touch_id DESC) AS from_end
    FROM touch
)
SELECT customer_id,
       MAX(CASE WHEN from_start = 1 THEN channel END) AS first_touch,
       MAX(CASE WHEN from_end   = 1 THEN channel END) AS last_touch,
       COUNT(*) AS touches
FROM numbered
GROUP BY customer_id
ORDER BY customer_id;
```

```output
customer_id | first_touch | last_touch | touches
------------+-------------+------------+--------
1           | search      | direct     | 3
2           | social      | email      | 4
3           | search      | search     | 1
4           | social      | direct     | 3
(4 rows)
```

Same four rows. `MAX(CASE …)` is not computing a maximum — exactly one row
per group matches each condition, so `MAX` collapses the group down to that
row's value.

Note that the two `ROW_NUMBER` orderings are exact reverses, `touch_id DESC`
included. Reverse only the timestamp, and customer 4's tied pair can be
numbered 1 from both ends on one row.

A pure self-join version exists too, and it is the one to avoid. It needs two
correlated subqueries per customer, each re-scanning the touches, where the
window version reads the table once.

## Why it works

Three different tools, three different relationships to the row.

| | Keeps the row | Sees the whole group |
| --- | --- | --- |
| `MIN` / `MAX` | No | Yes |
| `FIRST_VALUE` / `LAST_VALUE` | Yes | Only with a full frame |
| `ROW_NUMBER` + `MAX(CASE …)` | Yes, then collapses | Yes |

An aggregate answers a question about the group and throws the rows away. A
window function answers it **on** each row, which is why it can hand back a
neighbouring row's column.

The frame is the part worth internalising, because it is invisible until it
bites:

```text
PARTITION BY customer_id ORDER BY happened_at
   └── implies RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW

PARTITION BY customer_id ORDER BY happened_at
ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
   └── the whole partition
```

A window without `ORDER BY` already covers the whole partition. That is why
`COUNT(*) OVER (PARTITION BY customer_id)` needs no frame clause. Adding an
`ORDER BY` introduces the running frame, and `LAST_VALUE` is the function that
notices.

`FIRST_VALUE` works by accident of that default. Relying on the accident is
how a query breaks when somebody later adds a frame clause for another reason.
Spell the frame out when you mean the whole group.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LAST_VALUE` with no frame clause | Returns the current row, correct only on the last row of each group | `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` |
| `MIN`/`MAX` for a first/last *row* | You get the timestamps, not the channels | Window functions, or `MAX(CASE …)` |
| A bare column beside two extremes | An arbitrary row's value; rejected outright by PostgreSQL | Same |
| Two frame clauses written out separately | They drift apart in later edits | Name one with `WINDOW` |
| `ORDER BY` with no unique tie-break | Tied first touches resolve differently between runs | End with the key |
| Reversing only the timestamp for the from-end numbering | A tied row can be first from both ends | Reverse every term |
| Forgetting single-touch groups | The same channel credited at both ends | Return the count too |

## Practice

<details><summary><strong>Medium.</strong> Apply the model: 40% of the credit to the first touch, 40% to the last, 20% shared across the middle. Report credit per channel.</summary>

The weight depends on a row's position *and* on how many positions there are,
so both have to be on the row before the `CASE` can read them.

```sql
WITH seq AS (
    SELECT customer_id, channel,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY happened_at, touch_id) AS pos,
           COUNT(*)     OVER (PARTITION BY customer_id) AS touches
    FROM touch
),
weighted AS (
    SELECT channel,
           CASE
               WHEN touches = 1      THEN 1.0
               WHEN touches = 2      THEN 0.5
               WHEN pos = 1          THEN 0.4
               WHEN pos = touches    THEN 0.4
               ELSE 0.2 / (touches - 2)
           END AS credit
    FROM seq
)
SELECT channel, ROUND(SUM(credit), 3) AS credit
FROM weighted
GROUP BY channel
ORDER BY credit DESC, channel;
```

```output
channel   | credit
----------+-------
search    | 1.5
direct    | 0.8
social    | 0.8
email     | 0.6
paid      | 0.2
affiliate | 0.1
(6 rows)
```

The credit column sums to 4.0 for four customers. That is the check that
matters — an attribution model which does not conserve credit reports more
sales than happened.

```sql
WITH seq AS (
    SELECT customer_id,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY happened_at, touch_id) AS pos,
           COUNT(*)     OVER (PARTITION BY customer_id) AS touches
    FROM touch
)
SELECT ROUND(SUM(
           CASE
               WHEN touches = 1   THEN 1.0
               WHEN touches = 2   THEN 0.5
               WHEN pos = 1       THEN 0.4
               WHEN pos = touches THEN 0.4
               ELSE 0.2 / (touches - 2)
           END), 6) AS total_credit,
       COUNT(DISTINCT customer_id) AS customers
FROM seq;
```

```output
total_credit | customers
-------------+----------
4.0          | 4
(1 row)
```

The `touches = 2` branch covers a case this data does not contain. With two
touches, `pos = 1` and `pos = touches` both fire at 0.4 and the middle branch
never runs. The customer would contribute 0.8 instead of 1.0, and nothing here
would have caught it. The branch exists because the arithmetic was checked,
not because a test failed.

`0.2 / (touches - 2)` divides the middle share across however many middle
touches there are. Customer 2 has two of them, so each gets 0.1.

</details>

<details><summary><strong>Hard.</strong> Profile the channels: how often each one opens a journey, how often it closes one, and how often it only ever appears in the middle.</summary>

A channel can be an opener, a closer, both, or neither, so the question is
about each touch's role rather than about the customer. The roles come from
the full-frame window; the counting is ordinary aggregation over them.

```sql
WITH roled AS (
    SELECT channel,
           CASE WHEN happened_at = FIRST_VALUE(happened_at) OVER w
                 AND touch_id    = FIRST_VALUE(touch_id)    OVER w
                THEN 1 ELSE 0 END AS is_first,
           CASE WHEN happened_at = LAST_VALUE(happened_at) OVER w
                 AND touch_id    = LAST_VALUE(touch_id)    OVER w
                THEN 1 ELSE 0 END AS is_last
    FROM touch
    WINDOW w AS (
        PARTITION BY customer_id ORDER BY happened_at, touch_id
        ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
    )
)
SELECT channel,
       COUNT(*)      AS touches,
       SUM(is_first) AS opened,
       SUM(is_last)  AS closed,
       SUM(CASE WHEN is_first = 0 AND is_last = 0 THEN 1 ELSE 0 END) AS middle_only
FROM roled
GROUP BY channel
ORDER BY opened DESC, closed DESC, channel;
```

```output
channel   | touches | opened | closed | middle_only
----------+---------+--------+--------+------------
search    | 3       | 2      | 1      | 1
social    | 2       | 2      | 0      | 0
direct    | 2       | 0      | 2      | 0
email     | 2       | 0      | 1      | 1
affiliate | 1       | 0      | 0      | 1
paid      | 1       | 0      | 0      | 1
(6 rows)
```

Read the rows against each other. `search` and `social` are the openers:
between them they start all four journeys. `direct` closes two and opens
nothing.

`paid` and `affiliate` never touch either end. That is the finding an
attribution team acts on — under a 40-40-20 model those channels earn only
their share of the middle 20%, however much traffic they carry.

`search` also shows one close, and it is worth knowing where from: customer
3's single touch is both ends of their journey, so it counts as an open and a
close. One-touch journeys flatter whichever channel happens to catch them, and
a real report should label them rather than fold them in.

`email` is the mixed case — one close for customer 2 and one middle touch for
customer 1. A channel is not inherently an opener or a closer; the role
belongs to the touch, which is why the `CASE` expressions are per row and the
sums are per channel.

Comparing against the position is simpler than comparing against the value:

```sql
SELECT channel,
       SUM(CASE WHEN pos = 1       THEN 1 ELSE 0 END) AS opened,
       SUM(CASE WHEN pos = touches THEN 1 ELSE 0 END) AS closed
FROM (
    SELECT channel,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY happened_at, touch_id) AS pos,
           COUNT(*)     OVER (PARTITION BY customer_id) AS touches
    FROM touch
)
GROUP BY channel
ORDER BY opened DESC, closed DESC, channel;
```

```output
channel   | opened | closed
----------+--------+-------
search    | 2      | 1
social    | 2      | 0
direct    | 0      | 2
email     | 0      | 1
affiliate | 0      | 0
paid      | 0      | 0
(6 rows)
```

Same numbers, and this is the version to write. `FIRST_VALUE` returns a
value, so testing "is this the first row" by comparing values needs every
column of the sort key. Miss one and a tied pair both test true. `ROW_NUMBER`
returns a position, and a position is already unique within its partition.

That is the general rule for these two families. `FIRST_VALUE` and
`LAST_VALUE` give the value at an end. `ROW_NUMBER` tells you *which row* an
end is.

</details>

:::keypoints
- An aggregate gives the extreme value; a window function gives the row it came from.
- `LAST_VALUE` needs an explicit full frame, because `ORDER BY` implies a running one.
- `FIRST_VALUE` happens to work without one — do not rely on the accident.
- `WINDOW w AS (…)` names a frame once so two functions cannot drift apart.
- `DISTINCT` collapses a full-frame window to one row per group.
- A single-event group has the same row at both ends; return the count so the caller knows.
:::
