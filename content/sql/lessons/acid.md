---
title: ACID — what the guarantees actually mean
description: Atomicity, consistency, isolation and durability one at a time, the isolation levels and the anomalies each permits, and which guarantee you actually get by default.
kind: lesson
track: sql
block: G · Changing data
order: 45
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: ACID is four promises a transaction makes - Atomicity (all or nothing), Consistency (constraints hold), Isolation (concurrent transactions do not see each other's partial work) and Durability (a committed change survives a crash). Isolation is the one that is routinely weakened for speed.
faq:
  - question: Which part of ACID is usually compromised?
    answer: Isolation. Most databases default to Read Committed rather than Serializable, which permits non-repeatable reads and phantoms in exchange for much higher throughput.
  - question: Is the C in ACID the same as consistency in CAP?
    answer: No, and the collision causes real confusion. ACID consistency means constraints are never violated. CAP consistency means every replica returns the same value.
  - question: Do NoSQL databases have transactions?
    answer: Many now do. MongoDB, DynamoDB and Cassandra have added multi-document or lightweight transactions, though usually with narrower guarantees and higher cost than a relational database.
  - question: What isolation level should I use?
    answer: Start with the default, then raise it for the specific transactions whose correctness depends on it. Serializable for money and inventory; Read Committed for reporting.
---

Four promises, usually recited and rarely separated. They are worth taking
one at a time, because only one of them is routinely given away.

```text
A  Atomicity    all of the transaction, or none of it
C  Consistency  constraints are true before and after
I  Isolation    concurrent transactions do not see each other's partial work
D  Durability   once committed, it survives a crash
```

Every example on this page runs against **a fresh copy** of the tables below.

```sql setup
CREATE TABLE accounts (
    id      INTEGER PRIMARY KEY,
    owner   TEXT    NOT NULL,
    balance INTEGER NOT NULL CHECK (balance >= 0)
);

CREATE TABLE audit (
    id       INTEGER PRIMARY KEY,
    note     TEXT    NOT NULL
);

INSERT INTO accounts (id, owner, balance) VALUES
    (1, 'Ada',   500),
    (2, 'Bruno', 300);
```

| Letter | Guarantees |
| --- | --- |
| **A**tomicity | All of a transaction's changes apply, or none |
| **C**onsistency | Declared constraints hold before and after |
| **I**solation | Concurrent transactions do not see each other's partial work |
| **D**urability | A committed change survives a crash |

:::warning
ACID does **not** mean serializable. Almost every database defaults to Read
Committed, which permits non-repeatable reads and lost updates across
statements.
:::

| Isolation level | Prevents |
| --- | --- |
| Read Committed (the usual default) | Dirty reads |
| Repeatable Read | Also non-repeatable reads |
| Serializable | Also phantoms — as if run one at a time |

## A — Atomicity

```sql
BEGIN;

UPDATE accounts SET balance = balance - 100 WHERE id = 1;
INSERT INTO audit (id, note) VALUES (1, 'debited Ada 100');
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
INSERT INTO audit (id, note) VALUES (2, 'credited Bruno 100');

ROLLBACK;

SELECT (SELECT COUNT(*) FROM audit) AS audit_rows,
       (SELECT SUM(balance) FROM accounts) AS total;
```

```output
audit_rows | total
-----------+------
0          | 800
(1 row)
```

Four statements, two tables, and after `ROLLBACK` not one trace of any of it.
Atomicity is about the **boundary**, not the count: it says there is no
observable state in the middle, so a crash can never leave the audit row
without the balance change.

This is the guarantee you almost never have to think about, because no
mainstream database offers to weaken it.

## C — Consistency

```sql
BEGIN;

UPDATE accounts SET balance = balance - 900 WHERE id = 1;

SELECT id, owner, balance FROM accounts ORDER BY id;

ROLLBACK;
```

```output
Error: CHECK constraint failed: balance >= 0

id | owner | balance
---+-------+--------
1  | Ada   | 500
2  | Bruno | 300
(2 rows)
```

The `CHECK (balance >= 0)` constraint refused the statement, so the balance
stayed at 500. Consistency means your declared rules — `CHECK`, `NOT NULL`,
`UNIQUE`, foreign keys — are never violated by a committed transaction.

Two things it does **not** mean, both of which cause real confusion:

It is not business correctness. The database enforces the rules you declared,
and a transfer that debits the wrong account satisfies every constraint while
being entirely wrong.

And it is not the C in CAP. ACID consistency is about constraints within one
database; CAP consistency is about replicas agreeing on a value. The letters
collide and the concepts do not overlap.

## I — Isolation

This is the interesting one, because it is a dial rather than a promise.

```text
level              dirty read   non-repeatable read   phantom read
-----------------  -----------  --------------------  ------------
Read Uncommitted   possible     possible              possible
Read Committed     no           possible              possible
Repeatable Read    no           no                    possible*
Serializable       no           no                    no
```

`*` PostgreSQL's Repeatable Read also prevents phantoms; the standard permits
them. This is the kind of difference that makes "we use Repeatable Read"
insufficient as a description.

The three anomalies, in the order you will meet them:

```text
DIRTY READ
  T1: UPDATE accounts SET balance = 0 WHERE id = 1   (not committed)
  T2: SELECT balance FROM accounts WHERE id = 1      -> 0
  T1: ROLLBACK
      T2 acted on a number that never existed.

NON-REPEATABLE READ
  T1: SELECT balance FROM accounts WHERE id = 1      -> 500
  T2: UPDATE accounts SET balance = 400 WHERE id = 1; COMMIT
  T1: SELECT balance FROM accounts WHERE id = 1      -> 400
      Same query, same transaction, different answer.

PHANTOM READ
  T1: SELECT COUNT(*) FROM accounts WHERE balance > 100   -> 2
  T2: INSERT INTO accounts VALUES (3, 'Chen', 900); COMMIT
  T1: SELECT COUNT(*) FROM accounts WHERE balance > 100   -> 3
      Same predicate, a new row appeared.
```

Note what separates the last two. A non-repeatable read is a **row** you
already saw changing; a phantom is a **row set** gaining a member. Locking
the rows you read prevents the first and not the second, which is why they
are different levels.

### What your database actually defaults to

```text
PostgreSQL     Read Committed
MySQL InnoDB   Repeatable Read
Oracle         Read Committed
SQL Server     Read Committed
SQLite         Serializable (one writer at a time)
```

Two surprises in that table. MySQL defaults **higher** than PostgreSQL, which
catches people migrating between them. And SQLite is fully serializable by
the simplest possible means: it does not allow two writers at once.

So the usual default is Read Committed, which permits both non-repeatable
reads and phantoms. Most applications are fine with that, and the ones that
are not tend to be about money, inventory or capacity — anything where you
read a value, decide, and then write based on the decision.

### The read-decide-write trap

```sql
SELECT balance FROM accounts WHERE id = 1;
```

```output
balance
-------
500
(1 row)
```

Read 500, decide 500 is enough, then write. Under Read Committed another
transaction can commit a withdrawal between your read and your write, and
your decision was made on a number that is no longer true.

Three fixes, in increasing order of cost:

```text
1. Make the check part of the write
     UPDATE accounts SET balance = balance - 100
     WHERE id = 1 AND balance >= 100;
     -> then check the affected-row count

2. Lock the row when you read it
     SELECT balance FROM accounts WHERE id = 1 FOR UPDATE;
     -> other transactions wait; needs a real transaction around it

3. Raise the isolation level
     SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
     -> the database detects the conflict and aborts one transaction;
        you must handle the retry
```

The first is free and fixes most instances. Reach for the others when the
decision cannot be expressed as a `WHERE` clause.

```sql
UPDATE accounts SET balance = balance - 100 WHERE id = 1 AND balance >= 100;

SELECT changes() AS applied, (SELECT balance FROM accounts WHERE id = 1) AS balance;
```

```output
applied | balance
--------+--------
1       | 400
(1 row)
```

One statement, so the read and the decision happen under the same lock. There
is no window.

## D — Durability

Once `COMMIT` returns, the change survives a crash. The mechanism is a
write-ahead log: the change is written to an append-only log and flushed
before the commit is acknowledged, so recovery can replay it even though the
data pages were never written.

Durability is also a dial, and the settings have real names:

```text
PostgreSQL  synchronous_commit = off    commit without waiting for the flush
MySQL       innodb_flush_log_at_trx_commit = 2
SQLite      PRAGMA synchronous = NORMAL

All three trade "survives a crash" for "much faster", and all three are
reasonable for data you can regenerate.
```

The distinction worth keeping clear: these settings risk losing **recently
committed transactions** in a crash. They do not risk a corrupt database or a
half-applied transaction — atomicity survives, and you lose whole
transactions off the end, not pieces of one.

Replication adds a second question. A commit acknowledged by the primary and
not yet replicated is durable until that machine is lost, which is why
synchronous replication exists and why it costs a network round trip per
commit.

## Why it works

The four letters are not four mechanisms. Atomicity, consistency and
durability all fall out of **one** idea: do not modify shared state in place.
Write the intent to a log first, keep the old version available, and then a
commit is a single durable record that flips the whole transaction from
invisible to visible.

Atomicity is then automatic — recovery replays committed transactions and
discards the rest, and there is no mechanism by which half a transaction
could be replayed. Durability is the flush of that log. Consistency is
constraint checks positioned before the commit record is written, so an
illegal state can never become the committed state.

Isolation is the odd one out, and that is precisely why it is the one that
gets compromised. The other three are properties of a transaction considered
alone, and the log gives them to you almost for free. Isolation is a property
of transactions considered **together**, so the only way to provide it is to
make them wait for each other — and waiting is the one cost a database cannot
engineer away.

That is the whole reason isolation levels exist. Serializable means the
outcome must equal *some* serial order of the transactions, which demands
either broad locking or aborting transactions that turn out to conflict. Read
Committed asks only that you never see uncommitted data, which costs almost
nothing. Everything between them is somebody trading a specific anomaly for a
specific amount of throughput, and the anomaly table above is the price list.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming ACID means serializable | Your database almost certainly defaults to Read Committed | Set the level you need |
| Confusing ACID consistency with CAP consistency | Different concepts, same word | Know which one is meant |
| Read-decide-write across statements | The classic lost update | Put the condition in the `UPDATE` |
| Assuming a failed statement rolled back the transaction | It usually rolled back only itself | Roll back explicitly |
| Trusting durability without checking flush settings | A tuned server may acknowledge commits it has not persisted | Check the configuration |
| Thinking constraints make the application correct | They enforce what you declared, not what you meant | Tests as well |

## Practice

<details><summary>Show that a constraint violation leaves the database legal, and that the transaction decides what happens next.</summary>

```sql
BEGIN;

INSERT INTO audit (id, note) VALUES (1, 'starting transfer');

UPDATE accounts SET balance = balance - 400 WHERE id = 1;
UPDATE accounts SET balance = balance - 400 WHERE id = 1;

SELECT (SELECT COUNT(*) FROM audit) AS audit_rows,
       (SELECT balance FROM accounts WHERE id = 1) AS ada,
       (SELECT SUM(balance) FROM accounts) AS total;

ROLLBACK;

SELECT (SELECT COUNT(*) FROM audit) AS audit_rows_after,
       (SELECT SUM(balance) FROM accounts) AS total_after;
```

```output
Error: CHECK constraint failed: balance >= 0

audit_rows | ada | total
-----------+-----+------
1          | 100 | 400
(1 row)

audit_rows_after | total_after
-----------------+------------
0                | 800
(1 row)
```

Three guarantees visible in one output.

**Consistency** held: the second debit would have taken Ada to -300, so it
was refused and she sits at 100. At no point was a negative balance stored.

**Atomicity** was the application's to invoke. Inside the transaction the
audit row existed and Ada was at 100 — a real, half-finished state that a
`COMMIT` would have made permanent. The `ROLLBACK` is what erased it, and
nothing in the constraint failure caused that.

**Isolation** is why no other session ever saw the 100. Those changes lived
in this transaction until it ended, and it ended by discarding them.

The lesson underneath is the one from the transactions page, restated in ACID
terms: a constraint protects the *database*, not your transaction. Only you
can decide that a failed step means the rest should be abandoned.

</details>

:::keypoints
- Atomicity, Consistency, Isolation, Durability — four separate promises.
- "ACID" says nothing about **which** isolation level you are running at.
- Read Committed is the common default, and it allows lost updates across statements.
- Put the decision inside the `UPDATE` rather than reading, deciding, then writing.
- Durability depends on the server's flush settings, which can be tuned away.
:::
