---
title: Learn SQL, in order
description: Learn SQL from zero in a fixed order — 57 lessons against one small database you can check by eye, every query executed before publishing.
kind: track
nav: SQL
slug: index
reviewed: 2026-12-20
---

SQL is the one language on this site you will still be writing in twenty
years. The syntax has barely moved since the 1980s, every database speaks a
dialect of it, and the things that confuse people — nulls, joins, `GROUP BY`,
window functions — confuse them for the same four or five reasons.

This track goes through those reasons in order.

## How it works

Every query runs against [the same five tables](/sql/the-sample-database/):
customers, orders, order items, products and employees. Twelve orders, ten
employees — small enough that you can check any answer by reading the data
rather than trusting the page.

Every result on every page was produced by **actually running the query**
against SQLite when the page was built. If a query here returns four rows,
four rows came back.

The data contains a customer with no country, two customers with no orders,
an employee with no manager and two pairs of employees on identical salaries.
Those are not accidents. Null handling and ties are where SQL stops being
obvious, and a tidy dataset would hide every one of them.

## Start here

If you have never written SQL, begin at **What a table really is** and work
down. The blocks assume the ones before them.

If you already write SQL and came for one thing — a join you cannot get
right, `WHERE` against `HAVING`, what `PARTITION BY` does — go straight to
it. Each page stands on its own and says which ideas it assumes.
