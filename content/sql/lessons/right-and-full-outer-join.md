---
title: RIGHT JOIN and FULL OUTER JOIN
description: The mirror of a left join, the one that keeps both sides, which databases support them, and how to emulate a full outer join with UNION.
kind: lesson
track: sql
block: D · Joins
order: 22
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A RIGHT JOIN preserves the right table and a FULL OUTER JOIN preserves both. Neither adds anything a LEFT JOIN cannot do by swapping the tables — which is why most codebases use LEFT exclusively.
faq:
  - question: Should I use RIGHT JOIN?
    answer: Rarely. Swapping the tables and using LEFT is the same result and easier to read, because the preserved table is the one you listed first.
  - question: Does SQLite support them?
    answer: Since version 3.39, yes, both. Before that only LEFT JOIN existed, which is why older SQLite advice says otherwise.
  - question: Does MySQL support FULL OUTER JOIN?
    answer: No. Emulate it with a LEFT JOIN unioned to a RIGHT JOIN, which is shown on this page.
  - question: When is a FULL OUTER JOIN genuinely useful?
    answer: Reconciling two sources that should agree — comparing a ledger to a bank statement, or two systems' views of the same records, where you need the rows missing from either side.
---

```sql setup
CREATE TABLE ledger (ref TEXT NOT NULL, amount INTEGER NOT NULL);
CREATE TABLE bank   (ref TEXT NOT NULL, amount INTEGER NOT NULL);
INSERT INTO ledger (ref, amount) VALUES ('A1', 100), ('A2', 250), ('A3', 75);
INSERT INTO bank   (ref, amount) VALUES ('A2', 250), ('A3', 70), ('A4', 500);
```

Two tables that should agree and do not. `A1` is in the ledger only, `A4` in
the bank only, and `A3` disagrees on the amount.

| Join | Keeps |
| --- | --- |
| `LEFT JOIN` | Every row of the **left** table |
| `RIGHT JOIN` | Every row of the **right** table |
| `FULL OUTER JOIN` | Every row of **both** |

:::tip
`RIGHT JOIN` is `LEFT JOIN` with the tables swapped. Swap them and use `LEFT` —
every reader finds it easier.
:::

| Database | `FULL OUTER JOIN` |
| --- | --- |
| PostgreSQL, SQL Server, Oracle, SQLite 3.39+ | Supported |
| MySQL | **Not supported** — emulate with `UNION` |

## RIGHT JOIN is LEFT JOIN backwards

```sql
SELECT l.ref AS ledger_ref, l.amount AS ledger_amount, b.ref AS bank_ref, b.amount AS bank_amount
FROM ledger AS l
RIGHT JOIN bank AS b ON b.ref = l.ref
ORDER BY b.ref;
```

```output
ledger_ref | ledger_amount | bank_ref | bank_amount
-----------+---------------+----------+------------
A2         | 250           | A2       | 250
A3         | 75            | A3       | 70
NULL       | NULL          | A4       | 500
(3 rows)
```

Every **bank** row survives; the ledger side is null where nothing matched.

The same result with the tables swapped and `LEFT`:

```sql
SELECT l.ref AS ledger_ref, l.amount AS ledger_amount, b.ref AS bank_ref, b.amount AS bank_amount
FROM bank AS b
LEFT JOIN ledger AS l ON l.ref = b.ref
ORDER BY b.ref;
```

```output
ledger_ref | ledger_amount | bank_ref | bank_amount
-----------+---------------+----------+------------
A2         | 250           | A2       | 250
A3         | 75            | A3       | 70
NULL       | NULL          | A4       | 500
(3 rows)
```

Identical rows. That is the whole argument against `RIGHT JOIN`: it never
does anything a `LEFT JOIN` cannot, and it reads worse, because the preserved
table is the one mentioned **second**.

In a three-table query that becomes genuinely confusing — a `RIGHT JOIN` in
the middle of a chain preserves a table you have already joined past. Most
style guides say use `LEFT` exclusively, and most codebases do.

## FULL OUTER JOIN keeps everything

```sql
SELECT
    COALESCE(l.ref, b.ref) AS ref,
    l.amount AS ledger_amount,
    b.amount AS bank_amount
FROM ledger AS l
FULL OUTER JOIN bank AS b ON b.ref = l.ref
ORDER BY ref;
```

```output
ref | ledger_amount | bank_amount
----+---------------+------------
A1  | 100           | NULL
A2  | 250           | 250
A3  | 75            | 70
A4  | NULL          | 500
(4 rows)
```

Four rows from two three-row tables: the two that match, plus the one each
side has alone.

`COALESCE(l.ref, b.ref)` is doing real work there. In the `A1` row `b.ref` is
null and in the `A4` row `l.ref` is null, so neither column alone can label
every row.

## The reconciliation it is for

```sql
SELECT
    COALESCE(l.ref, b.ref) AS ref,
    l.amount AS ledger,
    b.amount AS bank,
    CASE
        WHEN l.ref IS NULL           THEN 'missing from ledger'
        WHEN b.ref IS NULL           THEN 'missing from bank'
        WHEN l.amount <> b.amount    THEN 'amounts differ'
        ELSE 'ok'
    END AS status
FROM ledger AS l
FULL OUTER JOIN bank AS b ON b.ref = l.ref
ORDER BY ref;
```

```output
ref | ledger | bank | status
----+--------+------+--------------------
A1  | 100    | NULL | missing from bank
A2  | 250    | 250  | ok
A3  | 75     | 70   | amounts differ
A4  | NULL   | 500  | missing from ledger
(4 rows)
```

One query, three kinds of discrepancy. This is what a full outer join is
genuinely for, and it is hard to express any other way in a single pass.

## Support

| Database | `RIGHT JOIN` | `FULL OUTER JOIN` |
| --- | --- | --- |
| PostgreSQL | yes | yes |
| SQL Server | yes | yes |
| Oracle | yes | yes |
| SQLite | **3.39 and later** | **3.39 and later** |
| MySQL | yes | **no** |

SQLite gained both in 2022. A great deal of older advice says SQLite has only
`LEFT JOIN`, and that was true until then.

MySQL still has no `FULL OUTER JOIN` at all.

## Emulating FULL OUTER JOIN

```sql
SELECT l.ref AS ledger_ref, l.amount AS ledger_amount, b.ref AS bank_ref, b.amount AS bank_amount
FROM ledger AS l
LEFT JOIN bank AS b ON b.ref = l.ref

UNION

SELECT l.ref, l.amount, b.ref, b.amount
FROM bank AS b
LEFT JOIN ledger AS l ON l.ref = b.ref

ORDER BY 1, 3;
```

```output
ledger_ref | ledger_amount | bank_ref | bank_amount
-----------+---------------+----------+------------
NULL       | NULL          | A4       | 500
A1         | 100           | NULL     | NULL
A2         | 250           | A2       | 250
A3         | 75            | A3       | 70
(4 rows)
```

A left join each way, unioned. `UNION` rather than `UNION ALL`, because the
matching rows appear in both halves and have to be de-duplicated.

Four rows, matching the native `FULL OUTER JOIN` above. This is the portable
form and the only option on MySQL.

Note `ORDER BY 1, 3` — ordering by column **position**. After a `UNION` the
column names come from the first branch, and positions are unambiguous.

## Finding rows on one side only

```sql
SELECT COALESCE(l.ref, b.ref) AS ref, l.amount AS ledger, b.amount AS bank
FROM ledger AS l
FULL OUTER JOIN bank AS b ON b.ref = l.ref
WHERE l.ref IS NULL OR b.ref IS NULL
ORDER BY ref;
```

```output
ref | ledger | bank
----+--------+-----
A1  | 100    | NULL
A4  | NULL   | 500
(2 rows)
```

The symmetric anti-join: everything that failed to match in **either**
direction. Adding `WHERE` to a full outer join is safe here precisely because
the condition tests for the nulls the join created rather than filtering them
away by accident.

## Why it works

All three outer joins are the same operation with a different repair step.

Start with the inner join — the pairs that satisfy `ON`. Then:

```text
LEFT   add back unmatched LEFT rows,  nulls on the right
RIGHT  add back unmatched RIGHT rows, nulls on the left
FULL   add back both
```

That is why `RIGHT` is redundant: the repair is chosen by a keyword, and
which table counts as "left" is chosen by the order you wrote them, so the
two knobs overlap completely. One of them is enough.

It also explains why `FULL OUTER JOIN` cannot be emulated by a single left
join. A left join's repair step only knows about left rows; the right-only
rows were never candidates. You need a second pass from the other side, which
is exactly what the `UNION` version does — and why the de-duplication is
necessary, since the matched rows are found by both passes.

The same null-handling rules apply as on the `LEFT JOIN` page, now in both
directions: a `WHERE` condition on either table can delete the rows the join
just preserved.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `RIGHT JOIN` for no reason | Harder to read for no gain | Swap the tables, use `LEFT` |
| Labelling rows with one side's column | Half the rows get a null label | `COALESCE(l.key, r.key)` |
| `UNION ALL` in the emulation | Duplicates every matched row | `UNION`, or an explicit anti-join half |
| Assuming MySQL has `FULL OUTER JOIN` | It does not | Emulate with `UNION` |
| Filtering a full outer join in `WHERE` | Removes the unmatched rows, defeating the join | Filter in `ON`, or test for null |

## Practice

<details><summary>Which refs are in one source but not the other, and which disagree on amount?</summary>

```sql
SELECT
    COALESCE(l.ref, b.ref) AS ref,
    CASE
        WHEN l.ref IS NULL        THEN 'bank only'
        WHEN b.ref IS NULL        THEN 'ledger only'
        ELSE 'amount mismatch'
    END                    AS problem,
    l.amount               AS ledger,
    b.amount               AS bank
FROM ledger AS l
FULL OUTER JOIN bank AS b ON b.ref = l.ref
WHERE l.ref IS NULL
   OR b.ref IS NULL
   OR l.amount <> b.amount
ORDER BY ref;
```

```output
ref | problem         | ledger | bank
----+-----------------+--------+-----
A1  | ledger only     | 100    | NULL
A3  | amount mismatch | 75     | 70
A4  | bank only       | NULL   | 500
(3 rows)
```

Three problems, three rows, and the matching `A2` correctly absent. Note the
`WHERE` has to list all three conditions explicitly: `l.amount <> b.amount`
alone would miss both unmatched rows, because a comparison with null is
unknown rather than true — the same rule from the `NULL` page, now deciding
whether a reconciliation report finds the missing money.

</details>

:::keypoints
- `RIGHT JOIN` is the mirror of `LEFT JOIN`; prefer swapping the tables.
- `FULL OUTER JOIN` keeps unmatched rows from both sides — it is for reconciliation.
- Label the result with `COALESCE(l.key, r.key)`, since either side can be null.
- MySQL has no `FULL OUTER JOIN`; emulate it with `UNION` of two outer joins.
- Any `WHERE` filter on a nullable side quietly turns an outer join inner.
:::
