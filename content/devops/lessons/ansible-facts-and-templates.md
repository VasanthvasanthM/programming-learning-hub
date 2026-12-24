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

Before the first task runs, Ansible asks each server about itself.

What operating system? How much memory? How many processors? Which IP address?

Those answers are **facts**. They let one playbook configure servers that are not
identical.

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

There are several hundred facts per server. Nobody memorises them.

Use `-m setup` to find the exact name. Use `filter=` to narrow it down.

### The ones you will use

| Fact | Use for |
| --- | --- |
| `ansible_distribution` | Tell Ubuntu from Rocky |
| `ansible_distribution_major_version` | Tell one release from another |
| `ansible_processor_vcpus` | Size a worker pool |
| `ansible_memtotal_mb` | Size a cache or heap |
| `ansible_default_ipv4.address` | Bind addresses in config files |
| `ansible_hostname` / `ansible_fqdn` | Labels and log prefixes |
| `ansible_service_mgr` | Check for systemd |

**Careful:** `ansible_distribution_major_version` is **text**, not a number.

Comparing it with `> 22` fails. Use `| int`, or compare against `'24'`.

## Why it works

Gathering facts is one extra task. Like every task, it crosses the network once
per server.

On ten servers that is free. On eight hundred it adds up.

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

Two separate things are happening in that table.

**The `share` column depends only on playbook length.** Gathering is 40% of a
3-task run and 7% of a 25-task run.

That is the same 40% and 7% at ten servers as at eight hundred. Fleet size does
not change the proportion.

**Fleet size changes the actual seconds.** The same 40% is 2 seconds on ten
servers and 144 seconds on eight hundred.

Nobody bothers optimising 2 seconds.

**So turn gathering off only when both are true:**

- the playbook is short, **and**
- the fleet is large

A one-task "restart this everywhere" play is the case. A long config playbook
saves 7% whatever its size — leave facts on there.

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

**If you then use a fact, it fails loudly** with an undefined variable error.

That is good. Better than quietly writing a blank value into a config file.

## Fact caching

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
| `gathering = smart` | Gather only if not already cached |
| `fact_caching` | Where to keep them — `jsonfile`, `redis`, `memory` |
| `fact_caching_timeout` | Seconds before a cached fact goes stale |

Caching moves the cost to the first run only. On 800 servers that saved **45
minutes a day** in the output above.

**The price is stale data.** A cached IP address is the address the server had
when the cache was written.

Re-address your servers and a cached run configures them with the old value. Keep
the timeout shorter than your tolerance for that.

## Templates

A template is a file with placeholders. Ansible fills them in per server.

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
| `{% if %}` … `{% endif %}` | Include a section only sometimes |
| `{% for x in list %}` … `{% endfor %}` | Repeat a section |
| `{{ name \| default('8080') }}` | Fall back if undefined |
| `{{ name \| int }}` | Turn text into a number |
| `{# a comment #}` | Not written to the file |

**Start every template with "Managed by Ansible".**

Someone will edit the rendered file on the server and wonder why their change
vanished. One comment line saves that conversation.

### Always use `default()`

An undefined variable renders as **nothing**.

So `listen {{ app_port }};` with `app_port` undefined writes:

```text
    listen ;
```

That file will not parse. Give it a fallback, or make it required:

```text
    listen {{ app_port | default(8080) }};
    listen {{ app_port | mandatory }};
```

**Pair `validate` with `backup`** on anything that can break a service. Validate
stops a bad file being installed. Backup shows you what the old one was.

## Real-world scenarios

**"Our playbook takes ages over hundreds of servers and only does one thing."**

Gathering is a big share of a short playbook. Set `gather_facts: false`, or turn
on caching.

**"A config file has a blank value where a port should be."**

An undefined variable. Add `| default(...)` or `| mandatory`.

**"A fact exists on Ubuntu but not on Rocky."**

Facts vary by platform. Check both with `-m setup -a 'filter=...'`.

**"Comparing the version fact does not work."**

It is text, not a number. Use `| int`.

**"Someone edited the config and Ansible reverted it."**

That is what a template is for. Add the managed-by comment so they know first.

**"Cached facts gave us the wrong IP after a network change."**

That is the stale-data trade. Lower the timeout, or flush the cache.

## Common mistakes

- Turning gathering off, then using a fact. Undefined variable error.
- Turning gathering off on a long playbook. The saving is 7%.
- No `default()` on a template variable. Blank values reach the config.
- Comparing version facts as numbers. They are text.
- No managed-by comment. Someone's manual fix vanishes silently.
- `template` with no `validate` on a service-critical file.
- A long cache timeout on servers that change addresses.

## Practice

A team runs a two-task playbook across 800 servers, twenty times a day, to push a
feature flag.

It takes twelve minutes each time. They want a faster control machine.

Is that the right purchase?

**No. Almost none of that time is the control machine working.**

With 10 forks, 800 servers is 80 batches. Every batch waits on the network. The
control machine is idle, waiting on SSH.

Three free changes instead, best first:

1. **`gather_facts: false`** — a feature flag needs no facts. Removes a whole
   round trip per server.
2. **Raise `forks`.** The default 10 is conservative. Doubling it roughly halves
   the batch count. Most teams have never touched this.
3. **Turn on `pipelining`** in `ansible.cfg`. Fewer SSH operations per task.

**Why a faster machine cannot help:** the run time is `batches × network latency`.
One of those is your fork setting. The other is the network. Neither gets faster
with more CPU.
