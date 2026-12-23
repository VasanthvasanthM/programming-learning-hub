---
title: Terraform variables, outputs and expressions
description: Variables, locals, outputs and the function language, with the real override order measured — including the surprise that TF_VAR_ loses to a tfvars file.
kind: lesson
track: devops
block: G · Terraform
order: 55
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: A variable is an input with a type and an optional default, a local is a computed value, and an output is a result. Values are layered from defaults upward, and the command line wins over everything — but TF_VAR_ environment variables rank near the bottom, below any tfvars file.
faq:
  - question: What is the order of precedence for Terraform variables?
    answer: Defaults are lowest, then TF_VAR_ environment variables, then terraform.tfvars, then any auto tfvars files alphabetically, and finally -var-file and -var on the command line, where the last one named wins.
  - question: Does a TF_VAR_ environment variable override a tfvars file?
    answer: No, and this surprises nearly everyone. A terraform.tfvars or auto.tfvars file beats the environment variable. Only -var and -var-file on the command line beat a tfvars file.
  - question: What is the difference between a variable and a local?
    answer: A variable is an input that callers can set. A local is computed inside the configuration and cannot be set from outside, so it is for naming an expression you use more than once.
  - question: How do I stop a secret appearing in output?
    answer: Mark the variable or output sensitive, and Terraform redacts it in plan and output. It is still stored in plain text in the state file, so sensitive controls display and not storage.
  - question: Which tfvars files are loaded automatically?
    answer: terraform.tfvars, terraform.tfvars.json, and anything ending in .auto.tfvars or .auto.tfvars.json. Any other filename has to be passed explicitly with -var-file.
---

Three blocks carry data through a configuration: `variable` in, `local` around,
`output` out. The part worth measuring rather than assuming is **which value
wins** when the same variable is set in several places.

## The blocks at a glance

| Block | What it is |
| --- | --- |
| `variable` | An input. Settable from outside. |
| `local` | A computed value. **Not** settable from outside. |
| `output` | A result, printed and readable by other configurations |
| `data` | Something read from a provider rather than created |

## variable — declaring an input

```hcl
variable "environment" {
  description = "Which environment this is"
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production."
  }
}

variable "instance_count" {
  type    = number
  default = 2
}

variable "tags" {
  type    = map(string)
  default = {}
}

variable "db_password" {
  type      = string
  sensitive = true
}
```

| Argument | What it does |
| --- | --- |
| `type` | `string` `number` `bool` `list(...)` `map(...)` `object({...})` |
| `default` | Makes the variable optional |
| `description` | Documentation, shown in errors and docs |
| `sensitive` | Redact it from plan and output |
| `validation` | Reject bad values with your own message |
| `nullable = false` | Refuse an explicit null |

**A variable with no `default` is required**, and Terraform prompts for it
interactively — which hangs a pipeline, so always pass required variables
explicitly in automation.

**`validation` is underused and worth the three lines.** It turns "the apply
failed somewhere deep in a provider" into "environment must be staging or
production", at plan time.

## Why it works — the override order, measured

Terraform layers values from lowest priority to highest. The documented order
has one entry people consistently get wrong, so here it is measured by running
the real tool.

```python
import os, re, subprocess, tempfile

work = tempfile.mkdtemp()

def tf(*args, env=None):
    done = subprocess.run(["terraform", *args, "-no-color"], cwd=work,
                          capture_output=True, text=True,
                          env={**os.environ, **(env or {})})
    return (done.stdout + done.stderr).replace("\r\n", "\n")

def write(name, text):
    with open(os.path.join(work, name), "w", newline="\n") as fh:
        fh.write(text)

def remove(name):
    path = os.path.join(work, name)
    if os.path.exists(path):
        os.remove(path)

write("main.tf", '''variable "environment" {
  type    = string
  default = "from-default"
}

output "environment" {
  value = var.environment
}
''')
write("custom.tfvars", 'environment = "from--var-file"\n')
tf("init")

def winner(**kwargs):
    """Run a plan and report which source the value came from."""
    out = tf("plan", *kwargs.get("args", ()), env=kwargs.get("env"))
    line = [l for l in out.split("\n") if "environment =" in l][0]
    return line.split("=", 1)[1].strip()

print(f"{'sources present':54} value wins")
print("-" * 76)

print(f"{'default only':54} {winner()}")

write("terraform.tfvars", 'environment = "from-terraform.tfvars"\n')
print(f"{'+ terraform.tfvars':54} {winner()}")

write("extra.auto.tfvars", 'environment = "from-auto.tfvars"\n')
print(f"{'+ extra.auto.tfvars':54} {winner()}")

env = {"TF_VAR_environment": "from-TF_VAR_"}
print(f"{'+ TF_VAR_environment  <- note this one':54} {winner(env=env)}")

print(f"{'+ -var-file=custom.tfvars':54} "
      f"{winner(env=env, args=('-var-file=custom.tfvars',))}")

print(f"{'+ -var environment=from--var':54} "
      f"{winner(env=env, args=('-var-file=custom.tfvars', '-var', 'environment=from--var'))}")

# And with the files removed, the environment variable does take effect.
remove("terraform.tfvars")
remove("extra.auto.tfvars")
print(f"{'TF_VAR_ with no tfvars files present':54} {winner(env=env)}")

print()
print("So the real order, lowest priority first:")
for i, source in enumerate([
        "default in the variable block",
        "TF_VAR_<name> environment variable",
        "terraform.tfvars",
        "*.auto.tfvars, alphabetically",
        "-var-file and -var, last one named wins"], 1):
    print(f"  {i}. {source}")
print()
print("The surprise is line 2: an environment variable loses to any tfvars")
print("file. People reach for TF_VAR_ to override a committed file, and it")
print("silently does nothing.")
```

```output
sources present                                        value wins
----------------------------------------------------------------------------
default only                                           "from-default"
+ terraform.tfvars                                     "from-terraform.tfvars"
+ extra.auto.tfvars                                    "from-auto.tfvars"
+ TF_VAR_environment  <- note this one                 "from-auto.tfvars"
+ -var-file=custom.tfvars                              "from--var-file"
+ -var environment=from--var                           "from--var"
TF_VAR_ with no tfvars files present                   "from-TF_VAR_"

So the real order, lowest priority first:
  1. default in the variable block
  2. TF_VAR_<name> environment variable
  3. terraform.tfvars
  4. *.auto.tfvars, alphabetically
  5. -var-file and -var, last one named wins

The surprise is line 2: an environment variable loses to any tfvars
file. People reach for TF_VAR_ to override a committed file, and it
silently does nothing.
```

**Read line four of that table.** With `terraform.tfvars` and `extra.auto.tfvars`
present, setting `TF_VAR_environment` changed **nothing** — and the last row
proves the variable was being read, because once the files are removed it takes
effect.

That is the trap. `TF_VAR_` sits just above the default and **below every tfvars
file**, so using it to override a committed `terraform.tfvars` quietly fails. The
only things that beat a tfvars file are `-var-file` and `-var` on the command
line.

Note also that `.auto.tfvars` beats `terraform.tfvars`, and that multiple
`.auto.tfvars` files are loaded in alphabetical order — so `z.auto.tfvars` wins
over `a.auto.tfvars`, which is a filename deciding your configuration.

## locals — naming an expression

**What they do.** Compute a value once and reuse it. Not settable from outside.

```hcl
locals {
  name_prefix = "shop-${var.environment}"
  is_prod     = var.environment == "production"

  instance_type = local.is_prod ? "t3.large" : "t3.small"

  common_tags = {
    Environment = var.environment
    ManagedBy   = "terraform"
    Project     = "riverside-shop"
  }
}
```

Use a local when an expression appears more than once, or when a nested
conditional needs a name to be readable. Use a `variable` when a caller should be
able to change it.

## Expressions and functions

**What they do.** HCL has a small expression language and a large function
library. Here they are evaluated by the real `terraform console`:

```python
import os, subprocess, tempfile

work = tempfile.mkdtemp()
with open(os.path.join(work, "main.tf"), "w", newline="\n") as fh:
    fh.write('locals {\n  unused = 1\n}\n')
subprocess.run(["terraform", "init", "-no-color"], cwd=work, capture_output=True)

def console(expression):
    """Evaluate one expression the way terraform console does."""
    done = subprocess.run(["terraform", "console", "-no-color"], cwd=work,
                          input=expression, capture_output=True, text=True)
    return (done.stdout + done.stderr).replace("\r\n", "\n").strip()

expressions = [
    'upper("shop")',
    'length(["api", "web", "worker"])',
    'join("-", ["shop", "api", "prod"])',
    'lookup({dev = "t3.small", prod = "t3.large"}, "prod", "t3.micro")',
    'lookup({dev = "t3.small"}, "prod", "t3.micro")',
    'merge({owner = "platform"}, {tier = "backend"})',
    'cidrsubnet("10.0.0.0/16", 8, 3)',
    '[for name in ["api", "web"] : "shop-${name}"]',
    '{ for n in ["api", "web"] : n => upper(n) }',
    'coalesce("", null, "fallback")',
    'can(tonumber("12"))',
    'can(tonumber("abc"))',
]

for expression in expressions:
    result = console(expression).replace("\n", " ")
    result = " ".join(result.split())
    print(f"  {expression:58} -> {result}")
```

```output
  upper("shop")                                              -> "SHOP"
  length(["api", "web", "worker"])                           -> 3
  join("-", ["shop", "api", "prod"])                         -> "shop-api-prod"
  lookup({dev = "t3.small", prod = "t3.large"}, "prod", "t3.micro") -> "t3.large"
  lookup({dev = "t3.small"}, "prod", "t3.micro")             -> "t3.micro"
  merge({owner = "platform"}, {tier = "backend"})            -> { "owner" = "platform" "tier" = "backend" }
  cidrsubnet("10.0.0.0/16", 8, 3)                            -> "10.0.3.0/24"
  [for name in ["api", "web"] : "shop-${name}"]              -> [ "shop-api", "shop-web", ]
  { for n in ["api", "web"] : n => upper(n) }                -> { "api" = "API" "web" = "WEB" }
  coalesce("", null, "fallback")                             -> "fallback"
  can(tonumber("12"))                                        -> true
  can(tonumber("abc"))                                       -> false
```

The ones worth knowing from that list:

| Function | Why |
| --- | --- |
| `lookup(map, key, default)` | A map lookup that cannot fail |
| `merge(a, b)` | Combining tag maps, which you do constantly |
| `coalesce(...)` | The first non-empty value |
| `cidrsubnet(prefix, bits, n)` | Subnet arithmetic without doing it by hand |
| `can(expr)` / `try(expr, fallback)` | Handle an expression that might fail |
| `[for x in list : ...]` | Transform a list |
| `{ for x in list : k => v }` | Build a map from a list |

**`for` expressions are how you avoid repeating yourself** without reaching for
`count`, and they return a list or a map depending on the brackets — `[` for a
list, `{` for a map.

## output — returning a value

```hcl
output "server_name" {
  description = "The generated name of the server"
  value       = terraform_data.server.output.name
}

output "db_connection" {
  value     = "postgres://user:${var.db_password}@${local.db_host}/shop"
  sensitive = true
}
```

```bash
$ terraform output
server_name = "shop-staging"
db_connection = <sensitive>
$ terraform output -json | python -m json.tool
{
    "db_connection": {
        "sensitive": true,
        "type": "string",
        "value": "postgres://user:hunter2@db.internal/shop"
    },
    "server_name": {
        "sensitive": false,
        "type": "string",
        "value": "shop-staging"
    }
}
```

**`sensitive` hides it from the terminal and not from `-json`**, and not from
the state file, where it is stored in plain text. It prevents shoulder-surfing
and accidental pasting into a chat; it is not encryption. The state lesson covers
what that means in practice.

## Real-world scenarios

**"I set `TF_VAR_environment` and it had no effect."**

A `terraform.tfvars` or `.auto.tfvars` file is overriding it, as measured above.
Use `-var` to override a file, or remove the value from the file.

**"CI hangs waiting for input."**

A variable with no default and no value supplied — Terraform is prompting. Pass
it with `-var`, a `-var-file`, or `TF_VAR_`, and use `-input=false` in automation
so it fails fast instead of waiting forever.

**"Which values did this apply actually use?"**

Save the plan and read it: `terraform plan -out=tf.plan` then
`terraform show -json tf.plan`. The variables are in there, which is both useful
and the reason a plan file is sensitive.

**"We have the same tag block in forty resources."**

A `local` with `common_tags`, then `tags = merge(local.common_tags, { Name = ... })`
on each resource. Many providers also support `default_tags` on the provider
block, which applies them to everything automatically.

**"A bad value produced an incomprehensible provider error."**

Add a `validation` block to the variable. Turning a deep API error into a clear
message at plan time is three lines and saves the next person an hour.

**"Can a module read a variable from its parent automatically?"**

No. Module inputs are explicit — you pass each one. That verbosity is
deliberate, and it is why `local` blocks and well-named variables matter in
modules.

## Common mistakes

**Expecting `TF_VAR_` to beat a tfvars file.** It does not.

**Relying on `.auto.tfvars` load order.** It is alphabetical by filename, which
is a fragile thing to depend on.

**A required variable in automation with no `-input=false`.** The pipeline hangs
rather than failing.

**Treating `sensitive` as encryption.** It hides output; state still holds the
value in plain text.

**Using a `variable` where a `local` belongs.** If nobody should set it from
outside, a local says so.

**Skipping `validation`.** The error then arrives from the provider, far from
the cause.

## Practice

Your repository contains `terraform.tfvars` with `environment = "staging"`. You
want to deploy to production from your laptop, so you run:

```bash
$ export TF_VAR_environment=production
$ terraform plan
```

The plan shows staging resources. Why, and what are two correct fixes?

`TF_VAR_environment` ranks **below** `terraform.tfvars` in the precedence order,
so the committed file wins and the environment variable is ignored entirely. The
measurement above shows exactly this: the variable only took effect once the
tfvars files were removed.

Two fixes. The quick one is `terraform plan -var environment=production`, because
`-var` is the highest priority and beats every file. The better one is a
**per-environment values file** — `prod.tfvars` passed as
`-var-file=prod.tfvars` — so the intent is in a reviewable file rather than in
one person's shell.

There is a third thing worth doing regardless: a `validation` block on
`environment`, and separate state per environment. Overriding one variable from a
laptop is how a staging apply reaches production, and the state lesson covers why
keeping their state files apart is the real protection.
