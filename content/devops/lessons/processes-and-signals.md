---
title: Linux processes and signals — commands with examples
description: Find a running program with ps and lsof, stop it properly with kill, and understand why kill -9 should be your last choice rather than your first.
kind: lesson
track: devops
block: A · Linux and networking
order: 2
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A process is a running program with a number called a PID. Use ps or pgrep to find it and kill to stop it. Plain kill sends a polite request the program can clean up after; kill -9 removes it immediately with no chance to save anything, so try the polite one first.
faq:
  - question: What is the difference between kill and kill -9?
    answer: Plain kill sends SIGTERM, which asks the program to stop and lets it close files and finish requests. kill -9 sends SIGKILL, which the program cannot catch, so it stops instantly with no cleanup at all.
  - question: Why will the process not die even with kill -9?
    answer: It is probably stuck in the kernel waiting for hardware or a network filesystem, shown as state D in ps. SIGKILL is only delivered when the process next runs, and a process in that state is not running. Fix the underlying wait.
  - question: What is a zombie process?
    answer: A process that has finished but whose exit code nobody has collected, shown as state Z. It uses no memory or CPU. You cannot kill it because it is already dead, so you restart or fix its parent instead.
  - question: How do I find which program is using a port?
    answer: Run lsof -i :8080 or ss -ltnp. Both print the process holding the port, which is what you need when a server will not start because the address is already in use.
---

A process is simply a running program. Linux gives each one a number, the
**PID**, and almost everything you do with processes comes down to finding that
number and sending the process a signal.

On this page you will learn how to:

- find a process by name or by the port it holds
- read the `STAT` column and know which states you cannot kill
- send the right signal, and why `-9` is the last one to reach for
- fix "address already in use"

:::syntax
```bash
kill <pid>                 # SIGTERM — please stop
kill -9 <pid>              # SIGKILL — stop now, no cleanup
kill -HUP <pid>            # reload configuration
```

The signal comes before the PID. With no signal, `kill` sends SIGTERM.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `ps aux` | List every running process |
| `pgrep -a <name>` | Find processes by name, with their PID |
| `kill <pid>` | Ask a process to stop, politely |
| `kill -9 <pid>` | Stop it immediately, no cleanup |
| `pkill <name>` | Kill by name instead of PID |
| `lsof -i :<port>` | Find which process is holding a port |
| `top` | Watch processes live, sorted by CPU |

## ps aux — see what is running

**What it does.** Lists running processes. The letters are historical; `aux`
means "all processes, with the user, including ones with no terminal".

```bash
$ ps aux | head -5
USER   PID  %CPU %MEM    VSZ   RSS TTY   STAT START   TIME COMMAND
root     1   0.0  0.1 168404 11208 ?     Ss   09:00   0:02 /sbin/init
ada    842   0.0  0.3 712480 25160 ?     Sl   09:12   0:01 /usr/bin/node server.js
ada    907  98.3  1.2 998120 98440 ?     Rl   09:14   3:21 /usr/bin/python report.py
ada    931   0.0  0.0  14528  2104 pts/0 R+   09:15   0:00 ps aux
```

The columns that matter day to day:

| Column | Meaning |
| --- | --- |
| `PID` | The process number, which is what you pass to `kill` |
| `%CPU` | Share of one CPU core, so 98.3 means one core is busy |
| `RSS` | Real memory used, in kilobytes |
| `STAT` | What the process is doing right now |
| `COMMAND` | What is running |

In that listing, PID 907 is using a whole core — which is what you are usually
looking for.

**The `STAT` codes worth knowing:**

| Code | Meaning |
| --- | --- |
| `R` | Running, or ready to run |
| `S` | Sleeping, waiting for something — most processes, most of the time |
| `D` | Stuck waiting on disk or network, and **cannot be killed** |
| `Z` | Zombie: finished, but nobody has collected its exit code |
| `+` | In the foreground |

## pgrep — find it without the pipe

**What it does.** Searches for processes by name and prints the PIDs. It saves
the `ps aux | grep name` dance, and it never matches the `grep` itself.

```bash
$ pgrep -a node
842 /usr/bin/node server.js
$ pgrep -a python
907 /usr/bin/python report.py
$ pgrep -c node
1
```

| Option | What it does |
| --- | --- |
| `-a` | Show the full command, not just the number |
| `-c` | Count the matches |
| `-f` | Match against the whole command line, not just the program name |
| `-u ada` | Only processes belonging to one user |

## kill — ask a process to stop

**What it does.** Sends a signal to a process. Despite the name, `kill` is
normally a polite request.

```bash
$ pgrep -a node
842 /usr/bin/node server.js
$ kill 842
$ pgrep -a node
$
```

No output from the second `pgrep`, so it stopped. Plain `kill` sends
**SIGTERM**, which means "please stop". A well-written program catches it and
uses the moment to finish the request it is handling, flush its logs and close
its database connections.

If it ignores you, escalate:

```bash
$ kill 907
$ pgrep -a python
907 /usr/bin/python report.py
$ kill -9 907
$ pgrep -a python
$
```

**SIGKILL** (`-9`) cannot be caught, blocked or ignored. The kernel removes the
process immediately. Nothing gets saved, nothing gets closed, and any work in
progress is lost.

## The signals you will actually use

There are around thirty signals. Four of them cover everyday work.

| Number | Name | What it means | Can the program catch it? |
| --- | --- | --- | --- |
| 1 | SIGHUP | Reload your configuration | Yes |
| 2 | SIGINT | You pressed Ctrl+C | Yes |
| 15 | SIGTERM | Please stop (the default for `kill`) | Yes |
| 9 | SIGKILL | Stop now | **No** |

:::tip
`SIGHUP` is the useful one nobody knows. Many servers reload their
configuration on it without dropping a single connection.
:::

```bash
$ kill -HUP 842
```

You can use the name or the number — `kill -15`, `kill -TERM` and plain `kill`
are all the same thing.

## Why it works — SIGTERM is a request, SIGKILL is not

The difference is simply **who does the stopping**.

```text
  kill (SIGTERM, 15)
     the kernel delivers the signal -> the PROGRAM decides what to do
     it can: finish the current request, flush logs, close files, then exit
     it can also: ignore you completely

  kill -9 (SIGKILL)
     the KERNEL removes the process. The program never sees it.
     no cleanup, no save, no chance to object
```

That is why `-9` should be your last resort rather than your first. Here is
what the two actually cost, with a worked example of a server holding 40 open
requests and a 2,000-row batch half written:

```python
# What survives a shutdown, depending on which signal arrives.
in_flight_requests = 40
rows_written = 1200
rows_total = 2000
unflushed_log_lines = 350

print("a server is shut down while busy\n")

print("kill  (SIGTERM) -- the program handles it:")
print(f"  {in_flight_requests} in-flight requests  -> finished and answered")
print("  the half-written batch -> rolled back, so the next run can redo it")
print(f"  {unflushed_log_lines} buffered log lines -> written to disk")
print("  lost: nothing")

print("\nkill -9 (SIGKILL) -- the kernel removes it:")
print(f"  {in_flight_requests} in-flight requests  -> dropped, clients see a reset")
print(f"  the batch -> left at row {rows_written} of {rows_total}, "
      f"{rows_written / rows_total:.0%} done and not marked")
print(f"  {unflushed_log_lines} buffered log lines -> gone, including any error")
print(f"  lost: {in_flight_requests} responses and the evidence of why it died")

print("\nand that last point is the real cost:")
print("  the log lines explaining the problem are usually the ones still")
print("  in the buffer when you reach for -9.")
```

```output
a server is shut down while busy

kill  (SIGTERM) -- the program handles it:
  40 in-flight requests  -> finished and answered
  the half-written batch -> rolled back, so the next run can redo it
  350 buffered log lines -> written to disk
  lost: nothing

kill -9 (SIGKILL) -- the kernel removes it:
  40 in-flight requests  -> dropped, clients see a reset
  the batch -> left at row 1200 of 2000, 60% done and not marked
  350 buffered log lines -> gone, including any error
  lost: 40 responses and the evidence of why it died

and that last point is the real cost:
  the log lines explaining the problem are usually the ones still
  in the buffer when you reach for -9.
```

The last line is the practical lesson. Reaching for `-9` on a misbehaving
service very often destroys the log lines that would have told you what was
wrong with it.

:::warning
`-9` is genuinely right in two cases only: the process ignored SIGTERM for
about thirty seconds, or it is wedged and serving nothing. Try the polite
signal, wait, then escalate.
:::

## lsof — find what is holding a port

**What it does.** Lists open files, and on Linux a network port counts as a
file. This is the answer to "address already in use".

```bash
$ node server.js
Error: listen EADDRINUSE: address already in use :::8080
$ lsof -i :8080
COMMAND  PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME
node     842  ada   22u  IPv6  49281      0t0  TCP *:8080 (LISTEN)
$ kill 842
$ node server.js
Listening on 8080
```

An old copy of the server was still running.

:::note
`ss` does the same job and is installed more often than `lsof` on small
container images.
:::

```bash
$ ss -ltnp
State   Recv-Q  Send-Q  Local Address:Port   Peer Address:Port  Process
LISTEN  0       511                *:8080              *:*      users:(("node",pid=842,fd=22))
```

| Option | What it does |
| --- | --- |
| `-l` | Only listening sockets |
| `-t` | TCP only |
| `-n` | Show port numbers, do not look up names |
| `-p` | Show which process owns the socket |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Starting with `kill -9` | No cleanup, dropped requests, and the buffered log lines explaining the fault are lost | Plain `kill` first, wait a few seconds, then escalate |
| Trying to kill a zombie | Nothing happens — a `Z` process is already dead and uses nothing | Restart or fix the **parent**, which has not collected the exit code |
| `kill -9` on a `D`-state process | The signal queues and is never delivered | Fix what it is waiting on — full disk, dead network mount |
| `pkill node` on a shared machine | Every matching process dies, including other people's | Check with `pgrep -a node`, then kill by PID |
| Assuming the service is gone with the process | systemd restarts it seconds later | `systemctl stop <unit>` |

## Practice

A deployment hangs. You find this:

```bash
$ pgrep -a python
4417 /usr/bin/python migrate.py
$ ps -o pid,stat,etime,comm -p 4417
  PID STAT     ELAPSED COMMAND
 4417 D       00:14:32 python
```

Why will `kill -9 4417` not help, and what do you look at instead?

The `D` state means the process is stuck in an uninterruptible wait inside the
kernel — almost always disk or a network filesystem. Signals are only delivered
when a process next runs, and this one is not running, so even SIGKILL simply
queues up and nothing happens.

Look at what it is waiting for rather than at the process. Check whether the
disk is full with `df -h`, whether a network mount has stopped responding, and
whether the database it is migrating is itself blocked. The process will exit
on its own the moment the wait clears — and if the mount is dead, no command on
the machine will free it until that is fixed.

:::keypoints
- A process is a running program with a PID; almost all work is "find the PID, send a signal".
- `pgrep -a <name>` beats `ps aux | grep`, and `lsof -i :<port>` answers "address already in use".
- Plain `kill` is SIGTERM, a request the program can clean up after. `kill -9` is SIGKILL, which it never sees.
- Reaching for `-9` first usually destroys the buffered log lines that explain the fault.
- `D` state cannot be killed at all; `Z` is already dead — fix the wait, or the parent.
- Anything under systemd gets restarted; stop it with `systemctl stop`, not `kill`.
:::
