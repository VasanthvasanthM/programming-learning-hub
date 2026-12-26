---
title: Funnel conversion rates
description: Measuring a checkout funnel where some users skip a step, why counting events inflates every rate, and the ordering rule most funnel queries quietly ignore.
kind: lesson
track: sql
block: J · Interview queries
order: 79
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Reduce the events to one row per user per step, then count distinct users at each step with conditional aggregates. Divide each step by the previous one for step-to-step rates and by the first for overall rates, and decide whether a step must have happened in order.
faq:
  - question: Why count distinct users rather than events?
    answer: Because a user who added to the cart three times is one user who reached that step. Counting events inflates the step and can produce a conversion rate above 100%.
  - question: Should a skipped step break the funnel?
    answer: That depends on the product. If checkout is reachable without viewing the cart, a strict funnel undercounts; if it is not, a loose funnel hides a tracking bug.
  - question: Why does my funnel show more users at step 3 than step 2?
    answer: Either you are counting events, or users genuinely skip step 2. Both are findings, and the query cannot tell you which without enforcing order.
  - question: How do I enforce that steps happened in order?
    answer: Compare the timestamp of each step to the previous one per user, usually with MIN per step, and require the later step's time to be greater.
---

**Difficulty: Medium** · Needs: conditional aggregates, `COUNT(DISTINCT …)`

Checkout is losing people and nobody can say where. The event table has
everything needed and gives the wrong answer three different ways.

## The problem

| Rule | Why it is there |
| --- | --- |
| One user counted once per step | Three cart additions are one user reaching the cart |
| Rates at each step and overall | "Where do we lose them" and "how many get through" |
| Decide what a skipped step means | Some users land straight on checkout |
| Show the counts, not just the rates | A rate off four users is not a rate |

## The data

```sql setup
CREATE TABLE event (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    step       TEXT NOT NULL,
    happened_at TEXT NOT NULL
) STRICT;

INSERT INTO event (id, user_id, step, happened_at) VALUES
    -- 1: full funnel, several cart events
    (1,  1, 'view_product', '2026-08-03T10:00'),
    (2,  1, 'add_to_cart',  '2026-08-03T10:02'),
    (3,  1, 'add_to_cart',  '2026-08-03T10:03'),
    (4,  1, 'view_cart',    '2026-08-03T10:05'),
    (5,  1, 'checkout',     '2026-08-03T10:08'),
    (6,  1, 'purchase',     '2026-08-03T10:11'),
    -- 2: drops after the cart
    (7,  2, 'view_product', '2026-08-03T11:20'),
    (8,  2, 'add_to_cart',  '2026-08-03T11:25'),
    (9,  2, 'view_cart',    '2026-08-03T11:26'),
    -- 3: skips view_cart entirely, still buys
    (10, 3, 'view_product', '2026-08-03T12:01'),
    (11, 3, 'add_to_cart',  '2026-08-03T12:04'),
    (12, 3, 'checkout',     '2026-08-03T12:06'),
    (13, 3, 'purchase',     '2026-08-03T12:09'),
    -- 4: browses only
    (14, 4, 'view_product', '2026-08-03T13:40'),
    -- 5: reaches checkout and abandons
    (15, 5, 'view_product', '2026-08-03T14:00'),
    (16, 5, 'add_to_cart',  '2026-08-03T14:06'),
    (17, 5, 'view_cart',    '2026-08-03T14:07'),
    (26, 5, 'add_to_cart',  '2026-08-03T14:08'),
    (18, 5, 'checkout',     '2026-08-03T14:12'),
    -- 6: arrives on checkout with no earlier steps (a saved link)
    (19, 6, 'checkout',     '2026-08-03T15:30'),
    (20, 6, 'purchase',     '2026-08-03T15:33'),
    -- 7: events out of order — purchase recorded before checkout
    (21, 7, 'view_product', '2026-08-03T16:00'),
    (22, 7, 'add_to_cart',  '2026-08-03T16:02'),
    (23, 7, 'view_cart',    '2026-08-03T16:03'),
    (24, 7, 'purchase',     '2026-08-03T16:05'),
    (25, 7, 'checkout',     '2026-08-03T16:07');
```

```sql
SELECT step, COUNT(*) AS events, COUNT(DISTINCT user_id) AS users
FROM event
GROUP BY step
ORDER BY users DESC, step;
```

```output
step         | events | users
-------------+--------+------
view_product | 6      | 6
add_to_cart  | 7      | 5
checkout     | 5      | 5
purchase     | 4      | 4
view_cart    | 4      | 4
(5 rows)
```

Twenty-six events, seven users. `add_to_cart` already has more events than
users, which is the first of the three problems.

:::syntax
```sql
SELECT COUNT(DISTINCT CASE WHEN step = 'view_product' THEN user_id END) AS viewed,
       COUNT(DISTINCT CASE WHEN step = 'add_to_cart'  THEN user_id END) AS carted
FROM event;
```

"One count per step, each over distinct users."
:::

## The trap: counting events

```sql
SELECT
    COUNT(CASE WHEN step = 'view_product' THEN 1 END) AS viewed,
    COUNT(CASE WHEN step = 'add_to_cart'  THEN 1 END) AS carted,
    COUNT(CASE WHEN step = 'view_cart'    THEN 1 END) AS viewed_cart,
    COUNT(CASE WHEN step = 'checkout'     THEN 1 END) AS checked_out,
    COUNT(CASE WHEN step = 'purchase'     THEN 1 END) AS purchased
FROM event;
```

```output
viewed | carted | viewed_cart | checked_out | purchased
-------+--------+-------------+-------------+----------
6      | 7      | 4           | 5           | 4
(1 row)
```

Six users viewed a product and seven added to a cart. That is a conversion
rate above 100% at the very first step. It is arithmetic rather than a bug —
users 1 and 5 each added to the cart twice.

An event count answers "how many times did this happen". A funnel asks "how
many people got this far". Those are different questions whenever a step can
repeat.

:::warning
`COUNT(CASE …)` counts rows. `COUNT(DISTINCT CASE … THEN user_id END)` counts
people. Only one of them is a funnel.
:::

## The answer

```sql
SELECT
    COUNT(DISTINCT CASE WHEN step = 'view_product' THEN user_id END) AS viewed,
    COUNT(DISTINCT CASE WHEN step = 'add_to_cart'  THEN user_id END) AS carted,
    COUNT(DISTINCT CASE WHEN step = 'view_cart'    THEN user_id END) AS viewed_cart,
    COUNT(DISTINCT CASE WHEN step = 'checkout'     THEN user_id END) AS checked_out,
    COUNT(DISTINCT CASE WHEN step = 'purchase'     THEN user_id END) AS purchased
FROM event;
```

```output
viewed | carted | viewed_cart | checked_out | purchased
-------+--------+-------------+-------------+----------
6      | 5      | 4           | 5           | 4
(1 row)
```

The `CASE` with no `ELSE` returns `NULL` for non-matching rows, and
`COUNT(DISTINCT …)` ignores nulls. So each column counts only the users who
reached that step, from one pass over the table.

A funnel reads better down the page than across it:

```sql
WITH reached AS (
    SELECT DISTINCT step, user_id FROM event
),
counts AS (
    SELECT step, COUNT(*) AS users FROM reached GROUP BY step
),
ordered AS (
    SELECT c.users,
           CASE s.step
               WHEN 'view_product' THEN 1 WHEN 'add_to_cart' THEN 2
               WHEN 'view_cart'    THEN 3 WHEN 'checkout'    THEN 4
               WHEN 'purchase'     THEN 5
           END AS position,
           s.step
    FROM (SELECT DISTINCT step FROM event) AS s
    JOIN counts AS c ON c.step = s.step
)
SELECT position, step, users,
       ROUND(100.0 * users / FIRST_VALUE(users) OVER (ORDER BY position), 1)
         AS pct_of_top,
       ROUND(100.0 * users / LAG(users) OVER (ORDER BY position), 1)
         AS pct_of_previous
FROM ordered
ORDER BY position;
```

```output
position | step         | users | pct_of_top | pct_of_previous
---------+--------------+-------+------------+----------------
1        | view_product | 6     | 100.0      | NULL
2        | add_to_cart  | 5     | 83.3       | 83.3
3        | view_cart    | 4     | 66.7       | 80.0
4        | checkout     | 5     | 83.3       | 125.0
5        | purchase     | 4     | 66.7       | 80.0
(5 rows)
```

Now the shape is visible. The funnel widens at checkout, from 5 users at
`view_cart` to 6 at `checkout` — `pct_of_previous` of 120%.

That is not a bug in the query. Users 3 and 6 reached checkout without
viewing the cart, and the funnel is measuring them correctly. A funnel built
from independent step counts has no idea the steps are supposed to be
sequential.

## Enforcing the order

```sql
WITH first_at AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'view_product' THEN happened_at END) AS t_view,
           MIN(CASE WHEN step = 'add_to_cart'  THEN happened_at END) AS t_cart,
           MIN(CASE WHEN step = 'view_cart'    THEN happened_at END) AS t_viewcart,
           MIN(CASE WHEN step = 'checkout'     THEN happened_at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase'     THEN happened_at END) AS t_purchase
    FROM event
    GROUP BY user_id
)
SELECT user_id,
       t_view IS NOT NULL                        AS s1,
       t_cart     > t_view                       AS s2,
       t_viewcart > t_cart                       AS s3,
       t_checkout > t_viewcart                   AS s4,
       t_purchase > t_checkout                   AS s5
FROM first_at
ORDER BY user_id;
```

```output
user_id | s1 | s2   | s3   | s4   | s5
--------+----+------+------+------+-----
1       | 1  | 1    | 1    | 1    | 1
2       | 1  | 1    | 1    | NULL | NULL
3       | 1  | 1    | NULL | NULL | 1
4       | 1  | NULL | NULL | NULL | NULL
5       | 1  | 1    | 1    | 1    | NULL
6       | 0  | NULL | NULL | NULL | 1
7       | 1  | 1    | 1    | 1    | 0
(7 rows)
```

Every column after the first is a comparison rather than a presence test. A
step only counts when it happened *after* the one before. `s1` has nothing
before it, so it stays a presence test.

User 7 is the case this catches. Its `purchase` is recorded two minutes
before its `checkout`, so `s5` is 0 — and the loose funnel counted it as a
completed purchase.

Where a step is missing the comparison yields `NULL` rather than 0, because a
comparison against `NULL` is unknown. For counting, `NULL` and false behave
the same way:

```sql
WITH first_at AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'view_product' THEN happened_at END) AS t_view,
           MIN(CASE WHEN step = 'add_to_cart'  THEN happened_at END) AS t_cart,
           MIN(CASE WHEN step = 'view_cart'    THEN happened_at END) AS t_viewcart,
           MIN(CASE WHEN step = 'checkout'     THEN happened_at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase'     THEN happened_at END) AS t_purchase
    FROM event
    GROUP BY user_id
)
SELECT
    COUNT(*) FILTER (WHERE t_view IS NOT NULL)      AS viewed,
    COUNT(*) FILTER (WHERE t_cart     > t_view)     AS carted,
    COUNT(*) FILTER (WHERE t_viewcart > t_cart)     AS viewed_cart,
    COUNT(*) FILTER (WHERE t_checkout > t_viewcart) AS checked_out,
    COUNT(*) FILTER (WHERE t_purchase > t_checkout) AS purchased
FROM first_at;
```

```output
viewed | carted | viewed_cart | checked_out | purchased
-------+--------+-------------+-------------+----------
6      | 5      | 4           | 3           | 3
(1 row)
```

6, 5, 4, 3, 3. The widening at checkout is gone, and user 7's out-of-order
purchase no longer counts.

But look at the last two columns: 3 and 3, flat. Each column here tests **one
leg** in isolation, and a user can fail an early leg and pass a late one. User
3 skipped the cart view, so it fails `t_checkout > t_viewcart` — and its
purchase still follows its checkout, so it passes the last leg anyway.

Per-leg tests are not a nested funnel. Getting that needs the chain carried
forward:

```sql
WITH first_at AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'view_product' THEN happened_at END) AS t_view,
           MIN(CASE WHEN step = 'add_to_cart'  THEN happened_at END) AS t_cart,
           MIN(CASE WHEN step = 'view_cart'    THEN happened_at END) AS t_viewcart,
           MIN(CASE WHEN step = 'checkout'     THEN happened_at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase'     THEN happened_at END) AS t_purchase
    FROM event
    GROUP BY user_id
),
chained AS (
    SELECT user_id,
           t_view IS NOT NULL                       AS r1,
           t_view IS NOT NULL
             AND t_cart > t_view                    AS r2,
           t_view IS NOT NULL
             AND t_cart > t_view
             AND t_viewcart > t_cart                AS r3,
           t_view IS NOT NULL
             AND t_cart > t_view
             AND t_viewcart > t_cart
             AND t_checkout > t_viewcart            AS r4,
           t_view IS NOT NULL
             AND t_cart > t_view
             AND t_viewcart > t_cart
             AND t_checkout > t_viewcart
             AND t_purchase > t_checkout            AS r5
    FROM first_at
)
SELECT SUM(r1) AS viewed, SUM(r2) AS carted, SUM(r3) AS viewed_cart,
       SUM(r4) AS checked_out, SUM(r5) AS purchased
FROM chained;
```

```output
viewed | carted | viewed_cart | checked_out | purchased
-------+--------+-------------+-------------+----------
6      | 5      | 4           | 3           | 1
(1 row)
```

Now it is monotonic by construction, and the bottom of the funnel collapses
from 3 to 1. Only user 1 walked the whole path in order.

| | Loose | Per-leg | Nested |
| --- | --- | --- | --- |
| Counts | 6, 5, 4, 5, 4 | 6, 5, 4, 3, 3 | 6, 5, 4, 3, 1 |
| User 3 (skipped cart view) | Counted at checkout | Fails leg 4, passes leg 5 | Dropped from step 3 on |
| User 6 (arrived at checkout) | Counted at checkout | Fails leg 4, passes leg 5 | Dropped from step 1 on |
| User 7 (purchase before checkout) | Counted as purchased | Fails leg 5 | Dropped at step 5 |

None of the three is the truth. The loose funnel answers "how many people did
this thing". The per-leg funnel answers "how many made each individual
transition". Only the nested one answers "how many walked the path", and a
report should say which it is showing.

:::tip
Run all three. A large gap between them is a finding. Either the product has
a route you did not know about, or the tracking is recording things out of
order.
:::

## Why it works

A funnel is a sequence of nested sets, and SQL has no set-nesting operator.
What it has is conditional aggregation, which evaluates every step in one
pass:

```text
FROM event                    one scan
  ├─ CASE step='view_product' → user_id or NULL → COUNT DISTINCT
  ├─ CASE step='add_to_cart'  → user_id or NULL → COUNT DISTINCT
  └─ …
```

The mechanism is the missing `ELSE`. A `CASE` with no `ELSE` yields `NULL`,
every aggregate ignores nulls, and a filtered count therefore costs nothing
beyond the scan. Five steps are five columns over the same rows, not five
queries.

The distinctness is the correctness. A funnel's unit is the **person**, and
the event table's unit is the **event**. Every wrong funnel is that mismatch:
counting events gives a rate over 100%, and nothing in the result says the
unit slipped.

The ordering question separates a working query from a correct one. "Reached
checkout" and "reached checkout after viewing the cart" are different
populations. The difference is not a technicality: it is the gap between a
shortcut existing and the funnel being broken.

Comparing `MIN` timestamps per step is how the sequence gets enforced. `MIN`
rather than `MAX`, because the *first* time a user reached a step is when they
reached it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `COUNT(CASE …)` instead of `COUNT(DISTINCT CASE …)` | Repeated steps inflate the count; rates exceed 100% | Count distinct users |
| Adding `ELSE 0` to the `CASE` | Every row counts at every step; all columns equal the row count | No `ELSE` |
| Separate query per step | Five scans, and the steps can drift apart as the funnel changes | Conditional aggregates |
| Presence tests where order matters | A user who skipped a step is counted as having passed it | Compare the timestamps |
| `MAX` instead of `MIN` for a step's time | Measures the last visit to a step, not the first | `MIN` |
| Reporting rates without counts | "33% conversion" over three users reads as a trend | Show both |
| Assuming the funnel cannot widen | It widens whenever a step is skippable, which is a real finding | Report loose and strict |

## Practice

<details><summary><strong>Medium.</strong> Report where each user fell out — the furthest step they reached, and how many users stopped at each one.</summary>

"Furthest step reached" needs the steps ranked, so the ordering has to exist
as data before it can be maximised over.

```sql
WITH step_order(step, position) AS (
    VALUES ('view_product', 1), ('add_to_cart', 2), ('view_cart', 3),
           ('checkout', 4), ('purchase', 5)
),
furthest AS (
    SELECT e.user_id, MAX(s.position) AS reached
    FROM event AS e
    JOIN step_order AS s ON s.step = e.step
    GROUP BY e.user_id
)
SELECT s.position, s.step AS fell_out_at,
       COUNT(f.user_id) AS users
FROM step_order AS s
LEFT JOIN furthest AS f ON f.reached = s.position
GROUP BY s.position, s.step
ORDER BY s.position;
```

```output
position | fell_out_at  | users
---------+--------------+------
1        | view_product | 1
2        | add_to_cart  | 0
3        | view_cart    | 1
4        | checkout     | 1
5        | purchase     | 4
(5 rows)
```

Four users got as far as `purchase` and the other three stopped at three
different places. The counts sum to seven, which is the check: every user
falls out exactly once, the finishers included.

Note what "furthest" means here. It is the highest-numbered step the user
reached, in any order — user 7 counts as reaching `purchase` even though its
purchase preceded its checkout. A drop-off report and a nested funnel disagree
for exactly that reason.

The `VALUES` clause gives the step order a table of its own. A `CASE` would
compute the same numbers and cannot be joined against, so the `LEFT JOIN` that
keeps empty steps in the report would have nothing to join to.

That `LEFT JOIN` is why `view_product` appears with a count. No user stopped
there, and the row exists anyway. A drop-off report that omits the steps
nobody stopped at is harder to read, because the reader cannot tell a zero
from a missing row.

</details>

<details><summary><strong>Hard.</strong> Add time. Report the median minutes between consecutive steps, for users who completed both, so product can see where people hesitate.</summary>

Two problems stacked: the step pairs have to be built, and a median has to be
computed per pair without a median function.

```sql
WITH first_at AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'view_product' THEN happened_at END) AS t_view,
           MIN(CASE WHEN step = 'add_to_cart'  THEN happened_at END) AS t_cart,
           MIN(CASE WHEN step = 'view_cart'    THEN happened_at END) AS t_viewcart,
           MIN(CASE WHEN step = 'checkout'     THEN happened_at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase'     THEN happened_at END) AS t_purchase
    FROM event GROUP BY user_id
),
legs AS (
    SELECT 1 AS leg, 'view -> cart'     AS stage,
           (strftime('%s', t_cart)     - strftime('%s', t_view))     / 60 AS mins
    FROM first_at WHERE t_cart > t_view
    UNION ALL
    SELECT 2, 'cart -> view_cart',
           (strftime('%s', t_viewcart) - strftime('%s', t_cart))     / 60
    FROM first_at WHERE t_viewcart > t_cart
    UNION ALL
    SELECT 3, 'view_cart -> checkout',
           (strftime('%s', t_checkout) - strftime('%s', t_viewcart)) / 60
    FROM first_at WHERE t_checkout > t_viewcart
    UNION ALL
    SELECT 4, 'checkout -> purchase',
           (strftime('%s', t_purchase) - strftime('%s', t_checkout)) / 60
    FROM first_at WHERE t_purchase > t_checkout
),
positioned AS (
    SELECT leg, stage, mins,
           ROW_NUMBER() OVER (PARTITION BY leg ORDER BY mins) AS pos,
           COUNT(*)     OVER (PARTITION BY leg)               AS n
    FROM legs
)
SELECT leg, stage, n AS users,
       MIN(mins) AS fastest,
       ROUND(AVG(CASE WHEN pos IN ((n + 1) / 2, (n + 2) / 2) THEN mins END), 1)
         AS median_mins,
       MAX(mins) AS slowest
FROM positioned
GROUP BY leg, stage, n
ORDER BY leg;
```

```output
leg | stage                 | users | fastest | median_mins | slowest
----+-----------------------+-------+---------+-------------+--------
1   | view -> cart          | 5     | 2       | 3.0         | 6
2   | cart -> view_cart     | 4     | 1       | 1.0         | 3
3   | view_cart -> checkout | 3     | 3       | 4.0         | 5
4   | checkout -> purchase  | 3     | 3       | 3.0         | 3
(4 rows)
```

The slowest leg is the first one. People take minutes to decide to add
something to a cart, and seconds to move through the rest. That is the shape
most checkout funnels have, and the reason optimisation effort goes to the top
rather than the bottom.

Each leg has its own population, and the `WHERE` on each `UNION ALL` branch
is what creates it. Only users who completed both ends of a leg contribute to
it, so `users` falls down the table. Averaging over users who never reached
the second step would mean averaging over a `NULL`, which aggregates skip —
the same answer, arrived at less clearly.

`(n + 1) / 2` and `(n + 2) / 2` are the two middle positions under integer
division. They are the same value for an odd count and adjacent for an even
one.
`AVG` over the one or two rows at those positions is the median either way.
It is also the portable form: `PERCENTILE_CONT` exists in PostgreSQL and not
in SQLite or MySQL.

</details>

:::keypoints
- A funnel counts **people**, not events; `COUNT(DISTINCT …)` is the whole difference.
- A `CASE` with no `ELSE` yields `NULL`, and aggregates skip nulls — that is the mechanism.
- Conditional aggregates do every step in one scan rather than one query per step.
- A funnel that widens means a skippable step, a shortcut, or broken tracking.
- Presence tests and ordering tests answer different questions; say which you ran.
- Use `MIN` per step: the first time a user reached it is when they reached it.
:::
