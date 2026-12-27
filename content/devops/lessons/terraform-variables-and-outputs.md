---
title: Terraform variables, outputs and expressions
description: Variables, locals, outputs and the function language, with the real override order measured — including the surprise that TF_VAR_ loses to a tfvars file.
kind: lesson
track: devops
block: G · Terraform
order: 55
runtime: terraform
version: Terraform 1.15
tested: yes
reviewed: 2026-12-27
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

On this page you will learn how to:

- declare a typed input, with a default, a description and a `validation` block
- name a repeated expression with a `local`, and know when not to
- read the real precedence order — and why `TF_VAR_` loses to a tfvars file
- use the handful of functions and `for` expressions you will actually reach for
- mark a value `sensitive`, and understand what that does not protect

:::syntax
```hcl
variable "<name>" {
  type    = string
  default = "<value>"
}
```

A `default` makes the variable optional. Without one it is required, and
Terraform will prompt for it.
:::

## The blocks at a glance

| Block | What it is |
| --- | --- |
| `variable` | An input. Settable from outside. |
| `local` | A computed value. **Not** settable from outside. |
| `output` | A result, printed and readable by other configurations |
| `data` | Something read from a provider rather than created |

| Argument on `variable` | What it does |
| --- | --- |
| `type` | `string` `number` `bool` `list(...)` `map(...)` `object({...})` |
| `default` | Makes the variable optional |
| `description` | Documentation, shown in errors and docs |
| `sensitive` | Redact it from plan and output |
| `validation` | Reject bad values with your own message |
| `nullable = false` | Refuse an explicit null |

:::warning
A variable with no `default` is required, and Terraform prompts for it
interactively — which hangs a pipeline. Always pass required variables explicitly
in automation, and add `-input=false` so a missing one fails fast.
:::

## Why it works — the override order, measured

Terraform layers values from lowest priority to highest. One entry in that order
is consistently got wrong, so here it is measured. One source is added at a time,
with an apply after each:


```terraform
cat > main.tf <<'HCL'
variable "environment" {
  type    = string
  default = "from-default"
}

output "environment" {
  value = var.environment
}
HCL
terraform init
terraform apply -auto-approve
printf 'environment = "from-terraform.tfvars"\n' > terraform.tfvars
terraform apply -auto-approve
printf 'environment = "from-auto.tfvars"\n' > extra.auto.tfvars
terraform apply -auto-approve
TF_VAR_environment=from-TF_VAR_ terraform apply -auto-approve
printf 'environment = "from--var-file"\n' > custom.tfvars
terraform apply -auto-approve -var-file=custom.tfvars
terraform apply -auto-approve -var environment=from--var
rm terraform.tfvars extra.auto.tfvars
TF_VAR_environment=from-TF_VAR_ terraform apply -auto-approve
```

```output
$ cat > main.tf <<'HCL'
variable "environment" {
  type    = string
  default = "from-default"
}

output "environment" {
  value = var.environment
}
HCL
$ terraform init
Initializing provider plugins found in the configuration...

Initializing the backend...



Terraform has been successfully initialized!

You may now begin working with Terraform. Try running "terraform plan" to see
any changes that are required for your infrastructure. All Terraform commands
should now work.

If you ever set or change modules or backend configuration for Terraform,
rerun this command to reinitialize your working directory. If you forget, other
commands will detect it and remind you to do so if necessary.
$ terraform apply -auto-approve

Changes to Outputs:
  + environment = "from-default"

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "from-default"
$ printf 'environment = "from-terraform.tfvars"\n' > terraform.tfvars
$ terraform apply -auto-approve

Changes to Outputs:
  ~ environment = "from-default" -> "from-terraform.tfvars"

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "from-terraform.tfvars"
$ printf 'environment = "from-auto.tfvars"\n' > extra.auto.tfvars
$ terraform apply -auto-approve

Changes to Outputs:
  ~ environment = "from-terraform.tfvars" -> "from-auto.tfvars"

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "from-auto.tfvars"
$ TF_VAR_environment=from-TF_VAR_ terraform apply -auto-approve

No changes. Your infrastructure matches the configuration.

Terraform has compared your real infrastructure against your configuration
and found no differences, so no changes are needed.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "from-auto.tfvars"
$ printf 'environment = "from--var-file"\n' > custom.tfvars
$ terraform apply -auto-approve -var-file=custom.tfvars

Changes to Outputs:
  ~ environment = "from-auto.tfvars" -> "from--var-file"

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "from--var-file"
$ terraform apply -auto-approve -var environment=from--var

Changes to Outputs:
  ~ environment = "from--var-file" -> "from--var"

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "from--var"
$ rm terraform.tfvars extra.auto.tfvars
$ TF_VAR_environment=from-TF_VAR_ terraform apply -auto-approve

Changes to Outputs:
  ~ environment = "from--var" -> "from-TF_VAR_"

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "from-TF_VAR_"
```

Follow the `environment = ` line after each apply:

| Sources present | Value that won |
| --- | --- |
| `default` only | `from-default` |
| `+ terraform.tfvars` | `from-terraform.tfvars` |
| `+ extra.auto.tfvars` | `from-auto.tfvars` |
| `+ TF_VAR_environment` | `from-auto.tfvars` — **unchanged** |
| `+ -var-file=custom.tfvars` | `from--var-file` |
| `+ -var environment=...` | `from--var` |
| tfvars files removed, `TF_VAR_` still set | `from-TF_VAR_` |

So the real order, lowest priority first:

| Priority | Source | Notes |
| --- | --- | --- |
| 1 — lowest | `default` in the `variable` block | Used only when nothing else sets the value |
| 2 | `TF_VAR_<name>` environment variable | **Loses to every tfvars file.** This is the one people get wrong |
| 3 | `terraform.tfvars` | Loaded automatically, along with `terraform.tfvars.json` |
| 4 | `*.auto.tfvars` | Loaded automatically, **alphabetically** — so `z.auto.tfvars` beats `a.auto.tfvars` |
| 5 — highest | `-var-file` and `-var` | Command line. The last one named wins |

:::warning
Read the fourth row. With `terraform.tfvars` and `extra.auto.tfvars` present,
setting `TF_VAR_environment` changed nothing — the apply printed no change at
all. The last row proves the variable was being read, because once the files are
removed it takes effect. Using `TF_VAR_` to override a committed `terraform.tfvars`
quietly fails.
:::

:::note
A filename deciding your configuration is a fragile arrangement. If you have more
than one `.auto.tfvars` file, prefer one explicit `-var-file` per environment.
:::

## validation and sensitive

**What they do.** `validation` rejects a bad value with your own message, at plan
time. `sensitive` redacts a value from the terminal.


```terraform
cat > main.tf <<'HCL'
variable "environment" {
  description = "Which environment this is"
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production."
  }
}

variable "db_password" {
  type      = string
  sensitive = true
  default   = "hunter2"
}

output "environment" {
  value = var.environment
}

output "password" {
  value     = var.db_password
  sensitive = true
}
HCL
terraform init
terraform apply -auto-approve -var environment=prod
terraform apply -auto-approve
terraform output
terraform output -raw password
```

```output
$ cat > main.tf <<'HCL'
variable "environment" {
  description = "Which environment this is"
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production."
  }
}

variable "db_password" {
  type      = string
  sensitive = true
  default   = "hunter2"
}

output "environment" {
  value = var.environment
}

output "password" {
  value     = var.db_password
  sensitive = true
}
HCL
$ terraform init
Initializing provider plugins found in the configuration...

Initializing the backend...



Terraform has been successfully initialized!

You may now begin working with Terraform. Try running "terraform plan" to see
any changes that are required for your infrastructure. All Terraform commands
should now work.

If you ever set or change modules or backend configuration for Terraform,
rerun this command to reinitialize your working directory. If you forget, other
commands will detect it and remind you to do so if necessary.
$ terraform apply -auto-approve -var environment=prod

Changes to Outputs:
  + password = (sensitive value)

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.
╷
│ Error: Invalid value for variable
│
│   on main.tf line 1:
│    1: variable "environment" {
│     ├────────────────
│     │ var.environment is "prod"
│
│ environment must be staging or production.
│
│ This was checked by the validation rule at main.tf:6,3-13.
╵
$ terraform apply -auto-approve

Changes to Outputs:
  + environment = "staging"
  + password    = (sensitive value)

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

environment = "staging"
password = <sensitive>
$ terraform output
environment = "staging"
password = <sensitive>
$ terraform output -raw password
hunter2
```

Three things that output settles.

**`validation` fired before anything else happened.** The message is the one
written in the variable block. Terraform also named the rule's own location,
`main.tf:6,3-13`, and the offending value.

:::tip
`validation` is underused and worth the three lines. It turns "the apply failed
somewhere deep in a provider" into "environment must be staging or production",
at plan time.
:::

**`sensitive` redacted the value everywhere it would be displayed** — as
`(sensitive value)` in the plan and `<sensitive>` in the outputs.

**`terraform output -raw password` printed `hunter2` in plain text.** That is the
whole limit of `sensitive` in one line.

:::warning
`sensitive` hides the value from the terminal. It does not hide it from `-raw`,
from `-json`, or from the state file, where it sits in plain text.

It prevents shoulder-surfing and accidental pasting into a chat. It is not
encryption.
:::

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

| | `variable` | `local` |
| --- | --- | --- |
| Settable from outside | Yes | No |
| Has a type and validation | Yes | No — it is whatever the expression returns |
| Use it when | A caller should be able to change it | An expression appears more than once |
| Appears in `-var` and tfvars | Yes | Never |

## Expressions and functions

**What they do.** HCL has a small expression language and a large function
library. Here are the ones worth knowing, each evaluated by Terraform itself. The
outputs are named `a_` to `l_` so the printed order matches the listing:


```terraform
cat > main.tf <<'HCL'
locals {
  instance_types = { dev = "t3.small", prod = "t3.large" }
  services       = ["api", "web"]
}

output "a_upper"        { value = upper("shop") }
output "b_length"       { value = length(["api", "web", "worker"]) }
output "c_join"         { value = join("-", ["shop", "api", "prod"]) }
output "d_lookup_hit"   { value = lookup(local.instance_types, "prod", "t3.micro") }
output "e_lookup_miss"  { value = lookup({ dev = "t3.small" }, "prod", "t3.micro") }
output "f_merge"        { value = merge({ owner = "platform" }, { tier = "backend" }) }
output "g_cidrsubnet"   { value = cidrsubnet("10.0.0.0/16", 8, 3) }
output "h_for_list"     { value = [for name in local.services : "shop-${name}"] }
output "i_for_map"      { value = { for n in local.services : n => upper(n) } }
output "j_coalesce"     { value = coalesce("", null, "fallback") }
output "k_can_number"   { value = can(tonumber("12")) }
output "l_can_not"      { value = can(tonumber("abc")) }
HCL
terraform init
terraform apply -auto-approve
```

```output
$ cat > main.tf <<'HCL'
locals {
  instance_types = { dev = "t3.small", prod = "t3.large" }
  services       = ["api", "web"]
}

output "a_upper"        { value = upper("shop") }
output "b_length"       { value = length(["api", "web", "worker"]) }
output "c_join"         { value = join("-", ["shop", "api", "prod"]) }
output "d_lookup_hit"   { value = lookup(local.instance_types, "prod", "t3.micro") }
output "e_lookup_miss"  { value = lookup({ dev = "t3.small" }, "prod", "t3.micro") }
output "f_merge"        { value = merge({ owner = "platform" }, { tier = "backend" }) }
output "g_cidrsubnet"   { value = cidrsubnet("10.0.0.0/16", 8, 3) }
output "h_for_list"     { value = [for name in local.services : "shop-${name}"] }
output "i_for_map"      { value = { for n in local.services : n => upper(n) } }
output "j_coalesce"     { value = coalesce("", null, "fallback") }
output "k_can_number"   { value = can(tonumber("12")) }
output "l_can_not"      { value = can(tonumber("abc")) }
HCL
$ terraform init
Initializing provider plugins found in the configuration...

Initializing the backend...



Terraform has been successfully initialized!

You may now begin working with Terraform. Try running "terraform plan" to see
any changes that are required for your infrastructure. All Terraform commands
should now work.

If you ever set or change modules or backend configuration for Terraform,
rerun this command to reinitialize your working directory. If you forget, other
commands will detect it and remind you to do so if necessary.
$ terraform apply -auto-approve

Changes to Outputs:
  + a_upper       = "SHOP"
  + b_length      = 3
  + c_join        = "shop-api-prod"
  + d_lookup_hit  = "t3.large"
  + e_lookup_miss = "t3.micro"
  + f_merge       = {
      + owner = "platform"
      + tier  = "backend"
    }
  + g_cidrsubnet  = "10.0.3.0/24"
  + h_for_list    = [
      + "shop-api",
      + "shop-web",
    ]
  + i_for_map     = {
      + api = "API"
      + web = "WEB"
    }
  + j_coalesce    = "fallback"
  + k_can_number  = true
  + l_can_not     = false

You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

Apply complete! Resources: 0 added, 0 changed, 0 destroyed.

Outputs:

a_upper = "SHOP"
b_length = 3
c_join = "shop-api-prod"
d_lookup_hit = "t3.large"
e_lookup_miss = "t3.micro"
f_merge = {
  "owner" = "platform"
  "tier" = "backend"
}
g_cidrsubnet = "10.0.3.0/24"
h_for_list = [
  "shop-api",
  "shop-web",
]
i_for_map = {
  "api" = "API"
  "web" = "WEB"
}
j_coalesce = "fallback"
k_can_number = true
l_can_not = false
```

The ones worth remembering from that list:

| Function | Why |
| --- | --- |
| `lookup(map, key, default)` | A map lookup that cannot fail |
| `merge(a, b)` | Combining tag maps, which you do constantly |
| `coalesce(...)` | The first non-empty value |
| `cidrsubnet(prefix, bits, n)` | Subnet arithmetic without doing it by hand |
| `can(expr)` / `try(expr, fallback)` | Handle an expression that might fail |
| `[for x in list : ...]` | Transform a list |
| `{ for x in list : k => v }` | Build a map from a list |

:::note
`for` expressions are how you avoid repeating yourself without reaching for
`count`. They return a list or a map depending on the brackets: `[` for a list,
`{` for a map. Both appear in the output above.
:::

## Real-world scenarios

**"I set `TF_VAR_environment` and it had no effect."**

A `terraform.tfvars` or `.auto.tfvars` file is overriding it, as measured above.
Use `-var` to override a file, or remove the value from the file.

**"CI hangs waiting for input."**

A variable with no default and no value supplied, so Terraform is prompting. Pass
it with `-var`, a `-var-file`, or `TF_VAR_`, and use `-input=false` in automation.

**"Which values did this apply actually use?"**

Save the plan and read it: `terraform plan -out=tf.plan` then
`terraform show -json tf.plan`. The variables are in there, which is both useful
and the reason a plan file is sensitive.

**"We have the same tag block in forty resources."**

A `local` with `common_tags`, then `tags = merge(local.common_tags, { Name = ... })`
on each resource. Many providers also support `default_tags` on the provider
block.

**"A bad value produced an incomprehensible provider error."**

Add a `validation` block to the variable, as above. Turning a deep API error into
a clear message at plan time is three lines.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `TF_VAR_` to beat a tfvars file | The committed file wins and the environment variable is ignored entirely | `-var` or `-var-file` on the command line, or remove the value from the file |
| Relying on `.auto.tfvars` load order | A filename decides your configuration — `z.auto.tfvars` beats `a.auto.tfvars` | Use one explicit `-var-file` per environment |
| A required variable in automation with no `-input=false` | The pipeline hangs on a prompt nobody can answer | Pass every required variable, and add `-input=false` |
| Treating `sensitive` as encryption | The value is still in `terraform output -raw`, in `-json`, and in state in plain text | Use it to prevent shoulder-surfing; protect state separately |
| Using a `variable` where a `local` belongs | Callers can set something nobody should be able to set | A `local` says "computed here, not an input" |
| Skipping `validation` | The error arrives from the provider API, far from the cause | Three lines of `validation` with your own `error_message` |
| Repeating the same tag block in every resource | Forty places to edit, and one of them is always missed | One `local` of `common_tags`, then `merge(...)` |

## Practice

Your repository contains `terraform.tfvars` with `environment = "staging"`. You
want to deploy to production from your laptop, so you run:

```bash
$ export TF_VAR_environment=production
$ terraform plan
```

The plan shows staging resources. Why, and what are two correct fixes?

`TF_VAR_environment` ranks **below** `terraform.tfvars` in the precedence order,
so the committed file wins and the environment variable is ignored entirely.

The measurement above shows exactly this. The variable only took effect once the
tfvars files were removed.

Two fixes. The quick one is `terraform plan -var environment=production`, because
the command line beats every file. The durable one is a `-var-file` per
environment — `prod.tfvars`, `staging.tfvars` — passed explicitly, with nothing
loaded automatically by filename.

The second is better because it leaves a record. A reviewer can see which file was
applied; nobody can see an environment variable that was exported in somebody
else's shell.

:::keypoints
- Precedence, lowest first: `default`, `TF_VAR_`, `terraform.tfvars`, `*.auto.tfvars`, then `-var-file` and `-var`.
- `TF_VAR_` **loses** to any tfvars file. Measured above, and it is the one people get wrong.
- `.auto.tfvars` files load alphabetically, so a filename decides the result.
- A variable with no default prompts, which hangs a pipeline. Use `-input=false`.
- `validation` turns a deep provider error into your own message at plan time.
- `sensitive` hides a value from the terminal, not from `-raw`, `-json` or state.
:::
