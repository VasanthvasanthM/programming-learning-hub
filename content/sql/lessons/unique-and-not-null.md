---
title: UNIQUE and NOT NULL
description: Why NULL defeats a unique constraint, partial and functional unique indexes, case-insensitive uniqueness, and the soft-delete problem that breaks reuse.
kind: lesson
track: sql
block: H · Schema and keys
order: 50
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: NOT NULL requires a value; UNIQUE requires that no two rows share one. The catch is that NULL is not equal to NULL, so a nullable unique column accepts any number of nulls.
faq:
  - question: Why does my UNIQUE column allow several NULLs?
    answer: Because NULL = NULL is unknown, not true, so two nulls do not count as duplicates. Add NOT NULL if a value is required.
  - question: How do I make uniqueness case-insensitive?
    answer: Index a normalised expression — UNIQUE on lower(email), or a COLLATE NOCASE column in SQLite. Do not rely on the default collation.
  - question: How do I allow a soft-deleted email address to be reused?
    answer: A partial unique index covering only live rows — UNIQUE ... WHERE deleted_at IS NULL. A plain UNIQUE blocks reuse forever.
  - question: Is UNIQUE an index?
    answer: In practice yes. Every database implements a unique constraint with a unique index, so it costs an index and can be used by queries like one.
---

Two constraints that look simple and interact in a way that catches
everybody.

```sql standalone
CREATE TABLE users (
    id    INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name  TEXT NOT NULL
) STRICT;

INSERT INTO users (id, email, name) VALUES (1, 'ada@example.com', 'Ada');

INSERT INTO users (id, email, name) VALUES (2, 'ada@example.com', 'Impostor');

INSERT INTO users (id, email, name) VALUES (3, NULL, 'No email');

SELECT COUNT(*) AS users FROM users;
```

```output
Error: UNIQUE constraint failed: users.email

Error: NOT NULL constraint failed: users.email

users
-----
1
(1 row)
```

Both rejections, both expected. Now remove the `NOT NULL`:

```sql standalone
CREATE TABLE users (
    id    INTEGER PRIMARY KEY,
    email TEXT UNIQUE,
    name  TEXT NOT NULL
) STRICT;

INSERT INTO users (id, email, name) VALUES
    (1, 'ada@example.com', 'Ada'),
    (2, NULL, 'Bruno'),
    (3, NULL, 'Chen'),
    (4, NULL, 'Dalia');

SELECT id, email, name FROM users ORDER BY id;
```

```output
id | email           | name
---+-----------------+------
1  | ada@example.com | Ada
2  | NULL            | Bruno
3  | NULL            | Chen
4  | NULL            | Dalia
(4 rows)
```

Three nulls in a `UNIQUE` column. `NULL = NULL` is **unknown**, not true, so
two nulls are never "the same value" and never conflict.

This is the single most common surprise in this part of SQL, and it is
consistent with everything else `NULL` does — but it means a nullable unique
column enforces much less than it looks like it does.

```text
UNIQUE alone              at most one of each value, plus any number of nulls
UNIQUE + NOT NULL         at most one of each value, and a value is required
PRIMARY KEY               the same as UNIQUE + NOT NULL, and only one per table
```

A caveat worth knowing: SQL Server is the exception and allows only **one**
null in a unique index, which is non-standard and surprises people the other
way round.

| Constraint | Allows nulls | Duplicate nulls |
| --- | --- | --- |
| `PRIMARY KEY` | No | — |
| `UNIQUE` | **Yes** | **Any number** (except SQL Server, which allows one) |
| `UNIQUE` + `NOT NULL` | No | — |

:::warning
A nullable `UNIQUE` column does not allow "one null" — it allows unlimited
nulls, because no null equals another. And in a **composite** `UNIQUE`, a single
null in the tuple switches the rule off for that row.
:::

:::tip
"One default per group" and "unique among non-deleted rows" are both partial
unique indexes, not triggers.
:::

## When nulls in a unique column are correct

```sql standalone
CREATE TABLE employees (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    badge_number TEXT UNIQUE
) STRICT;

INSERT INTO employees (id, name, badge_number) VALUES
    (1, 'Ada',   'B-001'),
    (2, 'Bruno', 'B-002'),
    (3, 'Chen',  NULL),
    (4, 'Dalia', NULL);

SELECT id, name, badge_number FROM employees ORDER BY id;
```

```output
id | name  | badge_number
---+-------+-------------
1  | Ada   | B-001
2  | Bruno | B-002
3  | Chen  | NULL
4  | Dalia | NULL
(4 rows)
```

Not everybody has a badge. The rule being expressed is "no two people share a
badge number", not "everybody has one", and nullable-`UNIQUE` expresses
exactly that.

The question to ask is always the same: **is the absence of a value
meaningful?** If yes, nullable. If no, `NOT NULL`.

## Composite uniqueness

```sql standalone
CREATE TABLE memberships (
    id      INTEGER PRIMARY KEY,
    team_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role    TEXT    NOT NULL,
    UNIQUE (team_id, user_id)
) STRICT;

INSERT INTO memberships (id, team_id, user_id, role) VALUES
    (1, 1, 100, 'admin'),
    (2, 1, 101, 'member'),
    (3, 2, 100, 'member');

INSERT INTO memberships (id, team_id, user_id, role) VALUES (4, 1, 100, 'member');

SELECT id, team_id, user_id, role FROM memberships ORDER BY id;
```

```output
Error: UNIQUE constraint failed: memberships.team_id, memberships.user_id

id | team_id | user_id | role
---+---------+---------+-------
1  | 1       | 100     | admin
2  | 1       | 101     | member
3  | 2       | 100     | member
(3 rows)
```

User 100 is in both teams, which is fine, and cannot be in team 1 twice. The
constraint is about the **combination** — neither column alone is unique and
neither should be.

Note that nulls defeat composite uniqueness too, and more sneakily, because
only one column has to be null for the pair to stop conflicting:

```sql standalone
CREATE TABLE memberships (
    id      INTEGER PRIMARY KEY,
    team_id INTEGER,
    user_id INTEGER,
    UNIQUE (team_id, user_id)
) STRICT;

INSERT INTO memberships (id, team_id, user_id) VALUES
    (1, 1, NULL),
    (2, 1, NULL),
    (3, 1, NULL);

SELECT COUNT(*) AS rows_stored FROM memberships;
```

```output
rows_stored
-----------
3
(1 row)
```

Three identical-looking pairs, all accepted. If a combination must be unique,
every column in it almost always wants `NOT NULL`.

## Case-insensitive uniqueness

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE) STRICT;

INSERT INTO users (id, email) VALUES (1, 'ada@example.com');
INSERT INTO users (id, email) VALUES (2, 'Ada@Example.com');

SELECT id, email FROM users ORDER BY id;
```

```output
id | email
---+----------------
1  | ada@example.com
2  | Ada@Example.com
(2 rows)
```

Two accounts, one mailbox. Uniqueness is defined by the column's
**collation**, and the default compares byte by byte — so case matters unless
you say otherwise.

Two ways to fix it. A unique index on a normalised expression, which is
portable:

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL) STRICT;
CREATE UNIQUE INDEX idx_users_email_lower ON users(lower(email));

INSERT INTO users (id, email) VALUES (1, 'ada@example.com');
INSERT INTO users (id, email) VALUES (2, 'Ada@Example.com');

SELECT id, email FROM users;
```

```output
Error: UNIQUE constraint failed: index 'idx_users_email_lower'

id | email
---+----------------
1  | ada@example.com
(1 row)
```

Or a case-insensitive collation on the column, which SQLite spells
`COLLATE NOCASE`:

```sql standalone
CREATE TABLE users (
    id    INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE
) STRICT;

INSERT INTO users (id, email) VALUES (1, 'ada@example.com');
INSERT INTO users (id, email) VALUES (2, 'Ada@Example.com');

SELECT id, email FROM users;
```

```output
Error: UNIQUE constraint failed: users.email

id | email
---+----------------
1  | ada@example.com
(1 row)
```

```text
SQLite       COLLATE NOCASE        (ASCII only — does not fold accents)
PostgreSQL   CITEXT, or UNIQUE (lower(email))
MySQL        default collations are already case-insensitive
SQL Server   default collations are already case-insensitive
```

MySQL and SQL Server defaulting to case-insensitive is worth holding on to:
the same schema enforces different rules on different engines, and a
migration from MySQL to PostgreSQL can admit duplicates that the old database
rejected.

The expression-index approach is the more honest one anyway, because
normalising on the way in is a decision you can see in the schema.

## Partial unique indexes — the soft-delete problem

```sql standalone
CREATE TABLE accounts (
    id         INTEGER PRIMARY KEY,
    email      TEXT NOT NULL UNIQUE,
    deleted_at TEXT
) STRICT;

INSERT INTO accounts (id, email) VALUES (1, 'ada@example.com');

UPDATE accounts SET deleted_at = '2026-06-01' WHERE id = 1;

INSERT INTO accounts (id, email) VALUES (2, 'ada@example.com');

SELECT id, email, deleted_at FROM accounts;
```

```output
Error: UNIQUE constraint failed: accounts.email

id | email           | deleted_at
---+-----------------+-----------
1  | ada@example.com | 2026-06-01
(1 row)
```

Ada closed her account and cannot open a new one, because the deleted row
still occupies her email address. A plain `UNIQUE` has no idea that
`deleted_at` means anything.

```sql standalone
CREATE TABLE accounts (
    id         INTEGER PRIMARY KEY,
    email      TEXT NOT NULL,
    deleted_at TEXT
) STRICT;

CREATE UNIQUE INDEX idx_accounts_live_email
    ON accounts(email) WHERE deleted_at IS NULL;

INSERT INTO accounts (id, email) VALUES (1, 'ada@example.com');
UPDATE accounts SET deleted_at = '2026-06-01' WHERE id = 1;

INSERT INTO accounts (id, email) VALUES (2, 'ada@example.com');

SELECT id, email, deleted_at FROM accounts ORDER BY id;
```

```output
id | email           | deleted_at
---+-----------------+-----------
1  | ada@example.com | 2026-06-01
2  | ada@example.com | NULL
(2 rows)
```

The index covers only live rows, so the old address is free. And the rule
still holds where it matters:

```sql standalone
CREATE TABLE accounts (
    id         INTEGER PRIMARY KEY,
    email      TEXT NOT NULL,
    deleted_at TEXT
) STRICT;

CREATE UNIQUE INDEX idx_accounts_live_email
    ON accounts(email) WHERE deleted_at IS NULL;

INSERT INTO accounts (id, email) VALUES (1, 'ada@example.com');
INSERT INTO accounts (id, email) VALUES (2, 'ada@example.com');

SELECT COUNT(*) AS live_accounts FROM accounts;
```

```output
Error: UNIQUE constraint failed: accounts.email

live_accounts
-------------
1
(1 row)
```

Two live rows with the same address are still refused. Partial indexes exist
in SQLite, PostgreSQL and (as filtered indexes) SQL Server; MySQL has no
equivalent, and the usual workaround there is a generated column that is
`NULL` for deleted rows.

## One live row per group

The same tool solves a problem that otherwise needs a trigger: "each user has
exactly one default address".

```sql standalone
CREATE TABLE addresses (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    line1      TEXT    NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1))
) STRICT;

CREATE UNIQUE INDEX idx_one_default_per_user
    ON addresses(user_id) WHERE is_default = 1;

INSERT INTO addresses (id, user_id, line1, is_default) VALUES
    (1, 10, '1 Oak Road',   1),
    (2, 10, '2 Elm Street', 0),
    (3, 11, '3 Ash Lane',   1);

INSERT INTO addresses (id, user_id, line1, is_default) VALUES (4, 10, '4 Birch Way', 1);

SELECT id, user_id, line1, is_default FROM addresses ORDER BY id;
```

```output
Error: UNIQUE constraint failed: addresses.user_id

id | user_id | line1        | is_default
---+---------+--------------+-----------
1  | 10      | 1 Oak Road   | 1
2  | 10      | 2 Elm Street | 0
3  | 11      | 3 Ash Lane   | 1
(3 rows)
```

Any number of addresses per user, at most one of them default. Expressing
that without a partial index means a trigger or an application invariant, and
both can be bypassed.

## Why it works

`UNIQUE` is enforced by an index, and that single fact explains all of its
behaviour.

An insert walks the index to the leaf where the key belongs. If a matching
key is already there, that is the conflict — a physical collision, detected
by the same descent that was going to write the entry anyway, which is why
uniqueness costs nearly nothing beyond the index itself.

Null behaviour follows from the same place. The index stores keys and
compares them with the SQL comparison rules, in which `NULL = NULL` evaluates
to unknown rather than true. Two null entries therefore never collide: the
index has no basis on which to call them the same key. Nothing is special-
cased, which is why SQL Server's "only one null" behaviour is the odd one
out.

A **partial** index follows too. If the index only contains rows matching a
predicate, then rows outside the predicate have no entries, and entries that
do not exist cannot collide. That is why `WHERE deleted_at IS NULL` turns a
global rule into a rule about live rows — not by adding an exception, but by
reducing what the index knows about.

And case sensitivity is the comparison function. A collation is just the rule
for deciding whether two keys are equal; change the rule and you change what
counts as a duplicate. Indexing `lower(email)` does the same thing by
changing the key instead of the comparison, which is why it works
identically on every engine.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting a nullable `UNIQUE` to allow one null | It allows any number — except on SQL Server | Add `NOT NULL` |
| Composite `UNIQUE` over nullable columns | One null in the tuple and the rule stops applying | `NOT NULL` on every part |
| Assuming uniqueness is case-insensitive | It depends on the collation, and defaults differ by engine | Declare the collation |
| A plain `UNIQUE` on a soft-deleted column | The value can never be reused | A partial unique index |
| A trigger for "one default per group" | Racy and verbose | A partial unique index |
| `NOT NULL` on everything reflexively | A sentinel value becomes the bug | Where absence is meaningful, nullable is correct |

## Practice

<details><summary>Let users change their username, keep the old ones reserved, and guarantee a single active one.</summary>

```sql standalone
CREATE TABLE users (
    id INTEGER PRIMARY KEY
) STRICT;

CREATE TABLE usernames (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    handle     TEXT    NOT NULL,
    claimed_on TEXT    NOT NULL,
    released_on TEXT
) STRICT;

-- A handle can be held by one account at a time ...
CREATE UNIQUE INDEX idx_handle_live
    ON usernames(lower(handle)) WHERE released_on IS NULL;

-- ... and an account has at most one active handle.
CREATE UNIQUE INDEX idx_one_active_handle_per_user
    ON usernames(user_id) WHERE released_on IS NULL;

INSERT INTO users (id) VALUES (1), (2);

INSERT INTO usernames (id, user_id, handle, claimed_on) VALUES (1, 1, 'ada', '2026-01-01');

-- Ada renames: release the old handle in the same breath as claiming the new.
UPDATE usernames SET released_on = '2026-06-01' WHERE id = 1;
INSERT INTO usernames (id, user_id, handle, claimed_on) VALUES (2, 1, 'ada-okoye', '2026-06-01');

SELECT id, user_id, handle, claimed_on, released_on FROM usernames ORDER BY id;
```

```output
id | user_id | handle    | claimed_on | released_on
---+---------+-----------+------------+------------
1  | 1       | ada       | 2026-01-01 | 2026-06-01
2  | 1       | ada-okoye | 2026-06-01 | NULL
(2 rows)
```

Both rows survive — the history is the point — and exactly one of them is
active.

Now everything it refuses:

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY) STRICT;
CREATE TABLE usernames (
    id          INTEGER PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    handle      TEXT    NOT NULL,
    claimed_on  TEXT    NOT NULL,
    released_on TEXT
) STRICT;

CREATE UNIQUE INDEX idx_handle_live
    ON usernames(lower(handle)) WHERE released_on IS NULL;
CREATE UNIQUE INDEX idx_one_active_handle_per_user
    ON usernames(user_id) WHERE released_on IS NULL;

INSERT INTO users (id) VALUES (1), (2);
INSERT INTO usernames (id, user_id, handle, claimed_on) VALUES (1, 1, 'ada', '2026-01-01');

-- Someone else takes the live handle.
INSERT INTO usernames (id, user_id, handle, claimed_on) VALUES (2, 2, 'ada', '2026-02-01');

-- The same handle in different case.
INSERT INTO usernames (id, user_id, handle, claimed_on) VALUES (3, 2, 'ADA', '2026-02-01');

-- Ada claims a second active handle without releasing the first.
INSERT INTO usernames (id, user_id, handle, claimed_on) VALUES (4, 1, 'ada2', '2026-02-01');

SELECT COUNT(*) AS rows_stored FROM usernames;
```

```output
Error: UNIQUE constraint failed: index 'idx_handle_live'

Error: UNIQUE constraint failed: index 'idx_handle_live'

Error: UNIQUE constraint failed: usernames.user_id

rows_stored
-----------
1
(1 row)
```

Three rejections, one row. And the reuse case still works:

```sql standalone
CREATE TABLE users (id INTEGER PRIMARY KEY) STRICT;
CREATE TABLE usernames (
    id          INTEGER PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    handle      TEXT    NOT NULL,
    claimed_on  TEXT    NOT NULL,
    released_on TEXT
) STRICT;

CREATE UNIQUE INDEX idx_handle_live
    ON usernames(lower(handle)) WHERE released_on IS NULL;
CREATE UNIQUE INDEX idx_one_active_handle_per_user
    ON usernames(user_id) WHERE released_on IS NULL;

INSERT INTO users (id) VALUES (1), (2);
INSERT INTO usernames (id, user_id, handle, claimed_on, released_on)
VALUES (1, 1, 'ada', '2026-01-01', '2026-06-01');

INSERT INTO usernames (id, user_id, handle, claimed_on) VALUES (2, 2, 'ada', '2026-07-01');

SELECT id, user_id, handle, released_on FROM usernames ORDER BY id;
```

```output
id | user_id | handle | released_on
---+---------+--------+------------
1  | 1       | ada    | 2026-06-01
2  | 2       | ada    | NULL
(2 rows)
```

A released handle is claimable by someone else, and the record of who held it
before is still there. Two partial indexes and one nullable timestamp carry
rules that are otherwise spread across application code, a background job and
a hopeful comment.

</details>

:::keypoints
- `UNIQUE` permits unlimited nulls, because no null is equal to another.
- A composite `UNIQUE` stops applying to any row with a null in the tuple.
- `UNIQUE` + `NOT NULL` is what people usually mean by "unique".
- Case sensitivity comes from the collation, and the default varies by engine.
- Partial unique indexes express "unique among active rows" declaratively.
:::
