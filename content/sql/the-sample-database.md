---
title: The sample database
description: The five tables every query on this site runs against — schema, data and the awkward rows that were put there on purpose.
kind: reference
track: sql
slug: the-sample-database
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: Every SQL example on this site runs against these five tables. The data is small enough to check by eye and deliberately contains nulls, duplicates and an employee who manages themselves, so the queries meet the problems real data has.
faq:
  - question: Can I run these queries myself?
    answer: Yes. Copy the CREATE and INSERT statements below into any SQLite, PostgreSQL or MySQL client and every example on the site will work, give or take the dialect notes each page carries.
  - question: Why SQLite?
    answer: Because it needs no server, ships inside Python, and runs on this site's build machine, which is what lets every query here be executed and checked before it is published.
  - question: Why is the data so small?
    answer: So you can verify a result by reading the table. A query whose answer you cannot check by hand teaches you nothing about whether you wrote it correctly.
---

Every SQL example on this site runs against the five tables below. They are
created fresh for each example, so nothing one page does can affect another.

The data is small on purpose: twelve orders and ten employees, so you can
check any result by reading the table rather than trusting it.

## The shape

```text
customers ──< orders ──< order_items >── products
                                              
employees ──< employees        (manager_id points back at the same table)
```

## customers

```sql dataset
CREATE TABLE customers (
    id         INTEGER PRIMARY KEY,
    name       TEXT    NOT NULL,
    country    TEXT,
    signed_up  TEXT    NOT NULL
);

INSERT INTO customers (id, name, country, signed_up) VALUES
    (1, 'Ana Silva',      'Portugal',      '2024-01-15'),
    (2, 'Ravi Kumar',     'India',         '2024-02-03'),
    (3, 'Lin Wei',        'Singapore',     '2024-02-28'),
    (4, 'Sam Okafor',     'Nigeria',       '2024-03-11'),
    (5, 'Mia Johansson',  'Sweden',        '2024-05-02'),
    (6, 'Tom Becker',     NULL,            '2024-06-19'),
    (7, 'Yuki Tanaka',    'Japan',         '2024-08-07'),
    (8, 'Omar Haddad',    'Egypt',         '2024-11-23');
```

Note `Tom Becker` has no country. That null is there so every page has to deal
with the thing that actually breaks queries.

## products

```sql dataset
CREATE TABLE products (
    id        INTEGER PRIMARY KEY,
    name      TEXT    NOT NULL,
    category  TEXT    NOT NULL,
    price     REAL    NOT NULL
);

INSERT INTO products (id, name, category, price) VALUES
    (1, 'Standing desk',   'Furniture',   320.00),
    (2, 'Desk lamp',       'Furniture',    45.50),
    (3, 'Mechanical keys', 'Peripherals', 110.00),
    (4, 'Mouse',           'Peripherals',  28.00),
    (5, 'Monitor 27in',    'Displays',    240.00),
    (6, 'Monitor arm',     'Displays',     75.25);
```

## orders

```sql dataset
CREATE TABLE orders (
    id           INTEGER PRIMARY KEY,
    customer_id  INTEGER NOT NULL REFERENCES customers(id),
    ordered_on   TEXT    NOT NULL,
    status       TEXT    NOT NULL
);

INSERT INTO orders (id, customer_id, ordered_on, status) VALUES
    (101, 1, '2024-03-01', 'shipped'),
    (102, 1, '2024-04-17', 'shipped'),
    (103, 2, '2024-04-20', 'cancelled'),
    (104, 3, '2024-05-05', 'shipped'),
    (105, 3, '2024-05-06', 'pending'),
    (106, 3, '2024-07-14', 'shipped'),
    (107, 4, '2024-07-30', 'shipped'),
    (108, 5, '2024-09-02', 'pending'),
    (109, 1, '2024-09-28', 'shipped'),
    (110, 7, '2024-10-11', 'shipped'),
    (111, 7, '2024-12-01', 'cancelled'),
    (112, 2, '2024-12-15', 'shipped');
```

Customers 6 and 8 have **no orders at all**. That is what makes `LEFT JOIN`
worth teaching rather than describing.

## order_items

```sql dataset
CREATE TABLE order_items (
    order_id    INTEGER NOT NULL REFERENCES orders(id),
    product_id  INTEGER NOT NULL REFERENCES products(id),
    quantity    INTEGER NOT NULL,
    unit_price  REAL    NOT NULL,
    PRIMARY KEY (order_id, product_id)
);

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
    (101, 1, 1, 320.00),
    (101, 2, 2,  45.50),
    (102, 4, 1,  28.00),
    (103, 5, 2, 240.00),
    (104, 3, 1, 110.00),
    (104, 4, 2,  28.00),
    (105, 5, 1, 240.00),
    (106, 1, 1, 320.00),
    (106, 6, 2,  75.25),
    (107, 2, 3,  45.50),
    (108, 3, 1, 110.00),
    (109, 5, 1, 240.00),
    (109, 6, 1,  75.25),
    (110, 4, 4,  28.00),
    (111, 1, 1, 320.00),
    (112, 3, 2, 110.00),
    (112, 4, 1,  28.00);
```

`unit_price` is stored on the line, not read from `products`. That is how real
order systems work — the price a customer paid must not change when you
reprice the catalogue.

## employees

```sql dataset
CREATE TABLE employees (
    id          INTEGER PRIMARY KEY,
    name        TEXT    NOT NULL,
    department  TEXT    NOT NULL,
    manager_id  INTEGER REFERENCES employees(id),
    salary      INTEGER NOT NULL,
    hired_on    TEXT    NOT NULL
);

INSERT INTO employees (id, name, department, manager_id, salary, hired_on) VALUES
    (1,  'Dana Reed',    'Executive',  NULL, 185000, '2019-01-07'),
    (2,  'Paul Mensah',  'Sales',         1, 120000, '2020-03-16'),
    (3,  'Ines Costa',   'Sales',         2,  92000, '2021-06-01'),
    (4,  'Jon Alvarez',  'Sales',         2,  92000, '2022-02-14'),
    (5,  'Mei Chen',     'Engineering',   1, 140000, '2020-08-24'),
    (6,  'Arjun Nair',   'Engineering',   5, 115000, '2021-11-08'),
    (7,  'Sara Lindqvist','Engineering',  5, 128000, '2022-04-25'),
    (8,  'Tariq Aziz',   'Engineering',   5,  98000, '2023-09-18'),
    (9,  'Nia Mwangi',   'Support',       1,  67000, '2023-01-30'),
    (10, 'Leo Fischer',  'Support',       9,  67000, '2024-05-13');
```

Three things were put in this table on purpose:

- **Dana Reed has no manager.** A null foreign key, which is what makes a
  `LEFT JOIN` necessary when listing everyone with their manager.
- **Two pairs share a salary** — Ines and Jon at 92,000, Nia and Leo at
  67,000. Ties are what separate `RANK` from `DENSE_RANK` and from
  `ROW_NUMBER`, and a dataset without them hides the difference.
- **The table refers to itself.** `manager_id` points at `employees.id`,
  which is what a self join is for.

## Seeing it

```sql
SELECT name, country FROM customers ORDER BY id LIMIT 3;
```

```output
name       | country
-----------+----------
Ana Silva  | Portugal
Ravi Kumar | India
Lin Wei    | Singapore
(3 rows)
```

That is the output format used throughout the site: column names, a rule, the
rows, and a count. It is what a command-line SQL client prints, and every one
on this site was produced by actually running the query.

## Dialect notes

The examples run on **SQLite**, because it needs no server and can be executed
on the machine that builds this site — which is what lets every result here be
checked rather than claimed.

Nearly everything transfers unchanged to PostgreSQL and MySQL. Where it does
not, the page says so. The differences you will meet most:

| | SQLite | PostgreSQL | MySQL |
| --- | --- | --- | --- |
| Limit rows | `LIMIT 10` | `LIMIT 10` | `LIMIT 10` |
| String concat | `\|\|` | `\|\|` | `CONCAT()` |
| Dates | text, with `date()` | real `date` type | real `DATE` type |
| `FULL OUTER JOIN` | 3.39+ | yes | no — emulate with `UNION` |
| Case-sensitive `LIKE` | no, for ASCII | yes | depends on collation |

SQLite also has no strict typing by default, which is a real difference and is
covered on the data types page rather than glossed over here.
