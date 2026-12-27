---
title: Terraform basics — commands with examples
description: init, validate, plan, apply and destroy, each with real output. What a provider and a resource are, and why plan is the command that matters.
kind: lesson
track: devops
block: G · Terraform
order: 54
runtime: terraform
version: Terraform 1.15
tested: yes
reviewed: 2026-12-26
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

On this page you will learn how to:

- run the loop — `init`, `plan`, `apply`, `destroy`
- read a plan: the symbols, and the line to look at first
- tell the cheap checks that need no credentials from the one that does
- save a plan so `apply` runs exactly what was reviewed
- pin a provider version and know why the lock file is committed

:::note
Everything with captured output below was really run. The examples use
Terraform's **built-in** `terraform_data` resource, so they need no cloud
account and no credentials. The mechanics are identical with a real provider.
The provider section near the end is a transcript, because downloading a plugin
needs the internet.
:::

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
| `terraform fmt -diff` | Show what the formatter would change |
| `terraform validate` | Check the configuration is internally consistent |
| `terraform plan` | **Show what would change. Changes nothing.** |
| `terraform plan -out=tf.plan` | Save the plan so `apply` cannot drift from it |
| `terraform apply` | Show the plan, ask, then make the change |
| `terraform apply -auto-approve` | Skip the prompt |
| `terraform destroy` | Remove everything in this state |
| `terraform output` | Print the output values |

## The block types

| Block | What it is |
| --- | --- |
| `variable` | An input. Has a type, an optional default, a description. |
| `locals` | Computed values, named once and reused |
| `resource` | **A thing that should exist.** `<type>.<name>` is its address. |
| `output` | A value to print, or to hand to another configuration |
| `provider` | Configuration for a plugin — region, credentials |
| `data` | Something to *read* rather than create |
| `module` | A reusable group of resources |

:::note
`resource "terraform_data" "server"` reads as type then name. Together they make
the address `terraform_data.server`. That address is how you refer to it
everywhere else: in other resources, in state commands, in plan output.
:::

## Why it works — the init, plan, apply loop

Here is the whole loop against a real configuration, start to finish:


```terraform
cat > main.tf <<'HCL'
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
HCL
terraform init
terraform plan
terraform apply -auto-approve
terraform output
terraform plan
terraform destroy -auto-approve
```

```output
$ cat > main.tf <<'HCL'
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
HCL
$ terraform init
Initializing provider plugins found in the configuration...
- terraform.io/builtin/terraform is built in to Terraform

Initializing the backend...



Terraform has been successfully initialized!

You may now begin working with Terraform. Try running "terraform plan" to see
any changes that are required for your infrastructure. All Terraform commands
should now work.

If you ever set or change modules or backend configuration for Terraform,
rerun this command to reinitialize your working directory. If you forget, other
commands will detect it and remind you to do so if necessary.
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

─────────────────────────────────────────────────────────────────────────────

Note: You didn't use the -out option to save this plan, so Terraform can't
guarantee to take exactly these actions if you run "terraform apply" now.
$ terraform apply -auto-approve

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
terraform_data.server: Creating...
terraform_data.server: Creation complete after ...s [id=...]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.

Outputs:

server_name = "shop-staging"
$ terraform output
server_name = "shop-staging"
$ terraform plan
terraform_data.server: Refreshing state... [id=...]

No changes. Your infrastructure matches the configuration.

Terraform has compared your real infrastructure against your configuration
and found no differences, so no changes are needed.
$ terraform destroy -auto-approve
terraform_data.server: Refreshing state... [id=...]

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  - destroy

Terraform will perform the following actions:

  # terraform_data.server will be destroyed
  - resource "terraform_data" "server" {
      - id     = "..." -> null
      - input  = {
          - name     = "shop-staging"
          - replicas = 2
        } -> null
      - output = {
          - name     = "shop-staging"
          - replicas = 2
        } -> null
    }

Plan: 0 to add, 0 to change, 1 to destroy.

Changes to Outputs:
  - server_name = "shop-staging" -> null
terraform_data.server: Destroying... [id=...]
terraform_data.server: Destruction complete after ...s

Destroy complete! Resources: 1 destroyed.
```

Four lines in that output carry most of the meaning.

| Line | What it tells you |
| --- | --- |
| `- terraform.io/builtin/terraform is built in to Terraform` | `init` reports the providers. Here it is the built-in one, so nothing was downloaded; with a real provider this is where the plugin is fetched and pinned |
| `Plan: 1 to add, 0 to change, 0 to destroy.` | The line to read first. Any number in the destroy column on a production plan deserves a pause |
| `No changes. Your infrastructure matches the configuration.` | Idempotence. The second plan compares the same configuration against state that now matches it, and finds nothing to do |
| `Destroy complete! Resources: 1 destroyed.` | `destroy` removed exactly what was in state, not everything in the account |

Note also `(known after apply)`. Before the resource exists, Terraform cannot
know its `id` or its `output`, so the plan says so rather than guessing. The
`server_name` output is `(known after apply)` for the same reason, and only gets
a value once `apply` has run.

The symbols are worth learning:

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
ways. Treat an unexpected destroy count as a stop signal, until you can name
every line in it.
:::

## fmt and validate — the cheap checks

**What they do.** `fmt` fixes formatting; `validate` catches configuration
errors. Both are fast enough to run on every save, and neither needs
credentials:


```terraform
cat > bad.tf <<'HCL'
variable   "x"  {
 type=string
    default   =  "a"
}

resource "terraform_data" "a" {
  input = var.missing
}
HCL
terraform fmt -diff
terraform init
terraform validate
```

```output
$ cat > bad.tf <<'HCL'
variable   "x"  {
 type=string
    default   =  "a"
}

resource "terraform_data" "a" {
  input = var.missing
}
HCL
$ terraform fmt -diff
bad.tf
--- old/bad.tf
+++ new/bad.tf
@@ -1,6 +1,6 @@
-variable   "x"  {
- type=string
-    default   =  "a"
+variable "x" {
+  type    = string
+  default = "a"
 }

 resource "terraform_data" "a" {
$ terraform init
Initializing provider plugins found in the configuration...
- terraform.io/builtin/terraform is built in to Terraform

Initializing the backend...



Terraform has been successfully initialized!

You may now begin working with Terraform. Try running "terraform plan" to see
any changes that are required for your infrastructure. All Terraform commands
should now work.

If you ever set or change modules or backend configuration for Terraform,
rerun this command to reinitialize your working directory. If you forget, other
commands will detect it and remind you to do so if necessary.
$ terraform validate
╷
│ Error: Reference to undeclared input variable
│
│   on bad.tf line 7, in resource "terraform_data" "a":
│    7:   input = var.missing
│
│ An input variable with the name "missing" has not been declared. This
│ variable can be declared with a variable "missing" {} block.
╵
```

`fmt -diff` prints a unified diff of what it changed: the alignment of `=`, the
indentation, the spacing after `variable`. It then writes the file.

`validate` found the real bug. `var.missing` is referenced and never declared,
and the message names the file, the line, the expression and the fix.

| Check | Needs credentials | Catches | Cannot catch |
| --- | --- | --- | --- |
| `terraform fmt` | No | Whitespace and alignment, so a later diff shows only real changes | Everything else |
| `terraform validate` | No | Undeclared references, wrong types, missing required arguments | Anything needing the provider's API |
| `terraform plan` | **Yes** | A bucket name already taken, a quota, an invalid region | Failures that only a real apply produces |

:::tip
Run `terraform fmt -check -recursive` in CI to fail a build on unformatted files.
It costs a second and keeps whitespace out of every later diff.
:::

## Saving a plan

**What it does.** Writes the plan to a file so `apply` executes exactly that,
rather than recomputing.

```bash
$ terraform plan -out=tf.plan
$ terraform apply tf.plan
```

:::tip
This is the right shape for a pipeline. Between a plan and an apply somebody else
could change something. Applying a saved plan means what was reviewed is what
happens, and Terraform refuses if state has moved underneath it.
:::

:::warning
A saved plan file contains your values in plain text, including anything
sensitive. Handle `tf.plan` like a secret, and never publish it as a build
artefact.
:::

## Providers — the part that needs the internet

A real configuration names a provider, and `init` downloads it. This is a
transcript, since the examples above deliberately avoid the network:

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
Commit `.terraform.lock.hcl`. It is the only thing making every machine and every
CI run use the same plugin.
:::

## Real-world scenarios

**"`terraform plan` says it needs init."**

A provider or module changed. Run `init` again; it is cheap and safe.

**"Apply failed halfway and now some resources exist and some do not."**

Normal and recoverable. Terraform recorded everything it created before the
failure, so the next `plan` proposes only the remainder. Fix the cause and apply
again. Do **not** start deleting things by hand, because that makes state and
reality disagree.

**"The plan is enormous and I cannot read it."**

Narrow it. `terraform plan -target=aws_instance.api` plans one resource, which is
a debugging tool rather than a deploy practice. For review, save the plan and
read it as a file.

**"`validate` passes but `apply` fails on a name that is already taken."**

`validate` never contacts the API. Only `plan` and `apply` do, which is why a
plan with real credentials is part of review.

**"Can I see what Terraform will do as machine-readable output?"**

```bash
$ terraform plan -out=tf.plan
$ terraform show -json tf.plan > plan.json
```

That JSON is what policy tools read to approve or block a change. "No plan may
destroy a database" becomes a rule you can enforce mechanically.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Not committing `.terraform.lock.hcl` | Provider versions differ between machines, so the same files produce different plans | Commit the lock file; it pins versions and checksums |
| Running `apply` without reading the plan | The destroy count — the whole point of the plan — goes unread | Read `Plan: N to add, N to change, N to destroy` every time |
| Using `-target` as a normal workflow | Part of the configuration is applied and state is left partially reconciled | Keep `-target` for debugging; apply the whole configuration |
| Treating `validate` as a safety check | It passes, then `apply` fails on a name already taken or a quota | `validate` never contacts the API — a `plan` with real credentials is the check |
| Publishing a saved plan file | Values, including sensitive ones, are readable in plain text | Treat `tf.plan` as a secret |
| Not pinning `required_version` | A colleague's newer Terraform writes state an older one refuses to read | Set `required_version` in the `terraform` block |
| Deleting resources by hand after a failed apply | State and reality disagree, and the next plan is nonsense | Fix the cause and apply again |

## Practice

You run `terraform plan` and it ends with:

```text
Plan: 2 to add, 1 to change, 3 to destroy.
```

You expected to add two things and change one. What do you do?

**Stop and read the destroy section.** Three destroys you did not expect is the
most important signal a plan can give you.

The plan lists each one with a reason. Look for `# ... will be destroyed` and the
`#` comment underneath, which says *why*. A renamed resource, a changed `count`,
or an argument that forces replacement are the usual causes.

Nothing has happened yet. That is the entire value of `plan`. The destroy count
is visible before anything is touched.

:::keypoints
- `init` once per directory, then `plan`, then `apply`. Only `apply` changes anything.
- Read `Plan: N to add, N to change, N to destroy` before every apply.
- `(known after apply)` means the value does not exist yet, not that Terraform is unsure.
- A second `plan` with nothing changed prints `No changes`. That is idempotence.
- `fmt` and `validate` need no credentials; `plan` does, which is why `validate` cannot catch a taken name.
- Commit `.terraform.lock.hcl`, or the same files produce different plans on different machines.
:::
