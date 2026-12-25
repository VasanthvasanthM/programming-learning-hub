---
title: Transactions — BEGIN, COMMIT, ROLLBACK
description: Grouping statements so they succeed or fail together, savepoints for partial rollback, what autocommit really does, and the deadlock you will eventually meet.
kind: lesson
track: sql
block: G · Changing data
order: 44
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A transaction groups statements so that either all of them apply or none do. BEGIN starts one, COMMIT makes it permanent, and ROLLBACK discards everything since BEGIN.
faq:
  - question: Do I need BEGIN if I only run one statement?
    answer: No. Every statement already runs in its own transaction — that is what autocommit means. BEGIN is for making several statements into one unit.
  - question: What happens if my connection drops mid-transaction?
    answer: The database rolls it back. An uncommitted transaction has no effect, which is exactly the guarantee you are buying.
  - question: Can I roll back part of a transaction?
    answer: Yes, with SAVEPOINT and ROLLBACK TO. The outer transaction stays open, so you can retry a step without discarding the work before it.
  - question: Why should transactions be short?
    answer: They hold locks and retain undo information for their whole lifetime. A transaction left open across a user interaction blocks other writers for as long as the person takes to answer.
---

```text
BEGIN;        everything from here ...
  statement
  statement
COMMIT;       ... happens, or
ROLLBACK;     ... none of it did
```

That is the whole feature. The rest of this page is what it costs and where
it bites.

Every example on this page runs against **a fresh copy** of the table below.

```sql setup
CREATE TABLE accounts (
    id      INTEGER PRIMARY KEY,
    owner   TEXT    NOT NULL,
    balance INTEGER NOT NULL CHECK (balance >= 0)
);

INSERT INTO accounts (id, owner, balance) VALUES
    (1, 'Ada',   500),
    (2, 'Bruno', 300),
    (3, 'Chen',   50);
```

:::syntax
```sql
BEGIN;
  UPDATE accounts SET balance = balance - 100 WHERE id = 1;
  UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;      -- or ROLLBACK
```
:::

| | |
| --- | --- |
| A transaction is | All of it, or none of it |
| A failed **statement** | Usually rolls back only itself — the transaction stays open |
| An open transaction | Holds its locks until you commit or roll back |
| A deadlock | **Expected** under concurrency — retry it |
| Bulk loading | One transaction, not one per row |

## The transfer

Moving money is two statements, and there is no acceptable state between
them.

```sql
BEGIN;

UPDATE accounts SET balance = balance - 200 WHERE id = 1;
UPDATE accounts SET balance = balance + 200 WHERE id = 2;

COMMIT;

SELECT id, owner, balance FROM accounts ORDER BY id;
```

```output
id | owner | balance
---+-------+--------
1  | Ada   | 300
2  | Bruno | 500
3  | Chen  | 50
(3 rows)
```

Both updates applied. Had the process died between them, the `COMMIT` would
never have run and **neither** update would survive — the money would not
have been invented or destroyed.

## ROLLBACK undoes everything since BEGIN

```sql
BEGIN;

UPDATE accounts SET balance = 0 WHERE id = 1;
DELETE FROM accounts WHERE id = 3;

SELECT COUNT(*) AS rows_visible_inside, SUM(balance) AS total_inside FROM accounts;

ROLLBACK;

SELECT COUNT(*) AS rows_after, SUM(balance) AS total_after FROM accounts;
```

```output
rows_visible_inside | total_inside
--------------------+-------------
2                   | 300
(1 row)

rows_after | total_after
-----------+------------
3          | 850
(1 row)
```

Two rows and 300 inside the transaction; three rows and 850 after the
rollback. Your own session sees its uncommitted changes — nobody else does,
and after `ROLLBACK` neither do you.

This is the single most useful habit in a SQL client: `BEGIN`, run the
dangerous statement, look at the result, then `COMMIT` or `ROLLBACK`. It
turns the `UPDATE` with the missing `WHERE` from an incident into a story.

## A constraint rolls back the statement, not the transaction

```sql
BEGIN;

UPDATE accounts SET balance = balance - 100 WHERE id = 2;

UPDATE accounts SET balance = balance - 999 WHERE id = 3;

SELECT id, owner, balance FROM accounts ORDER BY id;

COMMIT;
```

```output
Error: CHECK constraint failed: balance >= 0

id | owner | balance
---+-------+--------
1  | Ada   | 500
2  | Bruno | 200
3  | Chen  | 50
(3 rows)
```

Read that output carefully, because it contains the thing people get wrong.

The second update violated `CHECK (balance >= 0)` and failed. It undid
**itself** — Chen is still at 50 — and then the transaction carried on. The
first update was still pending, the `SELECT` saw it, and the `COMMIT`
committed it.

So a failed statement is **not** an automatic rollback of the whole
transaction. Bruno is down 100 and nothing else happened, which may well be
the state you least wanted.

Your application has to decide, which is why almost every database library
wraps transactions in a construct that rolls back on exception:

```text
try:
    BEGIN
    ...
    COMMIT
except:
    ROLLBACK        <- without this you commit a half-finished transaction,
                       or leave it open holding its locks
```

Both failure modes are real. Omit the `ROLLBACK` and reach a `COMMIT` anyway,
and you persist partial work; omit both and the transaction stays open until
the connection dies.

## Savepoints — rolling back part of the work

```sql
BEGIN;

UPDATE accounts SET balance = balance + 1000 WHERE id = 1;

SAVEPOINT before_risky;

UPDATE accounts SET balance = balance - 250 WHERE id = 2;
SELECT id, balance AS inside_savepoint FROM accounts WHERE id = 2;

ROLLBACK TO before_risky;

SELECT id, owner, balance FROM accounts ORDER BY id;

COMMIT;
```

```output
id | inside_savepoint
---+-----------------
2  | 50
(1 row)

id | owner | balance
---+-------+--------
1  | Ada   | 1500
2  | Bruno | 300
3  | Chen  | 50
(3 rows)
```

Bruno went to 50 and came back to 300, while Ada kept the 1000 that was
added **before** the savepoint. Note that the inner update **succeeded** —
this is a deliberate undo of valid work, not a constraint rejecting it.

`ROLLBACK TO` rewinds to a marker and leaves the transaction open, so the
`COMMIT` at the end still persisted Ada's credit. A plain `ROLLBACK` would
have discarded that too.

```text
BEGIN
  work A
  SAVEPOINT s
    work B
  ROLLBACK TO s     discards B, keeps A, transaction still open
  work C
COMMIT              commits A and C
```

Savepoints nest, and `RELEASE` discards the marker without undoing anything —
it is the savepoint equivalent of a commit, and it does not commit the
transaction.

This is how an importer processes a thousand records in one transaction while
skipping the twelve that are malformed.

## Autocommit

```sql
UPDATE accounts SET balance = balance - 50 WHERE id = 1;

SELECT id, owner, balance FROM accounts ORDER BY id;
```

```output
id | owner | balance
---+-------+--------
1  | Ada   | 450
2  | Bruno | 300
3  | Chen  | 50
(3 rows)
```

No `BEGIN`, no `COMMIT`, and the change is permanent. Every statement runs
inside a transaction whether you write one or not — if you do not open one,
the database opens and commits one around each statement.

That is worth internalising, because it explains two things people find
surprising:

A single statement is already atomic. A multi-row `INSERT` or a `DELETE`
matching ten thousand rows does not need wrapping; it either applies entirely
or not at all.

And a thousand separate statements is a thousand commits. Each one waits for
durability — historically a disk flush. Wrapping them in one explicit
transaction is routinely 10× to 100× faster, which is why bulk-load scripts
all begin with `BEGIN`.

```sql
BEGIN;
INSERT INTO accounts (id, owner, balance) VALUES (4, 'Dalia', 10);
INSERT INTO accounts (id, owner, balance) VALUES (5, 'Elif',  20);
INSERT INTO accounts (id, owner, balance) VALUES (6, 'Faisal', 30);
COMMIT;

SELECT COUNT(*) AS accounts, SUM(balance) AS total FROM accounts;
```

```output
accounts | total
---------+------
6        | 910
(1 row)
```

Three inserts, one commit, one durability wait.

## Keep them short

A transaction holds its locks and retains its undo information for its entire
lifetime. Two consequences:

```text
BAD                                   WHY
BEGIN                                 the lock is held across a network
  SELECT ... FOR UPDATE               round trip and a human decision
  <show the user a form>
  <wait for them to click Save>
  UPDATE ...
COMMIT
```

```text
BETTER
<show the user a form>
<wait for them to click Save>
BEGIN
  UPDATE ... WHERE id = ? AND version = ?
COMMIT
<if zero rows changed, somebody else edited it first>
```

The second form is optimistic locking: no lock is held while the user
thinks, and the `version` check detects the conflict at write time. The cost
is having to handle "somebody beat you to it"; the benefit is that one person
going to lunch with a form open does not block the table.

The other reason to keep them short is size. Every uncommitted change has to
be recoverable, so a transaction that modifies ten million rows holds ten
million rows worth of undo. This is why the delete page recommends batching —
each batch is its own transaction, and the undo log is released at each
commit.

## Deadlocks

Two transactions, each holding what the other wants:

```text
T1: BEGIN                          T2: BEGIN
T1: UPDATE accounts WHERE id = 1   T2: UPDATE accounts WHERE id = 2
                                       (T1 holds row 1, T2 holds row 2)
T1: UPDATE accounts WHERE id = 2   T2: UPDATE accounts WHERE id = 1
       waits for T2 ...                   waits for T1 ...
```

Neither can proceed. The database detects the cycle, kills one of them with
a deadlock error, and the survivor completes.

Two things follow. **Lock rows in a consistent order** — if both transactions
had touched the lower id first, one would simply have waited. And **expect
the error**: a deadlock is not a bug in your SQL, it is the database
resolving a race, so a retry loop around the transaction is the correct
response rather than an admission of defeat.

SQLite is the exception that proves the rule: it serialises writers, so you
get `SQLITE_BUSY` rather than a deadlock. Every client-server database needs
the retry.

## Why it works

A transaction is a promise about **visibility and persistence**, and both
halves come from the same mechanism: the database does not apply your changes
to the shared state as you make them. It records them somewhere only your
transaction can see, along with enough information to undo them.

`COMMIT` makes that record durable and the changes visible. `ROLLBACK`
discards it. A crash is a rollback that nobody asked for, which is why
recovery after a power cut is not a special case — the database replays its
log, and any transaction without a commit record simply never happened.

Atomicity is therefore not a feature layered on top of statements. It is what
you get for free once changes are staged rather than applied, and it is why a
single statement is atomic too: the engine stages it the same way, it just
commits immediately afterwards.

Locks exist for the visibility half. For your changes to be invisible until
commit, other transactions have to be prevented from reading or writing the
same rows in ways that would expose the intermediate state. That is the real
cost of a transaction, and the reason every piece of advice on this page
reduces to the same instruction: hold them for as little time as possible.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting `ROLLBACK` in the error path | The transaction stays open and keeps its locks | Roll back on every failure path |
| Assuming a failed statement aborted the transaction | It usually rolled back only itself | Check, and roll back explicitly |
| A transaction spanning a user interaction | Locks held across human time | Optimistic locking |
| One commit per row in a bulk load | Orders of magnitude slower | One transaction |
| Treating a deadlock as a bug | It is expected | Retry |
| Locking rows in inconsistent order | The direct cause of most deadlocks | Always lock in the same order |

## Practice

<details><summary>Transfer money safely: refuse the transfer rather than allowing a negative balance.</summary>

The naive version, with the sender's balance checked in application code,
has the familiar race: between your `SELECT` and your `UPDATE` another
transfer can drain the account. Put the check in the statement instead.

```sql
BEGIN;

UPDATE accounts SET balance = balance - 100
WHERE id = 3 AND balance >= 100;

SELECT changes() AS sender_rows;
```

```output
sender_rows
-----------
0
(1 row)
```

Zero rows: Chen has 50, so the guard refused. Because no row changed, the
matching credit must not happen either — and the application can see that
from the affected-row count before deciding to commit.

```sql
BEGIN;

UPDATE accounts SET balance = balance - 100 WHERE id = 3 AND balance >= 100;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;

ROLLBACK;

SELECT id, owner, balance FROM accounts ORDER BY id;
```

```output
id | owner | balance
---+-------+--------
1  | Ada   | 500
2  | Bruno | 300
3  | Chen  | 50
(3 rows)
```

That is the bug the rollback saved you from: the debit matched nothing, the
credit matched a row, and committing would have created 100 out of nothing.
The `WHERE balance >= 100` guard is necessary but not sufficient — you still
have to **check the affected-row count and roll back** when it is zero.

The `CHECK (balance >= 0)` constraint is the backstop that makes the mistake
impossible rather than merely unlikely:

```sql
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 3;
```

```output
Error: CHECK constraint failed: balance >= 0
```

With the constraint in place the debit cannot silently succeed at all. Guard
clauses express intent; constraints enforce it — and on a value as
consequential as a balance you want both.

</details>

:::keypoints
- A transaction makes several statements one unit: all of them, or none.
- A failed statement does not end the transaction — you must roll back.
- An open transaction holds locks, so keep them short and never span user input.
- Deadlocks are a normal outcome of concurrency; the fix is a retry, plus consistent lock ordering.
- Batching writes into one transaction is a large and easy speed-up.
:::
