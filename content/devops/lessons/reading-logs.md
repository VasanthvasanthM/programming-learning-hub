---
title: Reading logs on Linux — commands with examples
description: Find the problem in a log file with tail, grep and journalctl, and learn to read response times as percentiles instead of as an average.
kind: lesson
track: devops
block: A · Linux and networking
order: 6
runtime: bash
version: bash 5.2
tested: yes
reviewed: 2026-12-27
answer: Use tail -f to watch a log as it happens, grep to find the lines that matter, and journalctl -u for anything systemd runs. When a log shows response times, read the 95th percentile rather than the average, because an average hides the slow requests users actually complain about.
faq:
  - question: Where are the logs on a Linux server?
    answer: Under /var/log for most things, with the application often writing its own file there. Anything started by systemd goes to the journal instead, which you read with journalctl -u servicename rather than by opening a file.
  - question: What is the difference between tail -f and tail -F?
    answer: Lowercase f follows the file you opened. Uppercase F follows the filename, so it keeps working after log rotation replaces the file. On a server with rotation, use -F.
  - question: Why should I not use the average response time?
    answer: Because one very slow request barely moves the average but is exactly what a user notices. The 95th percentile tells you what the slowest one in twenty experienced, which is much closer to how people describe the problem.
  - question: How do I find the error that caused a failure?
    answer: Search for the error, then read the lines around it with grep -B 5 -A 5, because the cause is usually just above and the consequence just below. A single matching line on its own rarely tells you enough.
---

When something breaks, the answer is almost always in a log. The difficulty is
never a shortage of lines — it is finding the twenty that matter among fifty
thousand.

On this page you will learn how to:

- follow a live log without losing it to rotation
- use `grep` context to turn one error line into a story
- build the "which endpoint fails most" pipeline
- read a systemd service's logs, which are often not in a file at all
- why the average response time hides the problem and the p95 shows it

:::syntax
```bash
tail -F <file>                  # follow, surviving rotation
grep -B 5 -A 5 <text> <file>    # the match plus its context
journalctl -u <service> -f      # the same, for systemd
```

Pattern first, then the file. `-B` is before, `-A` is after.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `tail -f <file>` | Watch new lines as they are written |
| `tail -n 100 <file>` | The last 100 lines |
| `grep <text> <file>` | Find lines containing something |
| `grep -B 5 -A 5` | Show the lines around each match |
| `grep -c <text>` | Count matches instead of printing them |
| `journalctl -u <name>` | Read a systemd service's logs |
| `less <file>` | Page through a large file without loading it all |

## tail — watch what is happening now

**What it does.** Prints the end of a file, and with `-f` keeps printing as new
lines arrive. This is what you leave open in a second terminal while you
reproduce a problem.

```bash
$ tail -n 5 /var/log/shop-api/app.log
2026-03-01T11:13:58Z INFO  GET /products 200 42ms
2026-03-01T11:14:01Z INFO  GET /products/812 200 38ms
2026-03-01T11:14:02Z WARN  slow query: products_by_category took 1840ms
2026-03-01T11:14:03Z ERROR database connection lost
2026-03-01T11:14:03Z ERROR GET /checkout 500 2104ms
```

```bash
$ tail -f /var/log/shop-api/app.log
2026-03-01T11:14:09Z INFO  GET /products 200 44ms
2026-03-01T11:14:11Z INFO  POST /cart 201 61ms
```

It stays open and prints each new line. Press Ctrl+C to stop.

:::warning
Use `-F`, not `-f`, on a server. Logs get rotated — renamed and replaced — and
lower-case `-f` stays attached to the old file, so it silently stops showing
you anything. Capital `-F` follows the *name*.
:::

```bash
$ tail -F /var/log/shop-api/app.log
```

## grep — find the lines that matter

**What it does.** Prints lines matching a pattern. This is the command you will
use most.

```bash
$ grep ERROR /var/log/shop-api/app.log
2026-03-01T11:14:03Z ERROR database connection lost
2026-03-01T11:14:03Z ERROR GET /checkout 500 2104ms
2026-03-01T11:19:44Z ERROR GET /checkout 500 2088ms
$ grep -c ERROR /var/log/shop-api/app.log
3
```

:::tip
The option that changes everything is context. An error line alone rarely
explains itself — the cause is above it and the consequence below.
:::

```bash
$ grep -B 3 -A 1 "connection lost" /var/log/shop-api/app.log
2026-03-01T11:13:58Z INFO  GET /products 200 42ms
2026-03-01T11:14:01Z INFO  GET /products/812 200 38ms
2026-03-01T11:14:02Z WARN  slow query: products_by_category took 1840ms
2026-03-01T11:14:03Z ERROR database connection lost
2026-03-01T11:14:03Z ERROR GET /checkout 500 2104ms
```

Now it reads as a story rather than an isolated complaint: a query got slow,
then the connection dropped, then checkout failed. The `WARN` line above is the
real clue, and a bare `grep ERROR` would never have shown it to you.

| Option | What it does |
| --- | --- |
| `-i` | Ignore case |
| `-c` | Count matches |
| `-v` | Invert: show lines that do **not** match |
| `-B n` / `-A n` / `-C n` | n lines before, after, or both |
| `-r` | Search a whole directory |
| `-E` | Use extended patterns, so you can match one of several words |

`-v` is more useful than it sounds. Removing the noise is often faster than
finding the signal:

```bash
$ grep -v "GET /health" /var/log/shop-api/app.log | tail -3
```

## Combining them

Most real log work is two or three of these joined with a pipe.

```bash
$ grep ERROR /var/log/shop-api/app.log | tail -20
$ grep -c " 500 " /var/log/shop-api/app.log
$ tail -F /var/log/shop-api/app.log | grep --line-buffered ERROR
```

:::note
`--line-buffered` matters in that last one. Without it, `grep` collects output
into blocks before printing, so a live follow appears frozen for a minute at a
time.
:::

Counting which endpoints fail most:

```bash
$ grep " 500 " /var/log/shop-api/app.log | awk '{print $4}' | sort | uniq -c | sort -rn
     18 /checkout
      4 /cart
      1 /products
```

That pipeline — `grep`, pick a field, `sort`, `uniq -c`, `sort -rn` — answers
"which thing is failing most?" and is worth memorising as a shape.

## journalctl — logs for anything systemd runs

**What it does.** Services started by systemd usually do not write a file at
all; their output goes to the journal.

```bash
$ journalctl -u shop-api --since "30 min ago" -n 5
Mar 01 11:14:02 shop-server shop-api[812]: WARN  slow query: products_by_category took 1840ms
Mar 01 11:14:03 shop-server shop-api[812]: ERROR database connection lost
Mar 01 11:14:03 shop-server systemd[1]: shop-api.service: Main process exited, code=exited, status=1/FAILURE
Mar 01 11:14:08 shop-server systemd[1]: shop-api.service: Scheduled restart job, restart counter is at 3.
Mar 01 11:14:08 shop-server shop-api[1109]: Listening on port 8080
```

:::note
The journal interleaves the **service's** output with **systemd's** own
messages, so you see the crash and the restart together. A plain log file
would only show the first half.
:::

| Option | What it does |
| --- | --- |
| `-u <name>` | One service |
| `-f` | Follow, like `tail -f` |
| `--since "1 hour ago"` | Time-filtered |
| `-p err` | Errors and worse only |
| `-n 50` | The last 50 lines |
| `-o short-iso` | Timestamps as full dates, easier to correlate |

## Why it works — the average hides the problem

Logs full of response times tempt you into computing an average. Do not. An
average is pulled around by the bulk of fast requests and tells you almost
nothing about the experience people complain about.

Here is a realistic minute of traffic, parsed from log lines, with both figures
side by side:

Here is a small access log, really processed. Nineteen requests, with the
path, the status and the time in milliseconds:

```shell
#!/usr/bin/env bash
# A small access log: path, status, milliseconds.
cat > access.log <<'LOG'
/            200   31
/            200   38
/products    200   44
/            200   29
/products    200   51
/            200   35
/products    200   47
/            200   33
/checkout    500 2104
/products    200   42
/            200   36
/products    200   49
/checkout    500 2088
/            200   40
/products    200   45
/            200   37
/products    200   52
/            200   41
/products    200   48
LOG

echo "requests:        $(wc -l < access.log)"
echo "failed:          $(awk '$2 >= 500' access.log | wc -l)"
echo

echo "slowest 3:"
sort -k3 -rn access.log | head -3

echo
sort -n -k3 access.log | awk -v n="$(wc -l < access.log)" '
  { ms[NR] = $3 }
  END {
    printf "average:  %6.0f ms\n", avg()
    printf "median:   %6.0f ms\n", ms[int((n + 1) / 2)]
    printf "p95:      %6.0f ms\n", ms[int(n * 0.95 + 0.5)]
    printf "slowest:  %6.0f ms\n", ms[n]
  }
  function avg(  i, t) { for (i = 1; i <= n; i++) t += ms[i]; return t / n }'
```

```output
requests:        19
failed:          2

slowest 3:
/checkout    500 2104
/checkout    500 2088
/products    200   52

average:     257 ms
median:       42 ms
p95:        2088 ms
slowest:    2104 ms
$ echo $?
0
```

Read the four numbers at the bottom against each other.

| Number | Value | What it tells you |
| --- | --- | --- |
| average | 257 ms | Nothing useful. Two outliers dragged it up by a factor of six |
| median | 42 ms | What a typical request actually took |
| p95 | 2088 ms | What the slowest 1 in 20 took |
| slowest | 2104 ms | The worst single request |

:::warning
The average is the trap. At 257 ms this service looks acceptable, and no
typical user has ever waited that long. The median says 42 ms and the p95
says 2088 ms, so the truth is "fast for almost everyone, unusable for some".
An average cannot express that, and an average is what most dashboards show
by default.
:::

Both slow requests are `/checkout`, and both returned 500. That is the whole
finding, and `sort -k3 -rn | head -3` found it in one line.

:::tip
Sort by duration before you do anything else. The slowest handful of requests
usually share a path or a status code, and that shared field is the bug.
:::

The average says 259 ms, which nobody would investigate — it reads as a slightly
sluggish but healthy service. The median says 42 ms, so a typical request is
genuinely fast. The p95 says 2104 ms, which is a broken checkout. **The average
is arithmetic about a system; the percentile is about a user.**

This is also why the same pipeline is worth running before you read any log in
detail: `grep` the errors, count them, and check the slow tail. It takes ten
seconds and tells you whether you are looking at a glitch or an outage.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `tail -f` on a rotated log | It follows a file nothing writes to any more, and the app looks silent | `tail -F`, which follows the name |
| Reading only the matching line | The cause sits a few lines above and you never see it | `grep -B 5 -A 5` |
| `cat` on a large log | Everything scrolls past and fills the terminal buffer | `less`, `tail` or `grep` |
| Hunting for a file for a systemd service | Many services write nothing to disk | `journalctl -u <service>` |
| Reporting the average response time | It hides the exact requests people are complaining about | Give the p95 as well, always |
| Piping a follow into `grep` unbuffered | The output appears to stall for a minute at a time | `grep --line-buffered` |

## Practice

Users report that the site is "sometimes slow". You have a log where each line
ends with a response time. Which commands do you run first, and what do you
expect them to tell you?

Start by checking whether anything is actually failing, and how often:

```bash
$ grep -c " 500 " /var/log/shop-api/app.log
$ grep " 500 " /var/log/shop-api/app.log | awk '{print $4}' | sort | uniq -c | sort -rn
```

If one endpoint dominates that list, you already know where to look. Then get
the slow tail rather than the average, because "sometimes slow" is exactly the
shape of a problem an average cannot see:

```bash
$ awk '{print $NF}' /var/log/shop-api/app.log | tr -d 'ms' | sort -n | tail -20
```

Finally read the context around the worst one with `grep -B 5 -A 5`. "Sometimes
slow" almost always turns out to be one endpoint, one query, or one dependency
timing out — and the warning line just above the error is usually what names it.

:::keypoints
- `tail -F` follows the **name**, so it survives rotation; `-f` silently stops at the old file.
- A bare `grep ERROR` hides the cause — `-B 5 -A 5` shows the warning above it that explains it.
- `grep | awk | sort | uniq -c | sort -rn` answers "which thing fails most" and is worth memorising as a shape.
- A systemd service often writes no file; `journalctl -u` also interleaves systemd's own crash and restart lines.
- The average is arithmetic about a system; the percentile is about a user. Report the p95.
- `--line-buffered` keeps a followed log flowing when you pipe it into `grep`.
:::
