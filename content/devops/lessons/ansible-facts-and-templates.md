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

On this page you will learn how to:

- find a fact's exact name with `-m setup` and `filter=`
- decide honestly whether `gather_facts: false` is worth switching off
- move the gathering cost off every run with fact caching
- render one template into correct configuration on every machine
- stop an undefined variable writing a blank value into a config file

:::syntax
```yaml
- name: Render <what this file is>
  ansible.builtin.template:
    src: <name>.j2
    dest: <path on the target>
    mode: '0644'
```

The source lives in `templates/`. Jinja2 fills it in per host, from facts and variables.
:::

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

:::warning
`ansible_distribution_major_version` is **text**, not a number. Comparing it with
`> 22` does not do what it looks like. Use `| int`, or compare against the string
`'24'`.
:::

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

Two separate things are happening in that table. The `share` column depends only
on how long the playbook is — gathering is 40% of a three-task run and 7% of a
25-task run, and that is the same 40% and 7% at ten machines as at eight hundred.
What fleet size changes is the number of actual seconds: the same 40% is 2
seconds across ten machines and 144 across eight hundred, and nobody bothers
optimising 2 seconds.

Which gives a short decision table:

| Playbook | Fleet | What to do |
| --- | --- | --- |
| Short, uses no facts | Large | `gather_facts: false` — this is where it pays |
| Short, uses no facts | Small | Leave it on; you would be saving two seconds |
| Long | Any size | Leave it on; gathering is about 7% of the run |
| Any, run many times a day | Large | Leave it on and turn on fact caching instead |

A one-task "restart this everywhere" play is the case for switching it off.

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

:::note
If that play then uses a fact, it fails loudly with an undefined variable error.
That is the good outcome — far better than quietly writing a blank value into a
config file.
:::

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

:::warning
The price is stale data. A cached IP address is the address the machine had when
the cache was written — re-address your servers and a cached run configures them
with the old value. Keep `fact_caching_timeout` shorter than your tolerance for
that, and reach for `--flush-cache` after any change to the machines themselves.
:::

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

:::tip
Start every template with a "Managed by Ansible" comment. Somebody will edit the
rendered file on the server and wonder why their change vanished at the next run.
One comment line saves that conversation.
:::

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

| Filter | Behaviour when the variable is missing |
| --- | --- |
| none | Renders as nothing — a blank setting reaches the config file |
| `\| default(8080)` | Falls back to 8080 |
| `\| default('', true)` | Falls back when the value is empty as well as undefined |
| `\| mandatory` | Fails the task with a clear error |

:::tip
Pair `validate` with `backup: true` on anything that can take a service down.
`validate` stops a bad file being installed at all; `backup` shows you what the
previous one said when you need to compare.
:::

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

| Mistake | What happens | The fix |
| --- | --- | --- |
| Turning gathering off, then using a fact | The play fails with an undefined variable | Leave gathering on, or gather only what you need with `gather_subset` |
| Turning gathering off on a long playbook | You save about 7% and lose every fact | Leave it on; optimise the long playbook some other way |
| No `default()` on a template variable | A blank value is written into the config and the service will not parse it | `{{ name \| default('8080') }}`, or `\| mandatory` to fail loudly |
| Comparing a version fact as a number | The comparison is against text and silently does the wrong thing | `{{ ansible_distribution_major_version \| int > 22 }}`, or compare against `'24'` |
| No managed-by comment at the top of a template | Somebody's manual fix on the server vanishes at the next run, with no explanation | First line of every template: "Managed by Ansible" |
| `template` with no `validate` on a service-critical file | A broken config reaches disk and the service falls over on reload | `validate: nginx -t -c %s`, and `backup: true` alongside it |
| A long cache timeout on machines that change addresses | A cached run configures them with an address they no longer have | Keep `fact_caching_timeout` shorter than your tolerance for stale data |
| Buying a faster control machine to speed up a slow run | Nothing improves, because the time was spent waiting on the network | Raise `forks`, enable `pipelining`, and switch off gathering where it is unused |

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

:::note
A faster machine cannot help because the run time is `batches × network latency`.
One of those two is your fork setting and the other is the network. Neither gets
faster with more processors.
:::

:::keypoints
- Facts are collected by the `setup` module before the first task, at the cost of one round trip per host.
- Gathering is a fixed *share* of a run — around 40% of a three-task playbook and 7% of a long one — at any fleet size.
- Turn gathering off only when all three hold: the playbook is short, it uses no facts, and the fleet is large.
- Fact caching moves the cost to the first run and pays for it with facts that can be out of date.
- Version facts are text, not numbers. Compare with `| int`, or against `'24'`.
- An undefined variable renders as nothing, so a config file gets a blank setting — use `| default(...)` or `| mandatory`.
- Pair `validate` with `backup` on any file that can take a service down.
:::
