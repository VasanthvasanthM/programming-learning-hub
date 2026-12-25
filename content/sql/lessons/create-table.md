---
title: CREATE TABLE
description: Declaring a table, column versus table constraints, IF NOT EXISTS, ALTER TABLE and its limits, and why the schema is the first place to put a rule.
kind: lesson
track: sql
block: H · Schema and keys
order: 46
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: CREATE TABLE declares a table's columns, their types and the constraints that must always hold. Every rule you put in the schema is enforced for every writer, including the ones you have not written yet.
faq:
  - question: Should a rule live in the schema or the application?
    answer: Both, but the schema is the one that cannot be bypassed. Application checks give better error messages; constraints guarantee the data is never wrong.
  - question: What is the difference between a column constraint and a table constraint?
    answer: Only where it is written. A column constraint names one column implicitly; a table constraint is listed after the columns and can span several of them.
  - question: Can I change a table after creating it?
    answer: Yes, with ALTER TABLE, though what it supports varies a lot. SQLite can add, rename and drop columns but cannot add a constraint to an existing table.
  - question: Why does my CREATE TABLE fail saying the table exists?
    answer: Because it does. Use CREATE TABLE IF NOT EXISTS in scripts that may run more than once, or drop the table first in a development database.
---

A table declaration is the one place a rule is enforced for **every** writer:
your application, the next application, a migration, a colleague with a
console. Everything else is a convention somebody can forget.

```sql standalone
CREATE TABLE employees (
    id         INTEGER PRIMARY KEY,
    email      TEXT    NOT NULL UNIQUE,
    full_name  TEXT    NOT NULL,
    department TEXT    NOT NULL DEFAULT 'Unassigned',
    salary     INTEGER NOT NULL CHECK (salary > 0),
    manager_id INTEGER REFERENCES employees(id),
    hired_on   TEXT    NOT NULL
);

INSERT INTO employees (id, email, full_name, department, salary, hired_on) VALUES
    (1, 'ada@example.com',   'Ada Okoye',  'Engineering', 140000, '2024-02-01'),
    (2, 'bruno@example.com', 'Bruno Sato', 'Engineering', 118000, '2025-06-15');

SELECT id, email, full_name, department, salary, manager_id FROM employees ORDER BY id;
```

```output
id | email             | full_name  | department  | salary | manager_id
---+-------------------+------------+-------------+--------+-----------
1  | ada@example.com   | Ada Okoye  | Engineering | 140000 | NULL
2  | bruno@example.com | Bruno Sato | Engineering | 118000 | NULL
(2 rows)
```

Seven columns and six separate promises in them. Worth reading one at a time,
because each one is doing a job.

```text
id         INTEGER PRIMARY KEY     unique, not null, the row's identity
email      TEXT NOT NULL UNIQUE    required, and no two rows share one
full_name  TEXT NOT NULL           required
department TEXT NOT NULL DEFAULT   required, but supplied if you omit it
salary     INTEGER CHECK (> 0)     required, and a value that makes sense
manager_id INTEGER REFERENCES ...  optional, but must name a real employee
hired_on   TEXT NOT NULL           required
```

Note `manager_id` references the same table it is in. A self-reference is
ordinary and is how hierarchies are stored.

:::syntax
```sql
CREATE TABLE name (
    id        INTEGER PRIMARY KEY,
    col       TEXT    NOT NULL,
    amount    INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
    parent_id INTEGER REFERENCES parent(id)
);
```
:::

| Constraint | Says |
| --- | --- |
| `PRIMARY KEY` | This identifies the row |
| `NOT NULL` | A value is always required |
| `DEFAULT` | Fills an **omitted** column — not an explicit `NULL` |
| `CHECK` | A rule the data must satisfy |
| `REFERENCES` | This points at another table's key |
| `UNIQUE` | No two rows share this |

## Column constraints and table constraints

The same rule can be written in two places. These are identical:

```sql standalone
CREATE TABLE a (
    id    INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE
);

CREATE TABLE b (
    id    INTEGER,
    email TEXT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (email)
);

SELECT 'both accepted' AS result;
```

```output
result
-------------
both accepted
(1 row)
```

The difference appears the moment a rule spans more than one column, which a
column constraint cannot express:

```sql standalone
CREATE TABLE enrolments (
    student_id INTEGER NOT NULL,
    course_id  INTEGER NOT NULL,
    grade      TEXT,
    PRIMARY KEY (student_id, course_id),
    CHECK (grade IS NULL OR grade IN ('A', 'B', 'C', 'D', 'F'))
);

INSERT INTO enrolments (student_id, course_id, grade) VALUES
    (1, 10, 'A'),
    (1, 11, NULL),
    (2, 10, 'B');

SELECT student_id, course_id, grade FROM enrolments ORDER BY student_id, course_id;
```

```output
student_id | course_id | grade
-----------+-----------+------
1          | 10        | A
1          | 11        | NULL
2          | 10        | B
(3 rows)
```

`PRIMARY KEY (student_id, course_id)` says a student enrols in a course at
most once — a rule about a **pair**, which has no home on either column
alone.

```sql standalone
CREATE TABLE enrolments (
    student_id INTEGER NOT NULL,
    course_id  INTEGER NOT NULL,
    PRIMARY KEY (student_id, course_id)
);

INSERT INTO enrolments (student_id, course_id) VALUES (1, 10);
INSERT INTO enrolments (student_id, course_id) VALUES (1, 10);
```

```output
Error: UNIQUE constraint failed: enrolments.student_id, enrolments.course_id
```

The duplicate pair was refused. Nothing in the application had to remember
the rule.

## CHECK across columns

```sql standalone
CREATE TABLE bookings (
    id       INTEGER PRIMARY KEY,
    room     TEXT NOT NULL,
    starts_on TEXT NOT NULL,
    ends_on   TEXT NOT NULL,
    CHECK (ends_on > starts_on)
);

INSERT INTO bookings (id, room, starts_on, ends_on)
VALUES (1, 'Oak', '2026-03-01', '2026-03-04');

INSERT INTO bookings (id, room, starts_on, ends_on)
VALUES (2, 'Oak', '2026-03-10', '2026-03-02');

SELECT id, room, starts_on, ends_on FROM bookings ORDER BY id;
```

```output
Error: CHECK constraint failed: ends_on > starts_on

id | room | starts_on  | ends_on
---+------+------------+-----------
1  | Oak  | 2026-03-01 | 2026-03-04
(1 row)
```

A booking that ends before it starts is now impossible to store. That class
of bug — the reversed date range — is otherwise caught by whichever report
notices a negative duration, months later.

`CHECK` cannot reference another table or use a subquery, so it covers rules
inside one row. Anything wider needs a foreign key or a trigger.

## NOT NULL and DEFAULT are different

```sql standalone
CREATE TABLE settings (
    id       INTEGER PRIMARY KEY,
    theme    TEXT NOT NULL DEFAULT 'light',
    nickname TEXT,
    locale   TEXT NOT NULL
);

INSERT INTO settings (id, locale) VALUES (1, 'en-GB');

SELECT id, theme, nickname, locale FROM settings;
```

```output
id | theme | nickname | locale
---+-------+----------+-------
1  | light | NULL     | en-GB
(1 row)
```

`theme` was omitted and got its default. `nickname` was omitted and is null,
because a nullable column with no default is null. `locale` had to be
supplied.

```sql standalone
CREATE TABLE settings (
    id    INTEGER PRIMARY KEY,
    theme TEXT NOT NULL DEFAULT 'light'
);

INSERT INTO settings (id, theme) VALUES (1, NULL);
```

```output
Error: NOT NULL constraint failed: settings.theme
```

Explicitly passing `NULL` is not the same as omitting the column. The default
only applies when the column is absent from the statement — the most common
reason a `DEFAULT` appears not to work.

## IF NOT EXISTS

```sql standalone
CREATE TABLE audit (id INTEGER PRIMARY KEY, note TEXT NOT NULL);
CREATE TABLE audit (id INTEGER PRIMARY KEY, note TEXT NOT NULL);
```

```output
Error: table audit already exists
```

```sql standalone
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, note TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, note TEXT NOT NULL);

INSERT INTO audit (id, note) VALUES (1, 'ran twice, created once');

SELECT id, note FROM audit;
```

```output
id | note
---+------------------------
1  | ran twice, created once
(1 row)
```

`IF NOT EXISTS` makes the script re-runnable. Be aware of what it does not
do: if the table exists with a **different** shape, it is left alone and no
error is raised. That makes it right for idempotent setup scripts and wrong
as a migration tool, because it will happily do nothing when your schema has
drifted.

## ALTER TABLE

```sql standalone
CREATE TABLE products (
    id    INTEGER PRIMARY KEY,
    name  TEXT NOT NULL,
    price REAL NOT NULL
);

INSERT INTO products (id, name, price) VALUES (1, 'Desk lamp', 24.5);

ALTER TABLE products ADD COLUMN category TEXT NOT NULL DEFAULT 'General';
ALTER TABLE products RENAME COLUMN price TO unit_price;

SELECT id, name, unit_price, category FROM products;
```

```output
id | name      | unit_price | category
---+-----------+------------+---------
1  | Desk lamp | 24.5       | General
(1 row)
```

Both worked, and note the `DEFAULT` on the added column: adding a `NOT NULL`
column to a table with rows in it requires one, because the existing rows
need a value.

```sql standalone
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL);

INSERT INTO products (id, name) VALUES (1, 'Desk lamp');

ALTER TABLE products ADD COLUMN sku TEXT NOT NULL;
```

```output
Error: Cannot add a NOT NULL column with default value NULL
```

Without a default there is nothing to put in the existing row, and the
statement is refused.

What `ALTER TABLE` supports differs more than any other part of SQL:

```text
                        SQLite   PostgreSQL   MySQL
ADD COLUMN                yes       yes        yes
DROP COLUMN            3.35+        yes        yes
RENAME COLUMN          3.25+        yes        yes
RENAME TABLE              yes       yes        yes
ALTER COLUMN TYPE          no       yes        yes
ADD CONSTRAINT             no       yes        yes
DROP CONSTRAINT            no       yes        yes
```

SQLite's gaps are the ones to plan around. You cannot add a constraint to an
existing table, so the documented procedure is to create a new table with the
constraint, copy the rows across, drop the old one and rename — which is
exactly what a migration tool does for you.

That limitation is a decent argument for declaring constraints at creation
time even when you are not sure you need them yet.

## Why it works

A table declaration is not a description of the data. It is a **predicate**:
a statement about which rows are permitted to exist, which the database
promises to evaluate on every write forever.

That framing explains the division of labour people argue about. Application
validation runs where you can produce a good error message, and it runs only
where you remembered to call it. A constraint runs in the one place every
write must pass through — so it cannot be bypassed by a second service, a
migration, a bulk import, or someone with a console at 3am.

It also explains why constraints are cheap. The database is already visiting
the row to write it and already maintaining an index for `UNIQUE` and
`PRIMARY KEY`, so checking is nearly free. A separate validation query costs
a round trip and is wrong under concurrency anyway, because something can
change between the check and the write.

The reason to declare rules early is that data outlives decisions. Add a
constraint on day one and it is one line. Add it after a year and you first
have to find and repair every row that violates it — and on a table of any
size, that discovery is the expensive part.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Everything nullable | `NULL` means "not supplied", "not applicable" and "unknown" at once | `NOT NULL` wherever a value is always required |
| Expecting `DEFAULT` to replace an explicit `NULL` | It only fills an omitted column | Omit the column, or use `COALESCE` |
| `IF NOT EXISTS` as a migration | Silently does nothing when the shape has drifted | A real migration tool |
| No `CHECK` on an obvious range | Negative prices become a data problem instead of a schema one | Add the `CHECK` |
| Assuming `ALTER TABLE` works as in your other database | It very often cannot | Check your engine's limits first |
| `TEXT` for everything | Defeats range queries and sorting | Pick the real type |

## Practice

<details><summary>Design a table for order line items that cannot hold nonsense.</summary>

```sql standalone
CREATE TABLE orders (
    id     INTEGER PRIMARY KEY,
    placed_on TEXT NOT NULL
);

CREATE TABLE products (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE order_items (
    order_id   INTEGER NOT NULL REFERENCES orders(id)   ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity   INTEGER NOT NULL CHECK (quantity > 0),
    unit_price REAL    NOT NULL CHECK (unit_price >= 0),
    discount   REAL    NOT NULL DEFAULT 0 CHECK (discount >= 0 AND discount <= 1),
    PRIMARY KEY (order_id, product_id)
);

INSERT INTO orders   (id, placed_on) VALUES (1, '2026-12-01');
INSERT INTO products (id, name)      VALUES (1, 'Desk lamp'), (2, 'Mouse');

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
    (1, 1, 2, 24.50),
    (1, 2, 1, 18.00);

SELECT order_id, product_id, quantity, unit_price, discount FROM order_items
ORDER BY product_id;
```

```output
order_id | product_id | quantity | unit_price | discount
---------+------------+----------+------------+---------
1        | 1          | 2        | 24.5       | 0.0
1        | 2          | 1        | 18.0       | 0.0
(2 rows)
```

Now the things it refuses:

```sql standalone
CREATE TABLE orders   (id INTEGER PRIMARY KEY);
CREATE TABLE products (id INTEGER PRIMARY KEY);
CREATE TABLE order_items (
    order_id   INTEGER NOT NULL REFERENCES orders(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity   INTEGER NOT NULL CHECK (quantity > 0),
    unit_price REAL    NOT NULL CHECK (unit_price >= 0),
    discount   REAL    NOT NULL DEFAULT 0 CHECK (discount >= 0 AND discount <= 1),
    PRIMARY KEY (order_id, product_id)
);

INSERT INTO orders   (id) VALUES (1);
INSERT INTO products (id) VALUES (1);

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 1, 0, 10);

INSERT INTO order_items (order_id, product_id, quantity, unit_price, discount)
VALUES (1, 1, 1, 10, 1.5);

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 99, 1, 10);

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 1, 1, 10);
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 1, 2, 10);

SELECT COUNT(*) AS rows_that_got_in FROM order_items;
```

```output
Error: CHECK constraint failed: quantity > 0

Error: CHECK constraint failed: discount >= 0 AND discount <= 1

Error: FOREIGN KEY constraint failed

Error: UNIQUE constraint failed: order_items.order_id, order_items.product_id

rows_that_got_in
----------------
1
(1 row)
```

Five attempts, four rejections, one row. A quantity of zero, a discount above
100%, a product that does not exist, and the same product twice on one order
are all unrepresentable — not discouraged, not validated elsewhere, but
impossible to store.

The composite primary key is doing double duty: it identifies the row and it
is the rule that a product appears at most once per order. That is worth
noticing, because it is the usual shape for a join table.

</details>

:::keypoints
- Constraints are the cheapest documentation and the only enforcement that cannot be bypassed.
- `NOT NULL` wherever a value is always required — nullable-by-default pushes work into every query.
- `DEFAULT` fills an omitted column, not an explicit `NULL`.
- A `CHECK` turns a class of data bug into an impossible state.
- `ALTER TABLE` support varies enormously, so get the shape right early.
:::
