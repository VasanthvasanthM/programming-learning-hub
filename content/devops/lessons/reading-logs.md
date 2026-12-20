---
title: Reading logs on Linux — commands with examples
description: Find the problem in a log file with tail, grep and journalctl, and learn to read response times as percentiles instead of as an average.
kind: lesson
track: devops
block: A · Linux and networking
order: 6
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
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

**Use `-F`, not `-f`, on a server.** Logs get rotated — renamed and replaced —
and lower-case `-f` stays attached to the old file, so it silently stops showing
you anything. Capital `-F` follows the *name*.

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

**The option that changes everything** is context. An error line alone rarely
explains itself — the cause is above it and the consequence below:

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

**`--line-buffered` matters in that last one.** Without it, `grep` collects
output into blocks before printing, so a live follow appears frozen for a
minute at a time.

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

Notice that the journal interleaves the **service's** output with **systemd's**
own messages, so you can see the crash and the restart together. A plain log
file would only show the first half.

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

```python
log = """
2026-03-01T11:13:58Z INFO  GET /products 200 42ms
2026-03-01T11:13:59Z INFO  GET /products 200 38ms
2026-03-01T11:14:00Z INFO  GET /products 200 45ms
2026-03-01T11:14:01Z INFO  GET /products/812 200 38ms
2026-03-01T11:14:02Z WARN  slow query: products_by_category took 1840ms
2026-03-01T11:14:03Z ERROR GET /checkout 500 2104ms
2026-03-01T11:14:04Z INFO  GET /products 200 41ms
2026-03-01T11:14:05Z INFO  POST /cart 201 61ms
2026-03-01T11:14:06Z INFO  GET /products 200 39ms
2026-03-01T11:14:07Z INFO  GET /products 200 44ms
2026-03-01T11:14:08Z INFO  GET /products 200 40ms
2026-03-01T11:14:09Z INFO  GET /products 200 43ms
2026-03-01T11:14:10Z INFO  GET /products 200 37ms
2026-03-01T11:14:11Z INFO  GET /products 200 46ms
2026-03-01T11:14:12Z INFO  GET /products 200 42ms
2026-03-01T11:14:13Z INFO  GET /products 200 39ms
2026-03-01T11:14:14Z INFO  GET /products 200 41ms
2026-03-01T11:14:15Z INFO  GET /products 200 48ms
2026-03-01T11:14:16Z ERROR GET /checkout 500 2088ms
2026-03-01T11:14:17Z INFO  GET /products 200 40ms
"""

requests = []
for line in log.strip().split("\n"):
    parts = line.split()
    if parts[2] in ("GET", "POST") and parts[-1].endswith("ms"):
        requests.append({
            "path": parts[3],
            "status": int(parts[4]),
            "ms": int(parts[5].removesuffix("ms")),
        })

def percentile(values, p):
    """The value below which p percent of requests fall."""
    ordered = sorted(values)
    index = min(int(len(ordered) * p / 100), len(ordered) - 1)
    return ordered[index]

times = [r["ms"] for r in requests]
failed = [r for r in requests if r["status"] >= 500]

print(f"requests      {len(requests)}")
print(f"failed        {len(failed)}  ({len(failed) / len(requests):.0%})")
print()
print(f"average       {sum(times) / len(times):>6.0f} ms   <- looks fine")
print(f"median (p50)  {percentile(times, 50):>6} ms   <- what a typical user sees")
print(f"p95           {percentile(times, 95):>6} ms   <- the slowest 1 in 20")
print(f"slowest       {max(times):>6} ms")
print()
print(f"the slow requests are {len(failed) / len(requests):.0%} of the traffic, "
      f"and all of them failed:")
for request in failed:
    print(f"  {request['path']:12} {request['status']}  {request['ms']} ms")
```

```output
requests      19
failed        2  (11%)

average          259 ms   <- looks fine
median (p50)      42 ms   <- what a typical user sees
p95             2104 ms   <- the slowest 1 in 20
slowest         2104 ms

the slow requests are 11% of the traffic, and all of them failed:
  /checkout    500  2104 ms
  /checkout    500  2088 ms
```

The average says 259 ms, which nobody would investigate — it reads as a slightly
sluggish but healthy service. The median says 42 ms, so a typical request is
genuinely fast. The p95 says 2104 ms, which is a broken checkout. **The average
is arithmetic about a system; the percentile is about a user.**

This is also why the same pipeline is worth running before you read any log in
detail: `grep` the errors, count them, and check the slow tail. It takes ten
seconds and tells you whether you are looking at a glitch or an outage.

## Common mistakes

**Using `tail -f` on a rotated log.** It keeps following a file that no longer
receives anything, and looks like the application went quiet. Use `-F`.

**Reading only the matching line.** The cause is usually a few lines above. Use
`-B 5 -A 5`.

**Using `cat` on a large log.** It will scroll past everything and can fill your
terminal buffer. Use `less`, `tail` or `grep`.

**Looking for a log file for a systemd service.** Many write nothing to disk.
Use `journalctl -u`.

**Reporting the average.** It hides exactly the requests people are complaining
about. Give the p95 as well, always.

**Forgetting `--line-buffered` when piping a follow into grep.** The output
appears to stall.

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
