---
title: Deleting duplicates
description: Removing duplicate subscriber rows without losing their message history, why the delete fails on a foreign key, and how to make the whole thing re-runnable.
kind: lesson
track: sql
block: J · Interview queries
order: 61
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Delete the rows whose id is not the keeper for their group, where the keeper is chosen by MIN(id) or by a ROW_NUMBER over the group. Re-point any child rows at the keeper first, or the delete fails on a foreign key or orphans the history.
faq:
  - question: Why does my delete fail with a foreign key error?
    answer: Because something references the row you are deleting. Re-point those child rows at the row you are keeping before the delete, inside the same transaction.
  - question: MIN(id) or ROW_NUMBER?
    answer: MIN(id) is shorter and only lets you keep the lowest id. ROW_NUMBER lets you choose the keeper by any rule, such as the earliest consent date or the most complete record.
  - question: Why does MySQL reject my delete?
    answer: MySQL cannot read from the table it is deleting from in a subquery. Wrap the subquery in a derived table, or delete via a self join.
  - question: Is the delete safe to run twice?
    answer: It should be. Written as "delete everything that is not a keeper", a second run finds no non-keepers and removes nothing. Verify that rather than assume it.
---

**Difficulty: Medium** · Needs: `DELETE`, a subquery over the same table

The duplicate subscribers have been found. Now they have to go — without
losing what was sent to them.

## The problem

| Rule | Why it is there |
| --- | --- |
| One row per subscriber | The duplicates are why some people got two welcome emails |
| Keep the earliest row | It carries the original consent date |
| Keep the message history | A deleted row's sends are still a record of what happened |
| Safe to run twice | A migration gets re-run; the second run must change nothing |

Rule 3 is the one that stops the obvious `DELETE` from working at all.

## The data

```sql setup
CREATE TABLE subscriber (
    id        INTEGER PRIMARY KEY,
    email     TEXT NOT NULL,
    name      TEXT NOT NULL,
    signed_up TEXT NOT NULL
) STRICT;

CREATE TABLE message_log (
    id            INTEGER PRIMARY KEY,
    subscriber_id INTEGER NOT NULL REFERENCES subscriber(id),
    campaign      TEXT NOT NULL,
    sent_on       TEXT NOT NULL
) STRICT;

INSERT INTO subscriber (id, email, name, signed_up) VALUES
    (1, 'ada@example.com',   'Ada Okoye',  '2026-01-05'),
    (2, 'ada@example.com',   'Ada Okoye',  '2026-03-11'),
    (3, 'ada@example.com',   'A. Okoye',   '2026-04-02'),
    (4, 'bruno@example.com', 'Bruno Sato', '2026-02-20'),
    (5, 'chen@example.com',  'Chen Yu',    '2026-05-14'),
    (6, 'chen@example.com',  'Chen Yu',    '2026-06-01');

INSERT INTO message_log (id, subscriber_id, campaign, sent_on) VALUES
    (1, 1, 'welcome',    '2026-02-01'),
    (2, 2, 'welcome',    '2026-03-15'),
    (3, 3, 'newsletter', '2026-04-10'),
    (4, 4, 'welcome',    '2026-03-01'),
    (5, 6, 'welcome',    '2026-06-05');
```

```sql
SELECT s.id, s.email, s.name, s.signed_up,
       COUNT(m.id) AS messages_sent
FROM subscriber AS s
LEFT JOIN message_log AS m ON m.subscriber_id = s.id
GROUP BY s.id, s.email, s.name, s.signed_up
ORDER BY s.email, s.id;
```

```output
id | email             | name       | signed_up  | messages_sent
---+-------------------+------------+------------+--------------
1  | ada@example.com   | Ada Okoye  | 2026-01-05 | 1
2  | ada@example.com   | Ada Okoye  | 2026-03-11 | 1
3  | ada@example.com   | A. Okoye   | 2026-04-02 | 1
4  | bruno@example.com | Bruno Sato | 2026-02-20 | 1
5  | chen@example.com  | Chen Yu    | 2026-05-14 | 0
6  | chen@example.com  | Chen Yu    | 2026-06-01 | 1
(6 rows)
```

Ada is in there three times and has been sent three campaigns, one through
each of her rows. Chen is in twice, and note which of his rows holds the
send: the later one, id 6. Bruno is the only row already correct.

:::syntax
```sql
DELETE FROM subscriber
WHERE id NOT IN (
    SELECT MIN(id) FROM subscriber GROUP BY email
);
```

"Delete everything that is not its group's keeper."
:::

## Choosing the keeper

Before deleting anything, name the survivors:

```sql
SELECT email, MIN(id) AS keep_id, COUNT(*) AS copies
FROM subscriber
GROUP BY email
ORDER BY email;
```

```output
email             | keep_id | copies
------------------+---------+-------
ada@example.com   | 1       | 3
bruno@example.com | 4       | 1
chen@example.com  | 5       | 2
(3 rows)
```

Three keepers for six rows, so three rows are going. Writing the keepers out
as their own query is worth the extra statement. It is the one thing you can
check by eye before running a `DELETE`.

## The obvious delete, and why it fails

```sql
DELETE FROM subscriber
WHERE id NOT IN (SELECT MIN(id) FROM subscriber GROUP BY email);

SELECT COUNT(*) AS subscribers_left FROM subscriber;
```

```output
Error: FOREIGN KEY constraint failed

subscribers_left
----------------
6
(1 row)
```

**The delete did not happen.** `message_log` rows 2, 3 and 5 point at
subscribers 2, 3 and 6. The database refuses to leave them pointing at
nothing.

This is the good outcome. A schema without that foreign key accepts the
delete and leaves three orphaned message rows, each pointing at a
`subscriber_id` that matches nobody. That corruption is silent, and surfaces
months later as a join that drops rows.

:::warning
`PRAGMA foreign_keys = ON` is **off** by default in SQLite, per connection.
A delete that is correctly rejected in production can succeed in a local
script, which is a particularly unhelpful way to discover this.
:::

## Re-point the children first

The message history belongs to the person, not to the duplicate row. So the
sends move to the keeper:

```sql
UPDATE message_log
SET subscriber_id = (
    SELECT MIN(s2.id)
    FROM subscriber AS s2
    WHERE s2.email = (
        SELECT s1.email FROM subscriber AS s1 WHERE s1.id = message_log.subscriber_id
    )
);

SELECT id, subscriber_id, campaign, sent_on FROM message_log ORDER BY id;
```

```output
id | subscriber_id | campaign   | sent_on
---+---------------+------------+-----------
1  | 1             | welcome    | 2026-02-01
2  | 1             | welcome    | 2026-03-15
3  | 1             | newsletter | 2026-04-10
4  | 4             | welcome    | 2026-03-01
5  | 5             | welcome    | 2026-06-05
(5 rows)
```

Every send now points at a keeper. Rows 2, 3 and 5 moved from 2, 3 and 6 onto
1, 1 and 5.

The inner `SELECT s1.email …` is a correlated subquery. It reads
`message_log.subscriber_id` from the row being updated, so each row resolves
its own subscriber's email. That correlation is what lets one `UPDATE`
statement handle every row.

With the children moved, the delete goes through:

```sql
UPDATE message_log
SET subscriber_id = (
    SELECT MIN(s2.id) FROM subscriber AS s2
    WHERE s2.email = (
        SELECT s1.email FROM subscriber AS s1 WHERE s1.id = message_log.subscriber_id
    )
);

DELETE FROM subscriber
WHERE id NOT IN (SELECT MIN(id) FROM subscriber GROUP BY email);

SELECT s.id, s.email, s.name, COUNT(m.id) AS messages_sent
FROM subscriber AS s
LEFT JOIN message_log AS m ON m.subscriber_id = s.id
GROUP BY s.id, s.email, s.name
ORDER BY s.id;
```

```output
id | email             | name       | messages_sent
---+-------------------+------------+--------------
1  | ada@example.com   | Ada Okoye  | 3
4  | bruno@example.com | Bruno Sato | 1
5  | chen@example.com  | Chen Yu    | 1
(3 rows)
```

Three subscribers, five messages, nothing orphaned. Ada's row now carries all
three of her sends, which is the record that was always true and was spread
across three rows.

:::note
The order matters and is not interchangeable. Re-point, then delete. Delete
first and there is nothing left to re-point to.
:::

## Running it twice

A migration script gets re-run — after a failure, during a rehearsal, or
because somebody was not sure it worked. The second run must be a no-op:

```sql
UPDATE message_log
SET subscriber_id = (
    SELECT MIN(s2.id) FROM subscriber AS s2
    WHERE s2.email = (
        SELECT s1.email FROM subscriber AS s1 WHERE s1.id = message_log.subscriber_id
    )
);
DELETE FROM subscriber WHERE id NOT IN (SELECT MIN(id) FROM subscriber GROUP BY email);

DELETE FROM subscriber WHERE id NOT IN (SELECT MIN(id) FROM subscriber GROUP BY email);
SELECT changes() AS rows_deleted_on_second_run;

SELECT COUNT(*) AS subscribers FROM subscriber;
```

```output
rows_deleted_on_second_run
--------------------------
0
(1 row)

subscribers
-----------
3
(1 row)
```

Zero rows deleted the second time. The statement is phrased as a property,
"nothing that is not a keeper", rather than as a list of ids. Once the
property holds there is nothing left to do.

`changes()` reports how many rows the last statement touched. PostgreSQL
prints `DELETE 0` and MySQL `Query OK, 0 rows affected`; it is the number
worth capturing in a migration log either way.

## Keeping something other than the lowest id

`MIN(id)` keeps the earliest inserted row, which is usually but not always
what you want. Somebody who unsubscribed and signed up again has their current
consent on the **newest** row, not the oldest. A `ROW_NUMBER` lets the rule be
anything you can sort by:

```sql
SELECT email, id, name, signed_up,
       ROW_NUMBER() OVER (
           PARTITION BY email ORDER BY signed_up DESC, id DESC
       ) AS seat
FROM subscriber
ORDER BY email, seat;
```

```output
email             | id | name       | signed_up  | seat
------------------+----+------------+------------+-----
ada@example.com   | 3  | A. Okoye   | 2026-04-02 | 1
ada@example.com   | 2  | Ada Okoye  | 2026-03-11 | 2
ada@example.com   | 1  | Ada Okoye  | 2026-01-05 | 3
bruno@example.com | 4  | Bruno Sato | 2026-02-20 | 1
chen@example.com  | 6  | Chen Yu    | 2026-06-01 | 1
chen@example.com  | 5  | Chen Yu    | 2026-05-14 | 2
(6 rows)
```

Seat 1 is now the most recent row in each group. Compare it with the keeper
table above: `MIN(id)` kept 1, 4 and 5, and this rule keeps 3, 4 and 6. Two of
the three groups survive as a different row entirely.

```sql
DELETE FROM message_log;
DELETE FROM subscriber
WHERE id IN (
    SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (
            PARTITION BY email ORDER BY signed_up DESC, id DESC
        ) AS seat
        FROM subscriber
    )
    WHERE seat > 1
);

SELECT id, email, name, signed_up FROM subscriber ORDER BY id;
```

```output
id | email             | name       | signed_up
---+-------------------+------------+-----------
3  | ada@example.com   | A. Okoye   | 2026-04-02
4  | bruno@example.com | Bruno Sato | 2026-02-20
6  | chen@example.com  | Chen Yu    | 2026-06-01
(3 rows)
```

Rows 3, 4 and 6 survive — a different set from the `MIN(id)` version, from
the same data and the same table. The keeper rule is a policy, and the query
has no opinion about which policy is right.

Note the inversion too. `MIN(id)` named the keepers and deleted everything
else; `ROW_NUMBER` names the victims directly with `seat > 1`. The second
reads better, because the rows being deleted are the rows being described.

The `DELETE FROM message_log` at the top is there only so this example runs
on its own. Each example on this page starts from the same fresh data, and
without clearing the child rows the foreign key would stop it again.

## Why it works

A duplicate group holds one row you want and one or more you do not. SQL has
no notion of "the first one", so the query has to **construct** it. There are
two ways:

| | Names | Keeper rule | Deletes |
| --- | --- | --- | --- |
| `MIN(id)` | The keepers | Lowest id only | `NOT IN` the keepers |
| `ROW_NUMBER` | Every row's seat | Anything in the `ORDER BY` | `seat > 1` |

Both are the same shape: partition by the key, pick one row per partition,
act on the rest. `GROUP BY` collapses the partition to one row, so it can only
hand back an aggregate like `MIN(id)`. A window function leaves the rows
intact and labels them, so it can express any preference you can sort by.

The foreign key is a separate idea and the more important one in practice. A
duplicate row is not an isolated mistake — things point at it. Deleting it
asks a question the database can answer in three ways, depending on the
schema:

| Reference behaviour | What the delete does |
| --- | --- |
| `REFERENCES` with no action | Fails, loudly — the case above |
| `ON DELETE CASCADE` | Succeeds and takes the message history with it |
| No foreign key at all | Succeeds and silently orphans the children |

Only the first leaves you with a decision to make, which is why it is worth
having. Deduplication is a **merge**, not a delete. The delete is only its
last step.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Deleting before re-pointing children | Foreign key error, or silent orphans | Re-point first, in the same transaction |
| `ON DELETE CASCADE` on a dedupe | The duplicate's history is deleted with it | Re-point, do not cascade |
| `NOT IN` with a nullable key column | The null group makes `NOT IN` unknown, so nothing is deleted | Group on a non-null key, or guard it |
| `ROW_NUMBER` without a unique tie-break | A different row survives on each run | End `ORDER BY` with the key |
| `DELETE … WHERE id IN (SELECT … FROM same_table)` on MySQL | "You can't specify target table for update" | Wrap it in a derived table |
| No transaction around the pair | A failure between the two statements leaves the data half-merged | `BEGIN` … `COMMIT` |
| Running the delete without first listing the keepers | No chance to check before the rows are gone | Run the `SELECT` first |

## Practice

<details><summary><strong>Medium.</strong> Keep the earliest consent date rather than the lowest id, and make the whole merge one transaction that reports what it did.</summary>

Lowest id and earliest signup agree in this data. That is exactly why the
rule has to be written out: they will not agree after the next import.

```sql
BEGIN;

UPDATE message_log
SET subscriber_id = (
    SELECT keeper.id FROM (
        SELECT id, email,
               ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up, id) AS seat
        FROM subscriber
    ) AS keeper
    WHERE keeper.seat = 1
      AND keeper.email = (
          SELECT s.email FROM subscriber AS s WHERE s.id = message_log.subscriber_id
      )
);

DELETE FROM subscriber
WHERE id IN (
    SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up, id) AS seat
        FROM subscriber
    )
    WHERE seat > 1
);

SELECT changes() AS subscribers_deleted;

COMMIT;

SELECT s.id, s.email, s.signed_up, COUNT(m.id) AS messages_sent
FROM subscriber AS s
LEFT JOIN message_log AS m ON m.subscriber_id = s.id
GROUP BY s.id, s.email, s.signed_up
ORDER BY s.id;
```

```output
subscribers_deleted
-------------------
3
(1 row)

id | email             | signed_up  | messages_sent
---+-------------------+------------+--------------
1  | ada@example.com   | 2026-01-05 | 3
4  | bruno@example.com | 2026-02-20 | 1
5  | chen@example.com  | 2026-05-14 | 1
(3 rows)
```

Three deleted, three left, five messages still attached.

The `ORDER BY signed_up, id` appears twice, which is the weak point: two
copies of a rule that must agree. If they diverge, the `UPDATE` re-points at
one row and the `DELETE` keeps a different one, and the result is orphans with
no error. A view, or a temporary table of keepers, removes the duplication.

`BEGIN` and `COMMIT` make the pair atomic. Without them, a failure between
the `UPDATE` and the `DELETE` leaves the history re-pointed and the duplicates
still there. That state is recoverable, and only because of the order chosen.
The reverse order fails unrecoverably.

</details>

<details><summary><strong>Hard.</strong> Produce a dry run. Report exactly what the merge would do — which rows survive, which are removed, and which message rows would move — without changing anything.</summary>

A dry run is the same logic with every write replaced by a report. The value
is that it can be read and approved before anything is irreversible.

```sql
WITH seated AS (
    SELECT id, email, name, signed_up,
           ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up, id) AS seat,
           COUNT(*)     OVER (PARTITION BY email) AS copies
    FROM subscriber
),
keepers AS (SELECT email, id AS keep_id FROM seated WHERE seat = 1)
SELECT s.email, s.id, s.name,
       CASE WHEN s.seat = 1 THEN 'keep' ELSE 'delete' END AS action,
       k.keep_id AS merges_into,
       (SELECT COUNT(*) FROM message_log AS m WHERE m.subscriber_id = s.id)
           AS messages_to_move
FROM seated AS s
JOIN keepers AS k ON k.email = s.email
WHERE s.copies > 1
ORDER BY s.email, s.seat;
```

```output
email            | id | name      | action | merges_into | messages_to_move
-----------------+----+-----------+--------+-------------+-----------------
ada@example.com  | 1  | Ada Okoye | keep   | 1           | 1
ada@example.com  | 2  | Ada Okoye | delete | 1           | 1
ada@example.com  | 3  | A. Okoye  | delete | 1           | 1
chen@example.com | 5  | Chen Yu   | keep   | 5           | 0
chen@example.com | 6  | Chen Yu   | delete | 5           | 1
(5 rows)
```

Five rows, because Bruno is not in a duplicate group and `copies > 1` excludes
him. Each row says what will happen to it and where its sends are going.

`merges_into` carries the keeper's id even on the keeper's own row. That
looks redundant and is useful: a reviewer can check that every row in a group
agrees on one destination. A group whose rows disagreed would be a bug in the
keeper rule.

The total that must balance:

```sql
WITH seated AS (
    SELECT id, email,
           ROW_NUMBER() OVER (PARTITION BY email ORDER BY signed_up, id) AS seat
    FROM subscriber
)
SELECT (SELECT COUNT(*) FROM subscriber)                      AS before_rows,
       (SELECT COUNT(*) FROM seated WHERE seat = 1)           AS after_rows,
       (SELECT COUNT(*) FROM seated WHERE seat > 1)           AS to_delete,
       (SELECT COUNT(*) FROM message_log)                     AS messages_before,
       (SELECT COUNT(*) FROM message_log AS m
         JOIN seated AS s ON s.id = m.subscriber_id AND s.seat > 1) AS messages_to_move;
```

```output
before_rows | after_rows | to_delete | messages_before | messages_to_move
------------+------------+-----------+-----------------+-----------------
6           | 3          | 3         | 5               | 3
(1 row)
```

Six rows in, three out, three deleted. Those numbers have to add up, or the
keeper rule is wrong. Three of the five message rows move, and the message
count must not change at all. A merge moves history; it does not remove it.

This pair of queries is what makes the migration reviewable. Run the dry run,
have somebody read it, then run the transaction and check that
`subscribers_deleted` matches `to_delete`. A migration whose effect was
predicted and then confirmed is a different thing from one that simply did not
error.

</details>

:::keypoints
- Deduplication is a merge; the `DELETE` is only its last step.
- Re-point child rows at the keeper **before** deleting, inside one transaction.
- A foreign key rejecting the delete is the schema doing its job, not an obstacle.
- `MIN(id)` names the keepers; `ROW_NUMBER` names the victims and allows any keeper rule.
- Write the delete as a property, so a second run removes nothing.
- List the keepers and check the counts before running anything irreversible.
:::
