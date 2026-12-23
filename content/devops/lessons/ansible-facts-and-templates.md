---
title: Ansible facts and templates — with examples
description: What fact gathering costs on a large inventory, the facts you actually use, and how the template module renders a config file from them.
kind: lesson
track: devops
block: I · Ansible
order: 71
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Facts are details Ansible collects about each machine before the first task, which costs one extra round trip per host. Templates render a file through Jinja2 using those facts and your variables, so one template produces correctly sized configuration on every machine.
faq:
  - question: What are facts?
    answer: Details Ansible discovers about a machine — its operating system, memory, processor count, network addresses and more — collected by the setup module before the first task of a play runs.
  - question: Should I turn fact gathering off?
    answer: Only if the play uses no facts at all. It costs one round trip per host, which is negligible on ten machines and noticeable on several hundred, so the honest answer depends on your inventory size.
  - question: What is fact caching?
    answer: Storing gathered facts so later runs reuse them instead of collecting again. It removes the gathering cost from most runs, at the price of facts that can be out of date if hardware or addresses change.
  - question: What is the difference between copy and template?
    answer: Both place a file on the target, but template renders it through Jinja2 first, so variables, conditionals and loops are evaluated. A file with no variables in it should use copy.
  - question: Why did my template produce an empty value?
    answer: Usually an undefined variable rendering as nothing, or a fact name that does not exist on that distribution. Add a default filter so the template fails loudly or falls back, rather than writing a config file with a blank setting.
---

Before the first task of a play runs, Ansible asks each machine about itself: what
operating system, how much memory, how many processors, which addresses. Those
answers are **facts**, and they are what let one playbook configure machines that
are not identical.

## Seeing the facts

```bash
$ ansible web-1 -m setup | head -20
web-1 | SUCCESS => {
    "ansible_facts": {
        "ansible_architecture": "x86_64",
        "ansible_distribution": "Ubuntu",
        "ansible_distribution_major_version": "24",
        "ansible_distribution_version": "24.04",
        "ansible_hostname": "web-1",
        "ansible_memtotal_mb": 7951,
        "ansible_processor_vcpus": 4,
        "ansible_default_ipv4": {
            "address": "10.0.3.11",
            "interface": "eth0"
        }
    }
}

$ ansible web-1 -m setup -a 'filter=ansible_memtotal_mb'
web-1 | SUCCESS => {
    "ansible_facts": {
        "ansible_memtotal_mb": 7951
    },
    "changed": false
}
```

**`-m setup` is how you find a fact's exact name**, and `filter=` narrows the output
when you already know roughly what you are looking for. There are several hundred
facts per host; nobody memorises them.

### The ones you will actually use

| Fact | Typical use |
| --- | --- |
| `ansible_distribution` | Branch between Ubuntu and Rocky |
| `ansible_distribution_major_version` | Branch between major releases |
| `ansible_processor_vcpus` | Size a worker pool |
| `ansible_memtotal_mb` | Size a cache or heap |
| `ansible_default_ipv4.address` | Bind addresses, config files |
| `ansible_hostname` / `ansible_fqdn` | Labels, log prefixes |
| `ansible_service_mgr` | Tell systemd from the alternatives |

**`ansible_distribution_major_version` is a string, not a number.** Comparing it with
`> 22` fails; compare with `| int` or against `'24'`.

## Why it works — what gathering costs

Fact gathering is one extra task, and like every Ansible task it is a network
round trip per host. On a handful of machines that is free. On a large inventory
with a short playbook it becomes a large share of the run.

Here is the arithmetic across inventory sizes:

```python
hosts = [10, 50, 200, 800]
gather_seconds = 1.8        # one setup round trip per host
task_seconds = 0.9          # a normal task, per host
forks = 10                  # how many hosts Ansible works on at once

def run_time(host_count, tasks, gather):
    """Tasks run host-by-host in batches of `forks`, one task at a time."""
    batches = -(-host_count // forks)          # round up
    per_task = batches * task_seconds
    setup = batches * gather_seconds if gather else 0
    return setup + tasks * per_task

print(f"forks={forks}, {gather_seconds}s to gather, {task_seconds}s per task")
print()
print(f"{'hosts':>6} {'tasks':>6} {'with facts':>11} {'without':>9} "
      f"{'facts cost':>11} {'share':>7}")
print("-" * 60)

for host_count in hosts:
    for tasks in (3, 25):
        with_facts = run_time(host_count, tasks, True)
        without = run_time(host_count, tasks, False)
        cost = with_facts - without
        share = cost / with_facts * 100
        print(f"{host_count:>6} {tasks:>6} {with_facts:>10.0f}s {without:>8.0f}s "
              f"{cost:>10.0f}s {share:>6.0f}%")

print()
print("the share depends ONLY on how many tasks follow it -- 40% behind")
print("3 tasks, 7% behind 25, identical at 10 hosts and at 800.")
print("what the fleet size changes is the absolute cost: 2s against 144s.")
print()

# What caching changes: the cost moves to the first run only.
runs_per_day = 20
host_count = 800
daily_without_cache = runs_per_day * run_time(host_count, 3, True)
daily_with_cache = run_time(host_count, 3, True) + (runs_per_day - 1) * run_time(host_count, 3, False)
print(f"{runs_per_day} runs a day of a 3-task playbook over {host_count} hosts:")
print(f"  gathering every time : {daily_without_cache / 60:>6.1f} minutes")
print(f"  gathering once, cached: {daily_with_cache / 60:>6.1f} minutes")
print(f"  saved                 : {(daily_without_cache - daily_with_cache) / 60:>6.1f} minutes")
```

```output
forks=10, 1.8s to gather, 0.9s per task

 hosts  tasks  with facts   without  facts cost   share
------------------------------------------------------------
    10      3          4s        3s          2s     40%
    10     25         24s       22s          2s      7%
    50      3         22s       14s          9s     40%
    50     25        122s      112s          9s      7%
   200      3         90s       54s         36s     40%
   200     25        486s      450s         36s      7%
   800      3        360s      216s        144s     40%
   800     25       1944s     1800s        144s      7%

the share depends ONLY on how many tasks follow it -- 40% behind
3 tasks, 7% behind 25, identical at 10 hosts and at 800.
what the fleet size changes is the absolute cost: 2s against 144s.

20 runs a day of a 3-task playbook over 800 hosts:
  gathering every time :  120.0 minutes
  gathering once, cached:   74.4 minutes
  saved                 :   45.6 minutes
```

**Two different things are going on in that table, and separating them gives the
rule.**

**The `share` column depends only on the playbook length.** Gathering is 40% of a
three-task run and 7% of a twenty-five-task run — and it is *the same 40% and 7%
at ten hosts as at eight hundred*. Fleet size does not change the proportion at
all, because every task pays per-host latency just as gathering does.

**What fleet size changes is whether the absolute number matters.** The same 40%
is 2 seconds on ten hosts and 144 seconds on eight hundred. Nobody optimises away
2 seconds.

**So it is worth acting on only when both are true: a short playbook and a large
fleet.** A one-task "restart this service everywhere" play across hundreds of
machines is the case. A long configuration playbook gains 7% whatever its size, so
leave facts on there and keep the ability to use them.

```yaml
- name: Restart the agent everywhere
  hosts: all
  gather_facts: false          # this play uses no facts
  tasks:
    - name: Restart it
      ansible.builtin.service:
        name: monitoring-agent
        state: restarted
```

**`gather_facts: false` fails loudly if you then use a fact**, with an undefined
variable error. That is the right behaviour — it is better than silently rendering
a blank value into a config file.

### Fact caching

```ini
# ansible.cfg
[defaults]
gathering = smart
fact_caching = jsonfile
fact_caching_connection = /tmp/ansible_facts
fact_caching_timeout = 7200
```

| Setting | Does |
| --- | --- |
| `gathering = smart` | Gather only if the facts are not already cached |
| `fact_caching` | Where to keep them — `jsonfile`, `redis`, `memory` |
| `fact_caching_timeout` | Seconds before a cached fact is considered stale |

**Caching moves the cost to the first run.** The output above counts what that is
worth across a day of repeated runs, and it is substantial on a large inventory.

**The price is staleness.** A cached `ansible_default_ipv4.address` is the address
the machine had when the cache was written. If something re-addresses your
machines, a cached run configures them with the old value. The timeout is what
bounds that risk, so set it to something shorter than your tolerance for a wrong
address.

## Templates

A template is a file with placeholders, rendered per host before being written:

```text
# templates/shop-api.conf.j2
# Managed by Ansible. Local edits will be overwritten.
server {
    listen {{ app_port }};
    server_name {{ ansible_fqdn }};

    # One worker per processor, which is why we need facts.
    worker_processes {{ ansible_processor_vcpus }};

    access_log /var/log/nginx/{{ app_name }}.access.log;

{% if enable_tls %}
    ssl_certificate     /etc/ssl/certs/{{ app_name }}.pem;
    ssl_certificate_key /etc/ssl/private/{{ app_name }}.key;
{% endif %}

{% for backend in backend_hosts %}
    upstream_server {{ backend }}:{{ app_port }};
{% endfor %}
}
```

```yaml
    - name: Render the site configuration
      ansible.builtin.template:
        src: shop-api.conf.j2
        dest: /etc/nginx/conf.d/shop-api.conf
        owner: root
        mode: '0644'
        validate: nginx -t -c %s
        backup: true
      notify: Reload nginx
```

| Syntax | Does |
| --- | --- |
| `{{ name }}` | Insert a value |
| `{% if %}` … `{% endif %}` | Include a section conditionally |
| `{% for x in list %}` … `{% endfor %}` | Repeat a section |
| `{{ name \| default('8080') }}` | Fall back when undefined |
| `{{ name \| int }}` | Convert to a number for comparison |
| `{# a comment #}` | Not rendered into the file |

**Put a "managed by Ansible" line at the top of every template.** Somebody will
eventually edit the rendered file on the server and wonder why their change
vanished. One comment line saves that conversation.

**`default()` is the filter that prevents blank config.** An undefined variable
renders as an empty string, so `listen {{ app_port }};` with `app_port` undefined
writes `listen ;` — a file that fails to parse at the worst moment. Either give it
a default or make it mandatory:

```text
    listen {{ app_port | default(8080) }};
    listen {{ app_port | mandatory }};
```

**`validate` plus `backup` is the safe pairing for anything that can break a
service.** Validate stops a bad file being installed; backup lets you see what the
previous one was.

## Real-world scenarios

**"Our playbook takes ages over hundreds of machines and only does one thing."**

Gathering is most of it. As measured above, a short playbook on a large inventory
is dominated by the fixed per-host gathering cost. Set `gather_facts: false`, or
turn on caching.

**"A config file has a blank value where a port should be."**

An undefined variable rendered as an empty string. Add `| default(...)` or
`| mandatory` so it either falls back or fails.

**"A fact exists on Ubuntu and not on our Rocky machines."**

Facts vary by platform. Check with `-m setup -a 'filter=...'` on both, and branch
on `ansible_distribution` rather than assuming.

**"Comparing the version fact does not work."**

`ansible_distribution_major_version` is a string. Use `| int`, or compare against a
quoted value.

**"Somebody edited the config on the server and Ansible reverted it."**

Working as intended — that is what a template is for. Add the managed-by comment so
the next person knows before they start typing.

**"Cached facts gave us the wrong IP address after a network change."**

That is the staleness trade. Lower `fact_caching_timeout`, or flush the cache as
part of whatever process re-addresses machines.

## Common mistakes

**Turning gathering off and then using a fact.** It fails with an undefined
variable.

**Turning gathering off on a long playbook.** The saving is negligible there.

**No `default()` on a template variable.** Blank values reach the config file.

**Comparing version facts as numbers.** They are strings.

**No managed-by comment in a template.** Somebody's manual fix disappears
silently.

**`template` with no `validate` for a service-critical file.** The service finds
the error before you do.

**Caching facts with a long timeout on machines that change addresses.** You
configure them with yesterday's network.

## Practice

A team runs a two-task playbook across 800 machines, twenty times a day, to push a
feature flag. It takes about twelve minutes each time and they are asking for a
faster control machine. Is that the right purchase?

**No — almost none of that time is the control machine working.** With ten forks,
800 hosts is 80 batches, and every batch pays a network round trip. Fact gathering
alone is a fixed per-host cost that, as the measurement above shows, is a large
share of a very short playbook. The control machine is waiting on SSH, not
computing.

**Three changes, in order of return:**

First, `gather_facts: false`, since pushing a feature flag needs no facts at all.
That removes an entire round trip per host for free.

Second, raise `forks`. Ten is the default and it is conservative; the batches are
what serialise the run, so doubling forks roughly halves the batch count. This is
the one setting most teams have never changed.

Third, turn on `pipelining` in `ansible.cfg`, which reduces the number of SSH
operations each task needs.

**The reason to measure before buying is the shape of the cost.** Ansible's time on
a large inventory is `batches × per-task latency`, and neither term improves with a
faster control machine — one is your fork count and the other is the network. The
only purchase that would help is a control machine closer to the fleet, and even
that is worth less than the three configuration changes above, all of which are
free.
