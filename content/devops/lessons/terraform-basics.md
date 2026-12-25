---
title: Terraform basics — commands with examples
description: init, validate, plan, apply and destroy, each with real output. What a provider and a resource are, and why plan is the command that matters.
kind: lesson
track: devops
block: G · Terraform
order: 54
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: Write resources in .tf files, run terraform init once to prepare the directory, then plan to see what would change and apply to make it happen. A plan names every create, change and destroy before anything is touched, which is what makes Terraform safe to run.
faq:
  - question: When do I need to run terraform init again?
    answer: After adding or changing a provider, a module source, or the backend. Terraform tells you when it is needed, and other commands refuse to run until you do it. Running it again is harmless.
  - question: What is the difference between plan and apply?
    answer: plan computes what would change and prints it without touching anything. apply computes the same thing and then does it. apply shows you the plan and asks for confirmation unless you pass -auto-approve.
  - question: What is a provider?
    answer: A plugin that knows how to talk to one API — AWS, Azure, Kubernetes, GitHub. Terraform core knows nothing about any cloud; the provider translates your resource blocks into API calls.
  - question: Why does apply ask me to type yes?
    answer: Because it is about to change real infrastructure. The prompt shows the plan first so you can read what will happen. In automation you pass -auto-approve, which is safe only if a reviewed plan file is being applied.
  - question: Does terraform destroy delete everything in my account?
    answer: No, only what is in this configuration's state. Anything created outside Terraform is invisible to it and is left alone, which cuts both ways.
---

Terraform reads `.tf` files describing what should exist, works out the
difference from what does exist, and makes the change.

Everything below was really run. The examples use Terraform's **built-in**
`terraform_data` resource, so they need no cloud account and no credentials —
the mechanics are identical with a real provider.

On this page you will learn how to:

- run the loop — `init`, `validate`, `plan`, `apply`, `destroy`
- read a plan: the symbols, and the line to look at first
- tell the cheap checks that need no credentials from the one that does
- save a plan so `apply` runs exactly what was reviewed
- pin a provider version and know why the lock file is committed

:::syntax
```bash
terraform init      # once per directory, and after changing providers
terraform plan      # show what would change
terraform apply     # make it happen
```

`plan` changes nothing. Only `apply` touches real infrastructure.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `terraform init` | Prepare the directory: providers, modules, backend |
| `terraform fmt` | Rewrite files in the canonical style |
| `terraform fmt -diff` | Show what it would change |
| `terraform validate` | Check the configuration is internally consistent |
| `terraform plan` | **Show what would change. Changes nothing.** |
| `terraform plan -out=tf.plan` | Save the plan so `apply` cannot drift from it |
| `terraform apply` | Show the plan, ask, then make the change |
| `terraform apply -auto-approve` | Skip the prompt |
| `terraform destroy` | Remove everything in this state |
| `terraform output` | Print the output values |

## A configuration

```hcl
variable "environment" {
  description = "Which environment this is"
  type        = string
  default     = "staging"
}

variable "replicas" {
  type    = number
  default = 2
}

locals {
  name     = "shop-${var.environment}"
  is_prod  = var.environment == "production"
  replicas = local.is_prod ? 6 : var.replicas
}

resource "terraform_data" "server" {
  input = {
    name     = local.name
    replicas = local.replicas
  }
}

output "server_name" {
  value = terraform_data.server.output.name
}
```

Four block types, and they are most of the language:

| Block | What it is |
| --- | --- |
| `variable` | An input. Has a type, an optional default, a description. |
| `local` | A computed value, named once and reused |
| `resource` | **A thing that should exist.** `<type>.<name>` is its address. |
| `output` | A value to print, or to hand to another configuration |
| `provider` | Configuration for a plugin — region, credentials |
| `data` | Something to *read* rather than create |
| `module` | A reusable group of resources |

:::note
`resource "terraform_data" "server"` reads as type then name. Together they make
the address `terraform_data.server`, which is how you refer to it everywhere
else — in other resources, in state commands, in plan output.
:::

## Why it works — the init, plan, apply loop

Here is the whole cycle, run for real.

```python
import os, re, subprocess, tempfile

work = tempfile.mkdtemp()

# Resource ids and the state lineage are random UUIDs, so they are masked --
# yours will differ, and nothing about them is meaningful to read.
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

def tf(*args):
    """Run terraform with colour off, so no escape codes land in the output."""
    done = subprocess.run(["terraform", *args, "-no-color"], cwd=work,
                          capture_output=True, text=True)
    return UUID.sub("<uuid>", (done.stdout + done.stderr)
                    .replace("\r\n", "\n").rstrip())

with open(os.path.join(work, "main.tf"), "w", newline="\n") as fh:
    fh.write('''variable "environment" {
  type    = string
  default = "staging"
}

locals {
  name = "shop-${var.environment}"
}

resource "terraform_data" "server" {
  input = {
    name     = local.name
    replicas = 2
  }
}

output "server_name" {
  value = terraform_data.server.output.name
}
''')

print("$ terraform init")
print(tf("init").split("\n\n")[0])          # just the provider lines

print("\n$ terraform validate")
print(tf("validate"))

print("\n$ terraform plan")
plan = tf("plan")
print(plan.split("─")[0].rstrip())          # drop the trailing note

print("\n$ terraform apply -auto-approve")
apply = tf("apply", "-auto-approve")
print("\n".join(apply.split("\n")[-6:]))    # the tail: what it did

print("\n$ terraform output")
print(tf("output"))

print("\n$ terraform plan        # run again, with nothing changed")
again = tf("plan")
print([l for l in again.split("\n") if "No changes" in l or "up to date" in l][0])

print("\n$ terraform destroy -auto-approve")
print("\n".join(tf("destroy", "-auto-approve").split("\n")[-2:]))
```

```output
$ terraform init
Initializing provider plugins found in the configuration...
- terraform.io/builtin/terraform is built in to Terraform

$ terraform validate
Success! The configuration is valid.

$ terraform plan

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # terraform_data.server will be created
  + resource "terraform_data" "server" {
      + id     = (known after apply)
      + input  = {
          + name     = "shop-staging"
          + replicas = 2
        }
      + output = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.

Changes to Outputs:
  + server_name = (known after apply)

$ terraform apply -auto-approve

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.

Outputs:

server_name = "shop-staging"

$ terraform output
server_name = "shop-staging"

$ terraform plan        # run again, with nothing changed
No changes. Your infrastructure matches the configuration.

$ terraform destroy -auto-approve

Destroy complete! Resources: 1 destroyed.
```

Five things to read off that.

| Line in the output | What it tells you |
| --- | --- |
| `- terraform.io/builtin/terraform is built in to Terraform` | `init` reports the providers. Here it is the built-in one, so nothing was downloaded; with a real provider this is where the plugin is fetched and pinned |
| `Plan: 1 to add, 0 to change, 0 to destroy.` | The line to read first. Any number in the destroy column on a production plan deserves a pause |
| `No changes. Your infrastructure matches the configuration.` | Idempotence. The second run compares the same configuration against state that now matches it, and finds nothing to do |
| `Destroy complete! Resources: 1 destroyed.` | `destroy` removed exactly what was in state — not everything in the account |

The fifth is the symbols, and they are worth learning:

| Symbol | Meaning |
| --- | --- |
| `+ create` | Will be created |
| `~ update in-place` | Will be changed without being replaced |
| `-/+ destroy and then create replacement` | **Will be destroyed and recreated** |
| `- destroy` | Will be removed |
| `(known after apply)` | The value does not exist yet |

:::warning
`terraform destroy` removes everything in this configuration's state, and there
is no undo. Anything created outside Terraform is left alone, which cuts both
ways. Treat a destroy count you did not expect as a stop signal until you can
name every line in it.
:::

## fmt and validate — the cheap checks

**What they do.** `fmt` fixes formatting; `validate` catches configuration
errors. Both are fast enough to run on every save.

```python
import os, subprocess, tempfile

work = tempfile.mkdtemp()

def tf(*args):
    done = subprocess.run(["terraform", *args], cwd=work,
                          capture_output=True, text=True)
    return (done.stdout + done.stderr).replace("\r\n", "\n").rstrip()

with open(os.path.join(work, "bad.tf"), "w", newline="\n") as fh:
    fh.write('variable   "x"  {\n type=string\n    default   =  "a"\n}\n')

print("$ terraform fmt -diff")
print(tf("fmt", "-diff", "-no-color"))

# Now a configuration that is formatted fine and refers to a variable
# that was never declared.
with open(os.path.join(work, "bad.tf"), "w", newline="\n") as fh:
    fh.write('resource "terraform_data" "a" {\n  input = var.missing\n}\n')
subprocess.run(["terraform", "init", "-no-color"], cwd=work, capture_output=True)

print("\n$ terraform validate")
print(tf("validate", "-no-color"))
```

```output
$ terraform fmt -diff
bad.tf
--- old/bad.tf
+++ new/bad.tf
@@ -1,4 +1,4 @@
-variable   "x"  {
- type=string
-    default   =  "a"
+variable "x" {
+  type    = string
+  default = "a"
 }

$ terraform validate

Error: Reference to undeclared input variable

  on bad.tf line 2, in resource "terraform_data" "a":
   2:   input = var.missing

An input variable with the name "missing" has not been declared. This
variable can be declared with a variable "missing" {} block.
```

| Check | Needs credentials | Catches | Cannot catch |
| --- | --- | --- | --- |
| `terraform fmt` | No | Whitespace and alignment, so a later diff shows only real changes | Everything else |
| `terraform validate` | No | Undeclared references, wrong types, missing required arguments — with file, line and what to do | Anything needing the provider's API |
| `terraform plan` | **Yes** | A bucket name already taken, a quota, an invalid region | Failures that only a real apply produces |

:::tip
Run `terraform fmt -check -recursive` in CI to fail a build on unformatted
files. It costs a second and keeps whitespace out of every later diff.
:::

## Saving a plan

**What it does.** Writes the plan to a file so `apply` executes exactly that,
rather than recomputing.

```bash
$ terraform plan -out=tf.plan
$ terraform apply tf.plan
```

:::tip
This is the right shape for a pipeline. Between a plan and an apply, somebody
else could change something — applying a saved plan means what was reviewed is
what happens, and Terraform refuses the apply if state has moved underneath it.
:::

:::warning
A saved plan file contains your values in plain text, including anything
sensitive. Handle `tf.plan` like a secret, and never publish it as a build
artefact.
:::

## Providers — the part that needs the internet

A real configuration names a provider, and `init` downloads it:

```hcl
terraform {
  required_version = ">= 1.9"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = "eu-west-1"
}

resource "aws_s3_bucket" "backups" {
  bucket = "riverside-shop-backups"
}
```

```bash
$ terraform init
Initializing the backend...
Initializing provider plugins...
- Finding hashicorp/aws versions matching "~> 5.0"...
- Installing hashicorp/aws v5.82.2...
- Installed hashicorp/aws v5.82.2 (signed by HashiCorp)

Terraform has created a lock file .terraform.lock.hcl to record the provider
selections it made above. Include this file in your version control repository

Terraform has been successfully initialized!
```

| File or setting | What it pins | What goes wrong without it |
| --- | --- | --- |
| `.terraform.lock.hcl` | Exact provider versions and their checksums | `~> 5.0` resolves to a newer patch release on a colleague's laptop and produces a different plan |
| `required_version` | The Terraform version allowed to run this configuration | A newer Terraform writes a state file an older one refuses to read |
| `version = "~> 5.0"` | The provider range `init` may choose from | `init` takes the newest major version and the configuration stops matching the provider |

:::warning
Commit `.terraform.lock.hcl`. It is the only thing making every machine and
every CI run use the same plugin, and discovering that a colleague upgraded by
finding your state unreadable is an unpleasant way to learn this.
:::

## Real-world scenarios

**"`terraform plan` says it needs init."**

```text
Error: Inconsistent dependency lock file
...
Please run "terraform init".
```

A provider or module changed. Run `init` again; it is cheap and safe.

**"Apply failed halfway and now some resources exist and some do not."**

Normal and recoverable. Terraform recorded everything it created before the
failure, so the next `plan` proposes only the remainder. Fix the cause and apply
again — do **not** start deleting things by hand, because that makes state and
reality disagree.

**"The plan is enormous and I cannot read it."**

Narrow it. `terraform plan -target=aws_instance.api` plans one resource, which
is a debugging tool rather than a deploy practice. For review, save the plan and
read it as a file, or use `terraform show -json tf.plan` and filter.

**"Someone ran apply from their laptop and nobody knows what changed."**

That is the argument for applying only from CI. The immediate answer is
`terraform show` for current state, and your provider's audit log for who did
what.

**"`validate` passes but `apply` fails on a name that is already taken."**

`validate` never contacts the API. Only `plan` and `apply` do, which is why a
plan with real credentials is part of review.

**"Can I see what Terraform will do as machine-readable output?"**

```bash
$ terraform plan -out=tf.plan
$ terraform show -json tf.plan > plan.json
```

That JSON is what policy tools read to approve or block a change — "no plan may
destroy a database" is a rule you can enforce mechanically from it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Not committing `.terraform.lock.hcl` | Provider versions differ between machines, so the same files produce different plans | Commit the lock file; it pins versions and checksums |
| Running `apply` without reading the plan | The destroy count — the whole point of the plan — goes unread | Read `Plan: N to add, N to change, N to destroy` every time |
| Using `-target` as a normal workflow | Part of the configuration is applied and state is left partially reconciled | Keep `-target` for debugging; apply the whole configuration |
| Treating `validate` as a safety check | It passes, then `apply` fails on a name already taken or a quota | `validate` never contacts the API — a `plan` with real credentials is the check |
| Publishing a saved plan file | Values, including sensitive ones, are readable in plain text | Treat `tf.plan` as a secret; do not upload it as a build artefact |
| Not pinning `required_version` | A colleague's newer Terraform writes state an older one refuses to read | Set `required_version` in the `terraform` block |
| Deleting resources by hand after a failed apply | State and reality disagree, and the next plan is nonsense | Fix the cause and apply again — Terraform recorded what it already created |

## Practice

You run `terraform plan` and it ends with:

```text
Plan: 2 to add, 1 to change, 3 to destroy.
```

You expected to add two things and change one. What do you do?

**Stop and read the destroy section.** Three destroys you did not expect is the
single most important signal a plan can give you, and the plan lists each one
with a reason — look for `# ... will be destroyed` and the `#` comment
underneath, which says *why*.

Three usual causes. A resource was **renamed** in the configuration, so
Terraform sees the old address disappearing and a new one arriving — fixed with
a `moved` block or `terraform state mv`, covered in the state lesson. A change
**forces replacement**, which the plan marks `-/+` rather than `-`. Or something
was **removed from the configuration** by an edit nobody meant to make, which a
`git diff` of the `.tf` files will show in seconds.

Until you can name which of those it is, do not apply. And this is exactly why
`plan -out` plus review exists: the destroy count is reviewable evidence, and
applying a saved plan guarantees the thing you read is the thing that runs.

:::keypoints
- `init` prepares a directory, `plan` shows what would change, `apply` does it, `destroy` removes what is in state.
- Read `Plan: N to add, N to change, N to destroy` first — the destroy column is the one that bites.
- `fmt` and `validate` need no credentials and catch no API errors; only `plan` talks to the provider.
- `plan -out=tf.plan` then `apply tf.plan` guarantees the reviewed plan is the applied plan.
- Commit `.terraform.lock.hcl` and pin `required_version`, or machines resolve different versions.
- A saved plan file holds your values in plain text — never publish it as a build artefact.
:::
