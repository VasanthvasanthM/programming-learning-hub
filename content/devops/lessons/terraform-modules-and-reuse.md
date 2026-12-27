---
title: Terraform modules and reuse — with examples
description: A module is a folder of Terraform you call with inputs. How to write one, call it twice, read its outputs, and when a module is the wrong answer.
kind: lesson
track: devops
block: G · Terraform
order: 58
runtime: terraform
version: Terraform 1.15
tested: yes
reviewed: 2026-12-27
answer: A module is a directory of Terraform files you call with inputs and read outputs from. Calling it twice creates two independent sets of resources, addressed module.name.resource. Keep modules small and pass values explicitly, because a module cannot read its caller's variables.
faq:
  - question: What is the difference between a module and a resource?
    answer: A resource is one thing in a provider. A module is a group of resources packaged behind inputs and outputs, so calling it once can create a dozen resources. Every configuration is itself a module, called the root module.
  - question: Can a module read variables from the configuration that calls it?
    answer: No. Every input must be passed explicitly in the module block. That verbosity is deliberate, because it means a module's interface is visible at the call site rather than hidden.
  - question: How do I reference something a module created?
    answer: Through its outputs, as module.name.output_name. Resources inside a module are not addressable from outside, so if you need a value, the module has to declare an output for it.
  - question: Should I pin module versions?
    answer: Yes, for anything from a registry or Git. Use the version argument for registry modules and a tag or commit for Git sources, otherwise a change upstream reaches your next plan without you choosing it.
  - question: When is a module the wrong answer?
    answer: When it wraps one resource and adds nothing, or when it has so many inputs that it is harder to read than the resources it hides. A module should remove a decision, not just move it.
---

A module is a directory of `.tf` files you call with inputs. It is how you stop
copying the same twenty lines into three environments.

Every configuration is already a module — the **root module** — and calling
another one looks almost the same as declaring a resource.

On this page you will learn how to:

- write a module and call it twice without the addresses colliding
- read an address as `module.<call>.<resource>`, and why the call name counts
- pin a module source — a registry version or a Git `?ref=`
- pass values in and read them back out, because nothing is shared implicitly
- recognise the modules that are not worth writing

:::syntax
```hcl
module "<call name>" {
  source = "./modules/<folder>"
  <input> = <value>
}
```

A module is a directory of `.tf` files. The call name, not the folder name,
prefixes every address inside it.
:::

## The pieces at a glance

| Piece | What it does |
| --- | --- |
| `module "name" { source = ... }` | Call a module |
| `source` | Where it comes from: a path, a registry, Git, a URL |
| `version` | Pin a registry module |
| `variable` inside the module | Its inputs |
| `output` inside the module | What callers can read |
| `module.name.output` | Read an output at the call site |
| `terraform init` | Fetch or link the module |
| `terraform get -update` | Re-fetch modules only |

Three conventions worth following when you write one:

| Convention | Why |
| --- | --- |
| Name the main resource `this` | Inside a module there is only one of it, and the full address at the call site is already `module.api.terraform_data.this` |
| Give every variable a `description` and a `type` | A module's variables are its public interface, and `terraform-docs` generates documentation from exactly those fields |
| Default what can be defaulted | A module with twelve required inputs is a module nobody wants to call |

## Why it works — a module namespaces addresses

Calling a module twice would collide if the addresses were the same, so Terraform
prefixes them with the call name. Here is one module, called twice, for real:


```terraform
mkdir -p modules/service
cat > modules/service/variables.tf <<'HCL'
variable "name" {
  description = "The service name, prefixed with shop-"
  type        = string
}

variable "replicas" {
  type    = number
  default = 1
}
HCL
cat > modules/service/main.tf <<'HCL'
resource "terraform_data" "this" {
  input = {
    name     = "shop-${var.name}"
    replicas = var.replicas
  }
}
HCL
cat > modules/service/outputs.tf <<'HCL'
output "name" {
  value = terraform_data.this.output.name
}

output "replicas" {
  value = terraform_data.this.output.replicas
}
HCL
cat > main.tf <<'HCL'
module "api" {
  source   = "./modules/service"
  name     = "api"
  replicas = 3
}

module "worker" {
  source = "./modules/service"
  name   = "worker"
}

output "names" {
  value = [module.api.name, module.worker.name]
}

output "replicas" {
  value = {
    api    = module.api.replicas
    worker = module.worker.replicas
  }
}
HCL
tree .
terraform init
terraform apply -auto-approve
terraform state list
```

```output
$ mkdir -p modules/service
$ cat > modules/service/variables.tf <<'HCL'
variable "name" {
  description = "The service name, prefixed with shop-"
  type        = string
}

variable "replicas" {
  type    = number
  default = 1
}
HCL
$ cat > modules/service/main.tf <<'HCL'
resource "terraform_data" "this" {
  input = {
    name     = "shop-${var.name}"
    replicas = var.replicas
  }
}
HCL
$ cat > modules/service/outputs.tf <<'HCL'
output "name" {
  value = terraform_data.this.output.name
}

output "replicas" {
  value = terraform_data.this.output.replicas
}
HCL
$ cat > main.tf <<'HCL'
module "api" {
  source   = "./modules/service"
  name     = "api"
  replicas = 3
}

module "worker" {
  source = "./modules/service"
  name   = "worker"
}

output "names" {
  value = [module.api.name, module.worker.name]
}

output "replicas" {
  value = {
    api    = module.api.replicas
    worker = module.worker.replicas
  }
}
HCL
$ tree .
main.tf
modules/
modules/service/
modules/service/main.tf
modules/service/outputs.tf
modules/service/variables.tf
$ terraform init
Initializing modules...
- api in modules/service
- worker in modules/service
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
$ terraform apply -auto-approve

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # module.api.terraform_data.this will be created
  + resource "terraform_data" "this" {
      + id     = (known after apply)
      + input  = {
          + name     = "shop-api"
          + replicas = 3
        }
      + output = (known after apply)
    }

  # module.worker.terraform_data.this will be created
  + resource "terraform_data" "this" {
      + id     = (known after apply)
      + input  = {
          + name     = "shop-worker"
          + replicas = 1
        }
      + output = (known after apply)
    }

Plan: 2 to add, 0 to change, 0 to destroy.

Changes to Outputs:
  + names    = [
      + (known after apply),
      + (known after apply),
    ]
  + replicas = {
      + api    = (known after apply)
      + worker = (known after apply)
    }
module.api.terraform_data.this: Creating...
module.api.terraform_data.this: Creation complete after ...s [id=...]
module.worker.terraform_data.this: Creating...
module.worker.terraform_data.this: Creation complete after ...s [id=...]

Apply complete! Resources: 2 added, 0 changed, 0 destroyed.

Outputs:

names = [
  "shop-api",
  "shop-worker",
]
replicas = {
  "api" = 3
  "worker" = 1
}
$ terraform state list
module.api.terraform_data.this
module.worker.terraform_data.this
```

Three things from that output.

| What you see | What it tells you |
| --- | --- |
| `- api in modules/service` and `- worker in modules/service` | `init` lists the module calls, resolving both to the same directory. For a local module nothing is downloaded; it is linked |
| `module.api.terraform_data.this` | Addresses are prefixed by the **call name**, not the module's folder name. That is why calling the same module twice works |
| `"worker" = 1` | `worker` passed no `replicas`, so the module's own default applied |

The module's resource is called `this` inside the module, and the address at the
call site is already `module.api.terraform_data.this`. Naming it anything longer
would just repeat the module's name.

## Where modules come from

```hcl
module "local" {
  source = "./modules/service"
}

module "registry" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.0"
}

module "git" {
  source = "git::https://github.com/riverside/terraform-modules.git//service?ref=v1.4.0"
}
```

| Source | When to use it |
| --- | --- |
| `./path` | A module private to this repository |
| Registry | Public, well-maintained modules — VPC, EKS |
| `git::...//subdir?ref=tag` | Your own shared modules |

:::warning
Pin the version, always — `version = "~> 5.0"` for a registry module and
`?ref=v1.4.0` for Git. Without a ref, Git gives you the default branch. Your next
`terraform init -upgrade` can then change infrastructure because somebody merged
a pull request in another repository.
:::

:::note
`//subdir` is the double slash, and it selects a folder inside the repository.
Mistype it as a single slash and `init` fails, complaining only that the module
was not found.
:::

## Module composition, not module inheritance

**What it means.** A module cannot see its caller's variables. Everything comes
through the inputs, and everything goes out through the outputs:

```text
   root module
     var.environment ──┐
                       │  passed EXPLICITLY
                       v
     module "api" { environment = var.environment }
                       │
                       v
                  module's var.environment
                       │
                       v
                  resources
                       │
                       v
                  module's output "url"
                       │
                       v
     module.api.url  ──┘  read at the call site
```

There is no implicit sharing, and no equivalent of Helm's `global`. If three
modules all need the environment name, you pass it three times.

That is verbose, and it means a module's interface is visible where it is
called. Worth the typing.

## count and for_each on modules

**What they do.** The same meta-arguments work on a `module` block, and the
addresses gain the key:


```terraform
mkdir -p modules/service
cat > modules/service/variables.tf <<'HCL'
variable "name" {
  description = "The service name, prefixed with shop-"
  type        = string
}

variable "replicas" {
  type    = number
  default = 1
}
HCL
cat > modules/service/main.tf <<'HCL'
resource "terraform_data" "this" {
  input = {
    name     = "shop-${var.name}"
    replicas = var.replicas
  }
}
HCL
cat > modules/service/outputs.tf <<'HCL'
output "name" {
  value = terraform_data.this.output.name
}

output "replicas" {
  value = terraform_data.this.output.replicas
}
HCL
cat > main.tf <<'HCL'
variable "services" {
  type = map(object({ replicas = number }))
  default = {
    api    = { replicas = 3 }
    worker = { replicas = 1 }
  }
}

module "service" {
  source   = "./modules/service"
  for_each = var.services

  name     = each.key
  replicas = each.value.replicas
}

output "service_names" {
  value = { for k, m in module.service : k => m.name }
}
HCL
terraform init
terraform apply -auto-approve
terraform state list
```

```output
$ mkdir -p modules/service
$ cat > modules/service/variables.tf <<'HCL'
variable "name" {
  description = "The service name, prefixed with shop-"
  type        = string
}

variable "replicas" {
  type    = number
  default = 1
}
HCL
$ cat > modules/service/main.tf <<'HCL'
resource "terraform_data" "this" {
  input = {
    name     = "shop-${var.name}"
    replicas = var.replicas
  }
}
HCL
$ cat > modules/service/outputs.tf <<'HCL'
output "name" {
  value = terraform_data.this.output.name
}

output "replicas" {
  value = terraform_data.this.output.replicas
}
HCL
$ cat > main.tf <<'HCL'
variable "services" {
  type = map(object({ replicas = number }))
  default = {
    api    = { replicas = 3 }
    worker = { replicas = 1 }
  }
}

module "service" {
  source   = "./modules/service"
  for_each = var.services

  name     = each.key
  replicas = each.value.replicas
}

output "service_names" {
  value = { for k, m in module.service : k => m.name }
}
HCL
$ terraform init
Initializing modules...
- service in modules/service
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
$ terraform apply -auto-approve

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # module.service["api"].terraform_data.this will be created
  + resource "terraform_data" "this" {
      + id     = (known after apply)
      + input  = {
          + name     = "shop-api"
          + replicas = 3
        }
      + output = (known after apply)
    }

  # module.service["worker"].terraform_data.this will be created
  + resource "terraform_data" "this" {
      + id     = (known after apply)
      + input  = {
          + name     = "shop-worker"
          + replicas = 1
        }
      + output = (known after apply)
    }

Plan: 2 to add, 0 to change, 0 to destroy.

Changes to Outputs:
  + service_names = {
      + api    = (known after apply)
      + worker = (known after apply)
    }
module.service["api"].terraform_data.this: Creating...
module.service["api"].terraform_data.this: Creation complete after ...s [id=...]
module.service["worker"].terraform_data.this: Creating...
module.service["worker"].terraform_data.this: Creation complete after ...s [id=...]

Apply complete! Resources: 2 added, 0 changed, 0 destroyed.

Outputs:

service_names = {
  "api" = "shop-api"
  "worker" = "shop-worker"
}
$ terraform state list
module.service["api"].terraform_data.this
module.service["worker"].terraform_data.this
```

:::warning
The `count` versus `for_each` lesson applies identically here, and the
consequences are larger. A shifted index renumbers every resource inside every
instance of the module, not just one.
:::

## When a module is the wrong answer

| What you wrote | Why it is not worth it |
| --- | --- |
| A module that wraps one resource | If `module "bucket"` sets one argument on one `aws_s3_bucket`, it has added indirection and no decision. Write the resource |
| A module with thirty inputs | It has encapsulated nothing — every decision moved to the call site, with a translation step added |
| A module per environment | Environments differ in *values*, not in structure. Three near-identical modules drift apart within months |

The test is whether reading the call tells you less than reading the resources
would.

:::tip
A good module removes a decision. "Our standard service" encodes the tags, the
naming convention, the log retention and the monitoring. Calling it means you
cannot forget any of them.
:::

## Real-world scenarios

**"I need a value from inside a module and cannot reach it."**

Resources inside a module are not addressable from outside. Add an `output` to
the module. If you do not own the module, that is a pull request.

**"`terraform init` cannot find my Git module."**

Check the double slash before the subdirectory and the `?ref=`. A single slash
and a bad `ref` both produce messages that never say which part is wrong.

**"We upgraded a registry module and it wants to replace everything."**

Read the module's changelog for renamed resources. A major version often changes
addresses, and the fix is `moved` blocks, which well-maintained modules now ship
themselves.

**"Two teams edit the same shared module and keep breaking each other."**

Version it and let callers upgrade deliberately. A shared module with no
versioning is a shared mutable global.

**"Can a module contain a provider block?"**

It can and it should not. A module with its own `provider` block cannot be used
with `for_each`, and it cannot be used against two accounts. Pass providers in
from the root with `providers = { aws = aws.eu }`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An unpinned module source | Git gives you the default branch, so somebody else's merge changes your next plan | `version = "~> 5.0"` for a registry module, `?ref=v1.4.0` for Git |
| A single slash before the subdirectory | `init` fails with a message that never says which part is wrong | `//subdir` — the double slash selects a folder inside a Git source |
| Expecting a module to see caller variables | The module's variable is unset or still at its default | Pass every input explicitly |
| Reaching into a module's resources | The address is not reachable from outside, by design | Add an `output` to the module |
| A `provider` block inside a reusable module | It cannot be used with `for_each`, or against two accounts | Pass providers from the root |
| A module per environment | Three near-identical modules drift apart within months | One module, one `.tfvars` per environment |
| `count` on a module over a changing list | Every resource inside every instance renumbers, not just one | `for_each` keyed by a stable name |

## Practice

A team has `modules/vpc`, `modules/vpc-staging` and `modules/vpc-production`,
which are 90% identical. What is wrong, and how would you fix it without
rebuilding the networks?

The three modules encode **values** as **structure**. Environments differ in CIDR
ranges, sizes and counts, not in what resources exist.

So the duplication guarantees the three will drift apart, and a fix applied to
production will be forgotten in staging. That is already happening if they are
only 90% identical.

The fix is one `modules/vpc` with the differences as variables, called from each
environment with its own `.tfvars`.

The migration is the careful part. Collapsing three modules into one **changes
every address**: `module.vpc-staging.aws_vpc.this` becomes
`module.vpc.aws_vpc.this`, and a plan that rebuilds your production VPC is not
one to apply.

`moved` blocks are the tool. They tell Terraform an address was renamed, so the
plan reports a move rather than a destroy and create.

:::keypoints
- A module is just a directory of `.tf` files. Nothing marks it as one except being called.
- Addresses are prefixed by the **call name**, which is why one module can be called twice.
- Nothing is shared implicitly. Every input is passed, every output is declared.
- Pin every remote source: `version` for a registry, `?ref=` for Git.
- `for_each` on a module puts the key in the address: `module.service["api"].…`
- A good module removes a decision. One that wraps a single resource adds only indirection.
:::
