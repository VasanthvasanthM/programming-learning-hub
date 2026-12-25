---
title: Cron and systemd — commands with examples
description: Schedule a job with crontab, read the five-field schedule, and manage a long-running service with systemctl. The commands you need, with examples.
kind: lesson
track: devops
block: A · Linux and networking
order: 5
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Use cron for a job that runs on a schedule and systemd for a program that should always be running. crontab -e edits your schedule, and systemctl start, stop, status and enable manage a service. Cron runs with almost no environment, which is why cron jobs fail when the same command works in your shell.
faq:
  - question: What do the five stars in a crontab line mean?
    answer: Minute, hour, day of month, month, and day of week, in that order. A star means every value, so a line of five stars runs every minute. Writing a slash and a number in the first field runs it every that many minutes.
  - question: Why does my cron job fail when the command works in my terminal?
    answer: Because cron does not load your shell profile. PATH is minimal, your environment variables are missing and the working directory is your home folder. Use absolute paths for everything and set the variables inside the script.
  - question: Should I use cron or a systemd timer?
    answer: Cron is simpler and available everywhere, so it is fine for most jobs. A systemd timer is better when you need logging through journalctl, a dependency on another service, or a job that catches up after the machine was switched off.
  - question: What does systemctl enable do that start does not?
    answer: Start runs the service now. Enable makes it start automatically at boot. They are independent, so a service can be running but not enabled, which is why it disappears after a restart.
---

Two tools, two jobs. **Cron** runs something on a schedule. **systemd** keeps
something running and restarts it when it dies. Most servers use both.

On this page you will learn how to:

- read and write the five crontab fields
- avoid the day-of-month / day-of-week trap
- reproduce cron's near-empty environment before the job fails at night
- start, enable and inspect a systemd service, and read its logs

:::syntax
```text
# m  h  dom mon dow  command
  30 2  *   *   *    /usr/local/bin/backup.sh
```

Five fields, then the command. Always an absolute path.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `crontab -e` | Edit your scheduled jobs |
| `crontab -l` | List them |
| `systemctl status <name>` | Is this service running, and what did it last say? |
| `systemctl start` / `stop` / `restart` | Control it now |
| `systemctl enable` / `disable` | Control whether it starts at boot |
| `journalctl -u <name>` | Read a service's logs |

## crontab -e — schedule a job

**What it does.** Opens your personal schedule in an editor. Each line is one
job.

```bash
$ crontab -e
```

```text
# m   h  dom mon dow  command
  30  2  *   *   *    /usr/local/bin/backup.sh
  */5 *  *   *   *    /usr/local/bin/health-check.sh
  0   9  *   *   1    /usr/local/bin/weekly-report.sh
```

```bash
$ crontab -l
30 2 * * * /usr/local/bin/backup.sh
*/5 * * * * /usr/local/bin/health-check.sh
0 9 * * 1 /usr/local/bin/weekly-report.sh
```

Those three read as: a backup at 02:30 every day, a health check every five
minutes, and a report at 09:00 every Monday.

## Reading the five fields

```text
  *  *  *  *  *   command
  |  |  |  |  |
  |  |  |  |  +--  day of week   0-6, Sunday is 0
  |  |  |  +-----  month         1-12
  |  |  +--------  day of month  1-31
  |  +-----------  hour          0-23
  +--------------  minute        0-59
```

Four symbols cover everything you will write:

| Symbol | Meaning | Example |
| --- | --- | --- |
| `*` | Every value | Five stars is every minute |
| `*/n` | Every n | `*/15` in minutes is at :00 :15 :30 :45 |
| `a,b` | These values | `0,30` is on the hour and half past |
| `a-b` | A range | `1-5` in day-of-week is Monday to Friday |

:::warning
Day-of-week is `0` for Sunday, and *day of month* and *day of week* are ORed
rather than ANDed: set both and the job runs when **either** matches, not both.
:::

Here is a small parser you can read the rules off, checking a few schedules
against one real moment in time:

```python
def field_matches(spec, value, lowest):
    """One crontab field against one number."""
    for part in spec.split(","):
        if part == "*":
            return True
        if part.startswith("*/"):
            if (value - lowest) % int(part[2:]) == 0:
                return True
        elif "-" in part:
            start, end = (int(n) for n in part.split("-"))
            if start <= value <= end:
                return True
        elif int(part) == value:
            return True
    return False

def runs_at(schedule, minute, hour, day, month, weekday):
    m, h, dom, mon, dow = schedule.split()
    # Day-of-month and day-of-week are ORed when BOTH are restricted.
    both_restricted = dom != "*" and dow != "*"
    if both_restricted:
        day_ok = field_matches(dom, day, 1) or field_matches(dow, weekday, 0)
    else:
        day_ok = field_matches(dom, day, 1) and field_matches(dow, weekday, 0)
    return (field_matches(m, minute, 0) and field_matches(h, hour, 0)
            and day_ok and field_matches(mon, month, 1))

# Sunday 1 March 2026 at 02:30. Sunday is weekday 0.
when = dict(minute=30, hour=2, day=1, month=3, weekday=0)

schedules = {
    "30 2 * * *":  "02:30 every day",
    "*/5 * * * *": "every five minutes",
    "0 9 * * 1":   "09:00 on Mondays",
    "30 2 * * 0":  "02:30 on Sundays",
    "30 2 1 * *":  "02:30 on the 1st of the month",
    "30 2 1 * 1":  "02:30 on the 1st OR on Mondays (the OR trap)",
}

print("does each schedule run at 02:30 on Sunday 1 March 2026?\n")
for schedule, meaning in schedules.items():
    fires = runs_at(schedule, **when)
    print(f"  {schedule:14} {'YES' if fires else 'no ':3}  {meaning}")
```

```output
does each schedule run at 02:30 on Sunday 1 March 2026?

  30 2 * * *     YES  02:30 every day
  */5 * * * *    YES  every five minutes
  0 9 * * 1      no   09:00 on Mondays
  30 2 * * 0     YES  02:30 on Sundays
  30 2 1 * *     YES  02:30 on the 1st of the month
  30 2 1 * 1     YES  02:30 on the 1st OR on Mondays (the OR trap)
```

Look at the last one. `30 2 1 * 1` reads like "02:30 on the first Monday", and
it is not — it fires on the 1st of *every* month **and** on *every* Monday,
which is roughly five times more often than intended.

:::tip
For "the first Monday", leave one day field as `*` and check the date inside
the script.
:::

## Why it works — cron gives you almost no environment

This is the single most common cron problem, and it is not about scheduling at
all. Cron does not run your shell profile, so the environment your job gets is
nearly empty.

```bash
$ echo $PATH
/home/ada/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/local/go/bin
```

```text
# what the same command sees from cron
PATH=/usr/bin:/bin
HOME=/home/ada
SHELL=/bin/sh
```

So this line works perfectly when you type it and silently fails every night:

```text
30 2 * * * backup.sh
```

`backup.sh` is not on cron's `PATH`, there is no terminal to print the error to,
and the mail that would have told you is usually not configured. The job appears
to do nothing at all.

**The fix is three habits:**

```text
PATH=/usr/local/bin:/usr/bin:/bin
MAILTO=ada@example.com

30 2 * * * /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1
```

1. **Absolute paths** for the script and for anything it calls.
2. **Redirect the output**, with `2>&1` so errors go to the same file. Without
   this you have no idea what happened.
3. **Set what you need** at the top of the crontab rather than assuming it.
   `MAILTO` sends you any output, which turns a silent failure into a message.

**Test a cron job the way cron will run it**, not the way you run it:

```bash
$ env -i /bin/sh -c '/usr/local/bin/backup.sh'
/usr/local/bin/backup.sh: line 6: pg_dump: command not found
```

:::tip
`env -i` empties the environment, so you reproduce cron's conditions in your own
terminal and see the real error immediately — before three in the morning.
:::

## systemctl — manage a long-running service

**What it does.** Starts, stops and inspects services. Use this instead of
`kill` for anything systemd manages, because systemd will otherwise just restart
what you killed.

```bash
$ systemctl status nginx
● nginx.service - A high performance web server
     Loaded: loaded (/lib/systemd/system/nginx.service; enabled; preset: enabled)
     Active: active (running) since Sun 2026-03-01 09:00:11 UTC; 2h 14min ago
   Main PID: 712 (nginx)
      Tasks: 3 (limit: 2275)
     Memory: 8.4M
        CPU: 1.203s
     CGroup: /system.slice/nginx.service
             ├─712 "nginx: master process /usr/sbin/nginx"
             └─713 "nginx: worker process"
```

Three words in there answer most questions:

| In the output | Question it answers |
| --- | --- |
| `enabled` | Will it come back after a reboot? |
| `active (running)` | Is it up now? |
| `Main PID: 712` | Which process, if you want to look at it directly |

```bash
$ sudo systemctl restart nginx
$ sudo systemctl stop nginx
$ sudo systemctl start nginx
$ sudo systemctl reload nginx
```

:::note
`reload` and `restart` are different. Reload re-reads the configuration without
dropping connections; restart stops and starts, so requests in flight are lost.
Prefer `reload` for a configuration change.
:::

| Command | What it does |
| --- | --- |
| `systemctl status <name>` | Current state and the last few log lines |
| `systemctl start` / `stop` | Control it right now |
| `systemctl reload` | Re-read the configuration, keep running |
| `systemctl enable` / `disable` | Start at boot, or not |
| `systemctl is-active <name>` | Prints `active` — useful in scripts |
| `systemctl list-units --failed` | Everything currently broken |

## start and enable are separate

This catches everyone once. They do different things, and neither implies the
other:

```bash
$ sudo systemctl start shop-api
$ systemctl is-active shop-api
active
$ systemctl is-enabled shop-api
disabled
```

The service is running right now and **will not come back after a reboot**. Do
both:

```bash
$ sudo systemctl enable --now shop-api
Created symlink /etc/systemd/system/multi-user.target.wants/shop-api.service → /lib/systemd/system/shop-api.service.
```

`enable --now` does both in one command, and is what you almost always want.

## journalctl — read a service's logs

**What it does.** systemd captures whatever a service prints, so you do not have
to find a log file.

```bash
$ journalctl -u shop-api -n 5
Mar 01 09:00:11 shop-server systemd[1]: Started shop-api.service.
Mar 01 09:00:12 shop-server shop-api[812]: Listening on port 8080
Mar 01 11:14:03 shop-server shop-api[812]: ERROR database connection lost
Mar 01 11:14:03 shop-server systemd[1]: shop-api.service: Main process exited, code=exited, status=1/FAILURE
Mar 01 11:14:08 shop-server systemd[1]: shop-api.service: Scheduled restart job, restart counter is at 3.
```

That is a complete story in five lines: it started, it ran for two hours, it
lost the database, it exited, and systemd has already restarted it three times.

| Option | What it does |
| --- | --- |
| `-u <name>` | Only this service |
| `-n 50` | The last 50 lines |
| `-f` | Follow new lines as they arrive |
| `--since "1 hour ago"` | Only recent entries |
| `-p err` | Only errors and worse |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A relative path in a crontab | "command not found" — cron's `PATH` is tiny and its directory is your home folder | Write every path in full |
| No output redirection | A failing job is completely silent, sometimes for months | `>> /var/log/job.log 2>&1`, and set `MAILTO` |
| Both day-of-month and day-of-week set | They are ORed, so `30 2 1 * 1` means "the 1st **or** any Monday" | Leave one as `*` and check the date inside the script |
| `kill` on a systemd service | It restarts and the process looks immortal | `systemctl stop <unit>` |
| `start` without `enable` | It works until the next reboot, then quietly does not | `systemctl enable --now <unit>` |
| `restart` for a configuration change | In-flight requests are dropped | `reload`, where the service supports it |

## Practice

A nightly backup job has been scheduled for a month and there are no backups and
no error anywhere. The crontab is:

```text
0 3 * * * backup.sh
```

What are the three faults, and what should the line be?

First, `backup.sh` is a relative path, and cron's `PATH` almost certainly does
not include the directory it is in — so the job fails instantly with "command
not found". Second, there is no output redirection, so that message goes
nowhere and nobody ever sees it. Third, with no `MAILTO` there is nothing to
alert you.

The corrected crontab states everything explicitly:

```text
MAILTO=ada@example.com
PATH=/usr/local/bin:/usr/bin:/bin

0 3 * * * /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1
```

Then confirm it the way cron will run it, with an emptied environment:
`env -i /bin/sh -c '/usr/local/bin/backup.sh'`. If it works there, it will work
at three in the morning.

:::keypoints
- Cron runs something on a schedule; systemd keeps something running. Most servers use both.
- The five fields are minute, hour, day-of-month, month, day-of-week — and Sunday is `0`.
- Setting both day-of-month and day-of-week ORs them, so the job fires far more often than intended.
- Cron loads no profile: use absolute paths and redirect output with `>> file 2>&1`, or a failure is silent.
- Test with `env -i /bin/sh -c '...'` to reproduce cron's conditions in your own terminal.
- `start` and `enable` are separate — `enable --now` does both. Use `systemctl stop`, never `kill`.
:::
