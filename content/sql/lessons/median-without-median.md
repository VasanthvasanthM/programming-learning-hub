---
title: Median without a median function
description: Reporting a median first-response time when the database has no MEDIAN, why the mean fails an SLA that the median passes, and the even-count case.
kind: lesson
track: sql
block: J · Interview queries
order: 69
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Number the rows within each group by the value, count the group, then average the one or two rows at the middle positions. The positions are (n+1)/2 and (n+2)/2 with integer division, which collapses to a single row for odd counts and two for even.
faq:
  - question: Why is there no MEDIAN function?
    answer: It is not in the SQL standard as an aggregate. PostgreSQL and Oracle offer PERCENTILE_CONT as an ordered-set aggregate instead; SQLite, MySQL and SQL Server have neither.
  - question: Why average two values for an even count?
    answer: Because the middle falls between two rows. That definition is the continuous median; taking the lower of the two is the discrete median, and both are defensible if you say which.
  - question: Why not use LIMIT with OFFSET?
    answer: It works for one group and cannot do several in one query. It also needs the row count up front, which means two round trips, and gets the even case wrong unless you ask for two rows.
  - question: Is the average not good enough?
    answer: Not when the distribution has a tail. One ticket left over a weekend moved a queue's mean from well inside a 60-minute target to eight hours outside it, while the median never moved.
---

**Difficulty: Hard** · Needs: `ROW_NUMBER`, a window `COUNT`, integer division

The support SLA is a 60-minute first response. The monthly report says one
queue is eight hours over. The queue lead says that is not what happened.

## The problem

| Rule | Why it is there |
| --- | --- |
| Report the median, not the mean | One abandoned ticket must not speak for a month |
| Per queue, in one query | Four queues today, forty next year |
| Even counts average the two middle rows | The middle of an even list falls between rows |
| A queue with one ticket still reports | A new queue is not an error |

## The data

```sql setup
CREATE TABLE first_response (
    ticket  INTEGER PRIMARY KEY,
    queue   TEXT    NOT NULL,
    minutes INTEGER NOT NULL
) STRICT;

INSERT INTO first_response (ticket, queue, minutes) VALUES
    -- Billing: five tickets, one of them opened on a Friday night
    (101, 'Billing',     12),
    (102, 'Billing',     18),
    (103, 'Billing',     31),
    (104, 'Billing',     46),
    (105, 'Billing',   2440),
    -- Technical: four tickets, an even count
    (201, 'Technical',   22),
    (202, 'Technical',   35),
    (203, 'Technical',   58),
    (204, 'Technical',   97),
    -- Onboarding: opened this month
    (301, 'Onboarding',  40),
    -- Security: two tickets, both answered in the same minute
    (401, 'Security',    15),
    (402, 'Security',    15);
```

```sql
SELECT queue, COUNT(*) AS tickets,
       MIN(minutes) AS fastest, MAX(minutes) AS slowest,
       ROUND(AVG(minutes), 1) AS mean
FROM first_response
GROUP BY queue
ORDER BY queue;
```

```output
queue      | tickets | fastest | slowest | mean
-----------+---------+---------+---------+------
Billing    | 5       | 12      | 2440    | 509.4
Onboarding | 1       | 40      | 40      | 40.0
Security   | 2       | 15      | 15      | 15.0
Technical  | 4       | 22      | 97      | 53.0
(4 rows)
```

That `mean` column is the monthly report. Billing is reported at over eight
hours against a sixty-minute target.

:::syntax
```sql
SELECT queue, AVG(minutes) AS median FROM (
    SELECT queue, minutes,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes) AS pos,
           COUNT(*)     OVER (PARTITION BY queue)                  AS n
    FROM first_response
)
WHERE pos IN ((n + 1) / 2, (n + 2) / 2)
GROUP BY queue;
```

"Number the rows, count them, keep the middle one or two, average those."
:::

## Why the mean is the wrong statistic here

```sql
SELECT ticket, minutes
FROM first_response
WHERE queue = 'Billing'
ORDER BY minutes;
```

```output
ticket | minutes
-------+--------
101    | 12
102    | 18
103    | 31
104    | 46
105    | 2440
(5 rows)
```

Four tickets answered inside an hour, and one that sat for nearly two days.
The mean is not describing the queue. It is describing ticket 105, with four
other numbers attached.

```sql
SELECT ROUND(AVG(minutes), 1) AS mean_all,
       ROUND(AVG(minutes) FILTER (WHERE ticket <> 105), 1) AS mean_without_105
FROM first_response
WHERE queue = 'Billing';
```

```output
mean_all | mean_without_105
---------+-----------------
509.4    | 26.8
(1 row)
```

One row out of five moves the mean by a factor of twenty. A median cannot do
that, because it is a position rather than a total — moving one value only
moves the answer if it crosses the middle.

## The positions

```sql
SELECT queue, minutes,
       ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes, ticket) AS pos,
       COUNT(*)     OVER (PARTITION BY queue) AS n,
       (COUNT(*) OVER (PARTITION BY queue) + 1) / 2 AS lower_middle,
       (COUNT(*) OVER (PARTITION BY queue) + 2) / 2 AS upper_middle
FROM first_response
ORDER BY queue, pos;
```

```output
queue      | minutes | pos | n | lower_middle | upper_middle
-----------+---------+-----+---+--------------+-------------
Billing    | 12      | 1   | 5 | 3            | 3
Billing    | 18      | 2   | 5 | 3            | 3
Billing    | 31      | 3   | 5 | 3            | 3
Billing    | 46      | 4   | 5 | 3            | 3
Billing    | 2440    | 5   | 5 | 3            | 3
Onboarding | 40      | 1   | 1 | 1            | 1
Security   | 15      | 1   | 2 | 1            | 2
Security   | 15      | 2   | 2 | 1            | 2
Technical  | 22      | 1   | 4 | 2            | 3
Technical  | 35      | 2   | 4 | 2            | 3
Technical  | 58      | 3   | 4 | 2            | 3
Technical  | 97      | 4   | 4 | 2            | 3
(12 rows)
```

Those two expressions do the whole job, and they rely on integer division.

| `n` | `(n+1)/2` | `(n+2)/2` | Rows kept |
| --- | --- | --- | --- |
| 1 | 1 | 1 | one |
| 2 | 1 | 2 | two |
| 4 | 2 | 3 | two |
| 5 | 3 | 3 | one |

For an odd count both expressions land on the same row, so the `IN` matches
once. For an even count they straddle the middle and match twice. No `CASE`
is needed anywhere.

This depends on `/` truncating. In SQLite, PostgreSQL and MySQL, integer
divided by integer is integer division. Write `2.0` instead of `2` and the
query still runs:

```sql
SELECT queue, ROUND(AVG(minutes), 1) AS median_minutes,
       COUNT(*) AS rows_matched
FROM (
    SELECT queue, minutes,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes, ticket) AS pos,
           COUNT(*)     OVER (PARTITION BY queue) AS n
    FROM first_response
)
WHERE pos IN ((n + 1) / 2.0, (n + 2) / 2.0)
GROUP BY queue
ORDER BY queue;
```

```output
queue      | median_minutes | rows_matched
-----------+----------------+-------------
Billing    | 31.0           | 1
Onboarding | 40.0           | 1
Security   | 15.0           | 1
Technical  | 58.0           | 1
(4 rows)
```

Every queue matched one row instead of one or two, and Technical now reports
58 rather than 46.5. For four rows the positions become 2.5 and 3.0; nothing
sits at 2.5, so only the upper middle survives.

:::warning
The odd-count groups are unaffected, which is what makes this dangerous. The
query looks right, three of the four answers are right, and the even-sized
groups are quietly reporting their upper middle as the median.
:::

## The answer

```sql
SELECT queue,
       ROUND(AVG(minutes), 1) AS median_minutes
FROM (
    SELECT queue, minutes,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes, ticket) AS pos,
           COUNT(*)     OVER (PARTITION BY queue) AS n
    FROM first_response
)
WHERE pos IN ((n + 1) / 2, (n + 2) / 2)
GROUP BY queue
ORDER BY queue;
```

```output
queue      | median_minutes
-----------+---------------
Billing    | 31.0
Onboarding | 40.0
Security   | 15.0
Technical  | 46.5
(4 rows)
```

Billing's median first response is 31 minutes, against a mean of 509.4. The
queue was inside the SLA all month and the report said otherwise.

Technical's 46.5 is the average of 35 and 58 — a value no ticket actually
took, which is what a continuous median is.

## The symmetric version

The same idea written without arithmetic on the count. Number the rows twice,
once from each end, and keep the rows where the two numberings nearly meet:

```sql
SELECT queue, ROUND(AVG(minutes), 1) AS median_minutes
FROM (
    SELECT queue, minutes,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes, ticket) AS from_low,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes DESC, ticket DESC) AS from_high
    FROM first_response
)
WHERE from_low IN (from_high - 1, from_high, from_high + 1)
GROUP BY queue
ORDER BY queue;
```

```output
queue      | median_minutes
-----------+---------------
Billing    | 31.0
Onboarding | 40.0
Security   | 15.0
Technical  | 46.5
(4 rows)
```

Same answers. A row is in the middle exactly when it sits the same distance
from both ends. The `- 1` and `+ 1` admit the two rows that straddle the
middle in an even-sized group.

Both tie-break terms have to point the same way round. `ORDER BY minutes DESC,
ticket DESC` is the exact reverse of `ORDER BY minutes, ticket`, so Security's
two identical values keep consistent positions. Reverse only the first term
and a group of tied values can match zero rows or four.

## The discrete median

Sometimes the answer has to be a value that really occurred — a response time
you can point at a ticket for. That is the lower of the two middles:

```sql
SELECT queue, minutes AS discrete_median, ticket
FROM (
    SELECT queue, minutes, ticket,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes, ticket) AS pos,
           COUNT(*)     OVER (PARTITION BY queue) AS n
    FROM first_response
)
WHERE pos = (n + 1) / 2
ORDER BY queue;
```

```output
queue      | discrete_median | ticket
-----------+-----------------+-------
Billing    | 31              | 103
Onboarding | 40              | 301
Security   | 15              | 401
Technical  | 35              | 202
(4 rows)
```

One row per queue, always, and each one names a real ticket. Technical
reports 35 rather than 46.5.

| | Even count gives | Value exists in the data |
| --- | --- | --- |
| Continuous median | The average of two rows | Not necessarily |
| Discrete median | The lower middle row | Always |

Neither is more correct. A latency report usually wants the continuous one; a
report that has to link to the example ticket wants the discrete one.

## Across the whole table

Drop the `PARTITION BY` and the same query answers for the table as a whole.
Not per queue — one median over all twelve tickets:

```sql
SELECT ROUND(AVG(minutes), 1) AS overall_median
FROM (
    SELECT minutes,
           ROW_NUMBER() OVER (ORDER BY minutes, ticket) AS pos,
           COUNT(*)     OVER () AS n
    FROM first_response
)
WHERE pos IN ((n + 1) / 2, (n + 2) / 2);
```

```output
overall_median
--------------
33.0
(1 row)
```

`COUNT(*) OVER ()` with an empty `OVER` counts every row: no partition, no
frame. This query is the previous one with two clauses deleted, which is why
the same machinery serves both scopes.

## Where a real percentile function exists

PostgreSQL and Oracle have an ordered-set aggregate:

```text
SELECT queue,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) AS median
FROM first_response
GROUP BY queue;
```

`percentile_cont(0.5)` is the continuous median and `percentile_disc(0.5)`
the discrete one. SQLite, MySQL and SQL Server have neither, which is why the
window-function form above is the portable answer and the one asked for in
interviews.

## Why it works

A median is defined by **position**, and SQL has no position until you create
one. `ROW_NUMBER` is that creation step, and everything else follows.

```text
Billing, ordered          pos   n=5    (n+1)/2=3  (n+2)/2=3
   12                      1
   18                      2
   31   ← the middle       3           ✓          ✓
   46                      4
 2440                      5

Technical, ordered        pos   n=4    (n+1)/2=2  (n+2)/2=3
   22                      1
   35   ← straddles        2           ✓
   58   ← straddles        3                      ✓
   97                      4
```

The window `COUNT` is the other half, and it is why this needs windows rather
than a plain `GROUP BY`. Each row has to know two things at once: its own
position in the group, and how large the group is. `GROUP BY` can give the
second but destroys the first, because aggregating collapses the rows whose
positions you are trying to read.

That is the general shape of this whole family of problems. A window function
lets a row see a property of its group without giving up being a row.

The mean and the median differ in what they are made of. A mean is a sum, so
every value contributes its magnitude and one extreme value can dominate. A
median is an index, so every value contributes only its rank. Which to report
is a question about the distribution, and a tail is exactly when the two
disagree.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `AVG` reported as the typical value | One outlier moves it by a factor of twenty | Median, or publish both |
| `(n + 1) / 2.0` | Float positions match no integer `pos` | Keep the division integral |
| `LIMIT 1 OFFSET n/2` | One group per query, and the even case needs two rows | `ROW_NUMBER` with `PARTITION BY` |
| `GROUP BY` instead of a window `COUNT` | The row positions are gone by the time the count exists | `COUNT(*) OVER (PARTITION BY …)` |
| `ORDER BY minutes` with no tie-break | Tied rows numbered arbitrarily; harmless for the value, not for the ticket | Add the key |
| Reversing only the value in the symmetric form | Tied groups match the wrong number of rows | Reverse every term |
| Forgetting the even case entirely | The median of four values is reported as one of them | Average the two middles |

## Practice

<details><summary><strong>Medium.</strong> Publish the report the SLA review actually needs: per queue, the median, the mean, and how far apart they are.</summary>

The median needs a filtered sub-select and the mean does not, so the two are
computed separately and joined on the queue.

```sql
WITH positioned AS (
    SELECT queue, minutes,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes, ticket) AS pos,
           COUNT(*)     OVER (PARTITION BY queue) AS n
    FROM first_response
),
medians AS (
    SELECT queue, AVG(minutes) AS median
    FROM positioned
    WHERE pos IN ((n + 1) / 2, (n + 2) / 2)
    GROUP BY queue
),
means AS (
    SELECT queue, COUNT(*) AS tickets, AVG(minutes) AS mean
    FROM first_response
    GROUP BY queue
)
SELECT m.queue, m.tickets,
       ROUND(d.median, 1) AS median,
       ROUND(m.mean, 1)   AS mean,
       ROUND(m.mean - d.median, 1) AS mean_minus_median,
       CASE WHEN d.median <= 60 AND m.mean > 60 THEN 'tail, not a trend' ELSE '' END AS note
FROM means AS m
JOIN medians AS d ON d.queue = m.queue
ORDER BY m.mean - d.median DESC;
```

```output
queue      | tickets | median | mean  | mean_minus_median | note
-----------+---------+--------+-------+-------------------+------------------
Billing    | 5       | 31.0   | 509.4 | 478.4             | tail, not a trend
Technical  | 4       | 46.5   | 53.0  | 6.5               |
Onboarding | 1       | 40.0   | 40.0  | 0.0               |
Security   | 2       | 15.0   | 15.0  | 0.0               |
(4 rows)
```

Billing is the only queue where the two statistics disagree about the SLA,
and the gap column says by how much. Security's mean and median are identical
because both its values are.

A positive `mean_minus_median` means the distribution leans long — a few slow
tickets pulling the average up. Technical's small positive gap is an ordinary
tail. Billing's is a single ticket.

The two CTEs read the same table twice, which is the honest cost of needing
one statistic computed by position and one by sum. Trying to fold them into a
single pass is possible and much harder to read.

</details>

<details><summary><strong>Hard.</strong> The review wants the 90th percentile too, by the same method, and the ticket that sits at it.</summary>

A median is the 50th percentile, so the position arithmetic generalises. For
a percentile `p` over `n` rows, the nearest-rank position is the smallest
integer at or above `p × n`.

```sql
WITH positioned AS (
    SELECT queue, ticket, minutes,
           ROW_NUMBER() OVER (PARTITION BY queue ORDER BY minutes, ticket) AS pos,
           COUNT(*)     OVER (PARTITION BY queue) AS n
    FROM first_response
)
SELECT queue, n AS tickets,
       MAX(CASE WHEN pos = (n + 1) / 2 THEN minutes END) AS p50,
       MAX(CASE WHEN pos = CAST((n * 9 + 9) / 10 AS INTEGER) THEN minutes END) AS p90,
       MAX(CASE WHEN pos = CAST((n * 9 + 9) / 10 AS INTEGER) THEN ticket END) AS p90_ticket
FROM positioned
GROUP BY queue, n
ORDER BY queue;
```

```output
queue      | tickets | p50 | p90  | p90_ticket
-----------+---------+-----+------+-----------
Billing    | 5       | 31  | 2440 | 105
Onboarding | 1       | 40  | 40   | 301
Security   | 2       | 15  | 15   | 402
Technical  | 4       | 35  | 97   | 204
(4 rows)
```

`(n * 9 + 9) / 10` is ceiling division. Adding nine before truncating gives
the smallest integer at or above `0.9 × n`, with no `CEIL` call. Five rows
give position 5, four rows position 4, one row position 1.

Billing's p90 is 2440 and names ticket 105. That is the right answer, and the
reason a p90 is published beside a p50 rather than instead of it. The median
says the queue is healthy. The p90 says one customer had a terrible month.
Both are true, and no single number carries them both.

For a small group the 90th percentile is barely meaningful: with four tickets
it is simply the slowest one. That is a property of the data, not the query,
and a report with a ticket count beside each percentile lets the reader see it.

`MAX(CASE WHEN … END)` is the collapse pattern again. It is not computing a
maximum — exactly one row per group satisfies each condition, and `MAX`
reduces the group to that row's value, giving `NULL` if none matched.

</details>

:::keypoints
- A median is a position, and `ROW_NUMBER` is how SQL gets one.
- `COUNT(*) OVER (PARTITION BY …)` lets a row know its group size without being collapsed.
- `(n+1)/2` and `(n+2)/2` under integer division handle odd and even counts with no `CASE`.
- The continuous median averages the two middle rows; the discrete one takes the lower.
- A mean is a sum and a median is an index — in a tailed distribution they tell different stories.
:::
