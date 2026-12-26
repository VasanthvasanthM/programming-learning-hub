---
title: Pivoting rows into columns
description: Turning a long table of readings into a wide report, the aggregate that has to wrap every cell, and why a pivot cannot discover its own columns.
kind: lesson
track: sql
block: J · Interview queries
order: 68
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Group by what becomes the row, then add one aggregated CASE expression per column. The aggregate is required because GROUP BY collapses each group to one row, and the column list must be written by hand because SQL results have a fixed shape.
faq:
  - question: Why does every cell need MAX or SUM around the CASE?
    answer: Because the query groups rows together, and a bare CASE would have to choose one of them. The aggregate collapses the group, and with one matching row per cell it returns that row's value.
  - question: Can the columns be generated from the data?
    answer: Not in one query. A result's columns are fixed before execution, so a dynamic pivot means generating SQL in application code and running it.
  - question: MAX or SUM inside the CASE?
    answer: SUM when the cell is a total of several rows. MAX when the cell holds one row's value, because then it is picking a value rather than adding anything up.
  - question: Why are my cells null instead of zero?
    answer: A CASE with no ELSE returns null for non-matching rows, and the aggregate skips nulls, so a cell with no data is null. Use COALESCE if zero is the honest answer.
---

**Difficulty: Medium** · Needs: `GROUP BY`, one aggregate per column

The sensor table is one row per reading. The report has to be one row per
day, with a column for each sensor.

## The problem

| Rule | Why it is there |
| --- | --- |
| One row per day | The report is read down the days |
| One column per sensor | And the sensors are known in advance |
| A missing reading is blank, not zero | A sensor that was offline recorded nothing |
| Keep it to one query | A report per column is a report per round trip |

## The data

```sql setup
CREATE TABLE reading (
    id       INTEGER PRIMARY KEY,
    taken_on TEXT NOT NULL,
    sensor   TEXT NOT NULL,
    celsius  REAL NOT NULL
) STRICT;

INSERT INTO reading (id, taken_on, sensor, celsius) VALUES
    (1,  '2026-09-01', 'cold_store',  3.4),
    (2,  '2026-09-01', 'loading_bay', 14.8),
    (3,  '2026-09-01', 'office',      21.2),
    (4,  '2026-09-02', 'cold_store',  3.9),
    (5,  '2026-09-02', 'loading_bay', 15.6),
    (6,  '2026-09-02', 'office',      21.9),
    -- the cold store sensor dropped out on the third
    (7,  '2026-09-03', 'loading_bay', 16.1),
    (8,  '2026-09-03', 'office',      22.4),
    -- two readings from the same sensor on the fourth
    (9,  '2026-09-04', 'cold_store',  4.1),
    (10, '2026-09-04', 'cold_store',  5.8),
    (11, '2026-09-04', 'loading_bay', 15.0),
    (12, '2026-09-04', 'office',      21.5);
```

```sql
SELECT taken_on, sensor, celsius FROM reading ORDER BY taken_on, sensor, id;
```

```output
taken_on   | sensor      | celsius
-----------+-------------+--------
2026-09-01 | cold_store  | 3.4
2026-09-01 | loading_bay | 14.8
2026-09-01 | office      | 21.2
2026-09-02 | cold_store  | 3.9
2026-09-02 | loading_bay | 15.6
2026-09-02 | office      | 21.9
2026-09-03 | loading_bay | 16.1
2026-09-03 | office      | 22.4
2026-09-04 | cold_store  | 4.1
2026-09-04 | cold_store  | 5.8
2026-09-04 | loading_bay | 15.0
2026-09-04 | office      | 21.5
(12 rows)
```

Twelve readings, four days, three sensors. The cold store has no reading on
the third and two on the fourth, and both of those matter.

:::syntax
```sql
SELECT taken_on,
       MAX(CASE WHEN sensor = 'office' THEN celsius END) AS office
FROM reading
GROUP BY taken_on;
```

"One aggregated `CASE` per column."
:::

## Why the aggregate is not optional

```sql
SELECT taken_on,
       CASE WHEN sensor = 'cold_store'  THEN celsius END AS cold_store,
       CASE WHEN sensor = 'loading_bay' THEN celsius END AS loading_bay,
       CASE WHEN sensor = 'office'      THEN celsius END AS office
FROM reading
ORDER BY taken_on, sensor;
```

```output
taken_on   | cold_store | loading_bay | office
-----------+------------+-------------+-------
2026-09-01 | 3.4        | NULL        | NULL
2026-09-01 | NULL       | 14.8        | NULL
2026-09-01 | NULL       | NULL        | 21.2
2026-09-02 | 3.9        | NULL        | NULL
2026-09-02 | NULL       | 15.6        | NULL
2026-09-02 | NULL       | NULL        | 21.9
2026-09-03 | NULL       | 16.1        | NULL
2026-09-03 | NULL       | NULL        | 22.4
2026-09-04 | 4.1        | NULL        | NULL
2026-09-04 | 5.8        | NULL        | NULL
2026-09-04 | NULL       | 15.0        | NULL
2026-09-04 | NULL       | NULL        | 21.5
(12 rows)
```

The columns are right and the rows are not. Each source row produces one
output row with one populated cell, so the data sits on a diagonal. There are
still twelve rows.

The `CASE` expressions reshape a row. Collapsing twelve rows into four needs
`GROUP BY`, and grouped rows require every selected column to be an
aggregate:

```sql
SELECT taken_on,
       MAX(CASE WHEN sensor = 'cold_store'  THEN celsius END) AS cold_store,
       MAX(CASE WHEN sensor = 'loading_bay' THEN celsius END) AS loading_bay,
       MAX(CASE WHEN sensor = 'office'      THEN celsius END) AS office
FROM reading
GROUP BY taken_on
ORDER BY taken_on;
```

```output
taken_on   | cold_store | loading_bay | office
-----------+------------+-------------+-------
2026-09-01 | 3.4        | 14.8        | 21.2
2026-09-02 | 3.9        | 15.6        | 21.9
2026-09-03 | NULL       | 16.1        | 22.4
2026-09-04 | 5.8        | 15.0        | 21.5
(4 rows)
```

Four rows, three columns, the diagonal collapsed. The cold store is `NULL` on
the third, which is the correct report of a sensor that recorded nothing.

## MAX is not computing a maximum, except when it is

On the fourth the cold store has two readings, 4.1 and 5.8, and `MAX` returned
5.8. Ten of the twelve cells hold exactly one reading, and for those `MAX`
returned the only value there was.

```sql
SELECT taken_on,
       COUNT(CASE WHEN sensor = 'cold_store' THEN 1 END)        AS readings,
       MAX(CASE WHEN sensor = 'cold_store' THEN celsius END)    AS max_c,
       MIN(CASE WHEN sensor = 'cold_store' THEN celsius END)    AS min_c,
       ROUND(AVG(CASE WHEN sensor = 'cold_store' THEN celsius END), 2) AS avg_c,
       SUM(CASE WHEN sensor = 'cold_store' THEN celsius END)    AS sum_c
FROM reading
GROUP BY taken_on
ORDER BY taken_on;
```

```output
taken_on   | readings | max_c | min_c | avg_c | sum_c
-----------+----------+-------+-------+-------+------------------
2026-09-01 | 1        | 3.4   | 3.4   | 3.4   | 3.4
2026-09-02 | 1        | 3.9   | 3.9   | 3.9   | 3.9
2026-09-03 | 0        | NULL  | NULL  | NULL  | NULL
2026-09-04 | 2        | 5.8   | 4.1   | 4.95  | 9.899999999999999
(4 rows)
```

Where a cell has one row, every aggregate agrees. Where it has two they
disagree, and the choice of aggregate silently decides what the cell means.

`sum_c` on the fourth reads 9.899999999999999 rather than 9.9, which is
ordinary binary floating point rather than a bug. It is also a second argument
against `SUM` here: a figure that means nothing, printed to fifteen digits.

| Aggregate | The cell means |
| --- | --- |
| `MAX` | The highest reading that day |
| `AVG` | The day's average |
| `SUM` | The total, which for a temperature is meaningless |
| `COUNT` | How many readings arrived |

:::warning
`MAX(CASE …)` is the usual idiom because it is right when each cell has one
row. The moment a cell can have two, `MAX` stops being a neutral choice and
becomes an unstated policy. Check the count before trusting the shape.
:::

```sql
SELECT taken_on, sensor, COUNT(*) AS readings
FROM reading
GROUP BY taken_on, sensor
HAVING COUNT(*) > 1;
```

```output
taken_on   | sensor     | readings
-----------+------------+---------
2026-09-04 | cold_store | 2
(1 row)
```

One row, which is the audit worth running before publishing any pivot: it
names every cell where the aggregate had a decision to make.

## Pivoting a count

Counts pivot more often than values do, and the empty cell question flips:

```sql
SELECT sensor,
       COUNT(*) AS readings,
       COUNT(CASE WHEN celsius < 5    THEN 1 END) AS below_5,
       COUNT(CASE WHEN celsius >= 5 AND celsius < 20 THEN 1 END) AS from_5_to_20,
       COUNT(CASE WHEN celsius >= 20  THEN 1 END) AS at_20_plus
FROM reading
GROUP BY sensor
ORDER BY sensor;
```

```output
sensor      | readings | below_5 | from_5_to_20 | at_20_plus
------------+----------+---------+--------------+-----------
cold_store  | 4        | 3       | 1            | 0
loading_bay | 4        | 0       | 4            | 0
office      | 4        | 0       | 0            | 4
(3 rows)
```

Every cell is populated, with 0 where nothing matched. `COUNT` of an empty set
is 0 rather than `NULL`, so a count pivot needs no `COALESCE` where a value
pivot does.

That is the difference worth holding onto: `COUNT` answers "how many", and
none is a real answer of zero. `MAX` answers "which value", and none is not a
value at all.

```sql
SELECT taken_on,
       COALESCE(MAX(CASE WHEN sensor = 'cold_store' THEN celsius END), 0) AS cold_store_zero,
       MAX(CASE WHEN sensor = 'cold_store' THEN celsius END)              AS cold_store_null
FROM reading
GROUP BY taken_on
ORDER BY taken_on;
```

```output
taken_on   | cold_store_zero | cold_store_null
-----------+-----------------+----------------
2026-09-01 | 3.4             | 3.4
2026-09-02 | 3.9             | 3.9
2026-09-03 | 0               | NULL
2026-09-04 | 5.8             | 5.8
(4 rows)
```

On the third, one column says the cold store was at 0 °C and the other says it
is unknown. For a cold store that difference is an alarm against a gap in the
data.

## What SQL cannot do

```sql
SELECT DISTINCT sensor FROM reading ORDER BY sensor;
```

```output
sensor
-----------
cold_store
loading_bay
office
(3 rows)
```

The sensors are in the data, and no single query can turn them into columns. A
result set's shape is fixed when the statement is prepared, before any row is
read, so the column list cannot depend on the values.

| | Approach |
| --- | --- |
| SQLite | Write the columns by hand, or generate the SQL outside the database |
| PostgreSQL | `crosstab()` from the `tablefunc` extension, still with a declared column list |
| MySQL | Build the SQL as a string and `PREPARE` it |
| SQL Server, Oracle | `PIVOT`, which also requires the column list |

Every one of them requires the columns to be named. `PIVOT` is syntax, not a
capability — it does not discover anything the `CASE` version could not.

:::tip
A long result is often better than a wide one. One row per day per sensor
needs no pivot and stays correct when a fourth sensor appears. Leave the
reshaping to whatever renders the report.
:::

## Why it works

A pivot moves information from **values** into **column names**, and those two
live in different parts of a SQL statement.

```text
long:   taken_on  | sensor      | celsius
        09-01     | cold_store  | 3.4        ← the sensor is data

wide:   taken_on  | cold_store  | loading_bay
        09-01     | 3.4         | 14.8       ← the sensor is a column name
```

Data is dynamic and column names are static, which is the whole reason a
dynamic pivot is impossible. Everything else about the technique follows from
one grouping fact.

`GROUP BY taken_on` produces one row per day. The group for the first holds
three source rows, and the output has room for one value per column. So every
column must say how three rows become one. That is what an aggregate is, and
why a bare `CASE` is either rejected or silently arbitrary.

The `CASE` then makes each aggregate look at a different slice of the group:

```text
group 2026-09-01:  cold_store 3.4   loading_bay 14.8   office 21.2
                        │                 │                 │
  MAX(CASE sensor='cold_store'  → 3.4,  NULL, NULL) = 3.4   │
  MAX(CASE sensor='loading_bay' → NULL, 14.8, NULL) = 14.8  │
  MAX(CASE sensor='office'      → NULL, NULL, 21.2) = 21.2 ─┘
```

Each aggregate sees all three rows and the `CASE` nulls out two of them. The
missing `ELSE` is what does that, and aggregates skipping nulls is what makes
the survivor the answer.

Both halves are load-bearing. Add `ELSE 0` and every cell becomes the
aggregate of its own value with two zeros. For `MAX` of a sub-zero
temperature, that quietly returns 0.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `CASE` with no aggregate | One row per source row, data on a diagonal | Wrap each in `MAX` or `SUM` |
| `ELSE 0` inside the `CASE` | Non-matching rows contribute 0; `MAX` of negatives returns 0 | No `ELSE` |
| `MAX` where a cell has several rows | Silently reports the highest, not the total or the average | Count first, then choose |
| `SUM` on a measure that does not add | A total temperature, which means nothing | `AVG` or `MAX` |
| `COALESCE(…, 0)` on a value pivot | "No reading" becomes a reading of zero | Leave the null |
| Expecting the columns to follow the data | A new sensor is silently absent from the report | Generate the SQL, or go long |
| Forgetting the grouping column in `GROUP BY` | One row for the whole table | Group by the row key |

## Practice

<details><summary><strong>Medium.</strong> Pivot the other way: one row per sensor, one column per day, with the daily average where a sensor reported twice.</summary>

Swapping the axes swaps which field is grouped and which is tested, and
nothing else about the shape changes.

```sql
SELECT sensor,
       ROUND(AVG(CASE WHEN taken_on = '2026-09-01' THEN celsius END), 2) AS d01,
       ROUND(AVG(CASE WHEN taken_on = '2026-09-02' THEN celsius END), 2) AS d02,
       ROUND(AVG(CASE WHEN taken_on = '2026-09-03' THEN celsius END), 2) AS d03,
       ROUND(AVG(CASE WHEN taken_on = '2026-09-04' THEN celsius END), 2) AS d04,
       COUNT(*) AS readings
FROM reading
GROUP BY sensor
ORDER BY sensor;
```

```output
sensor      | d01  | d02  | d03  | d04  | readings
------------+------+------+------+------+---------
cold_store  | 3.4  | 3.9  | NULL | 4.95 | 4
loading_bay | 14.8 | 15.6 | 16.1 | 15.0 | 4
office      | 21.2 | 21.9 | 22.4 | 21.5 | 4
(3 rows)
```

The cold store's fourth-day cell is 4.95, the average of 4.1 and 5.8, where
the `MAX` version reported 5.8. Same data, same shape, different number —
decided entirely by which aggregate was chosen.

Dates as column names is where a pivot starts to hurt. The days are hard-coded
here, so tomorrow's reading has nowhere to go and the query has to be edited to
accept it. Pivoting on a dimension that grows is the case where generating the
SQL stops being optional.

`COUNT(*)` rather than a sum of the per-day counts, because the row total is
over the whole group and needs no `CASE` at all. A column that applies to the
entire group is the one place in a pivot where a plain aggregate is correct.

</details>

<details><summary><strong>Hard.</strong> Unpivot instead: given the wide table, get back to one row per day per sensor, skipping the cells that were empty.</summary>

Going the other way needs one `SELECT` per column, unioned together. There is
no `CASE` involved, because the column name is being turned back into data.

```sql setup
CREATE TABLE wide AS
SELECT taken_on,
       MAX(CASE WHEN sensor = 'cold_store'  THEN celsius END) AS cold_store,
       MAX(CASE WHEN sensor = 'loading_bay' THEN celsius END) AS loading_bay,
       MAX(CASE WHEN sensor = 'office'      THEN celsius END) AS office
FROM reading
GROUP BY taken_on;
```

```sql
SELECT taken_on, 'cold_store'  AS sensor, cold_store  AS celsius FROM wide
WHERE cold_store IS NOT NULL
UNION ALL
SELECT taken_on, 'loading_bay', loading_bay FROM wide
WHERE loading_bay IS NOT NULL
UNION ALL
SELECT taken_on, 'office',      office      FROM wide
WHERE office IS NOT NULL
ORDER BY taken_on, sensor;
```

```output
taken_on   | sensor      | celsius
-----------+-------------+--------
2026-09-01 | cold_store  | 3.4
2026-09-01 | loading_bay | 14.8
2026-09-01 | office      | 21.2
2026-09-02 | cold_store  | 3.9
2026-09-02 | loading_bay | 15.6
2026-09-02 | office      | 21.9
2026-09-03 | loading_bay | 16.1
2026-09-03 | office      | 22.4
2026-09-04 | cold_store  | 5.8
2026-09-04 | loading_bay | 15.0
2026-09-04 | office      | 21.5
(11 rows)
```

Eleven rows, not twelve. The cold store's two readings on the fourth were
already collapsed to one by the pivot, and no unpivot can recover the lost
one.

That is the thing to take from this exercise. A pivot is lossy whenever a cell
held more than one row, and the loss is invisible in the wide table. It looks
like a complete report. Going long again returns the shape, not the data.

The `IS NOT NULL` filter on each branch skips the empty cells. Without it the
result carries a cold-store row for the third with a null reading, claiming a
measurement was taken and came back as nothing.

`UNION ALL` rather than `UNION`, because the branches cannot produce duplicate
rows — each carries a different literal in the `sensor` column. `UNION` would
force a sort and a de-duplication pass to discover that.

A table with thirty columns needs thirty branches, each one a full scan unless
the planner is clever. That is the asymmetry worth knowing: pivoting is one
pass with *n* aggregates, and unpivoting is *n* passes with one column each.

</details>

:::keypoints
- `GROUP BY` the row key, then one aggregated `CASE` per column.
- The aggregate is mandatory: the group holds several rows and the cell has room for one.
- No `ELSE` — the null is what lets the aggregate ignore the other rows.
- `MAX` is a policy, not a formality, as soon as a cell can hold two rows.
- A count pivot gives 0 for empty cells; a value pivot gives null. Both are correct.
- No single query can derive its own column names; a pivot is lossy and a long table is not.
:::
