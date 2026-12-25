---
title: Terraform modules and reuse — with examples
description: A module is a folder of Terraform you call with inputs. How to write one, call it twice, read its outputs, and when a module is the wrong answer.
kind: lesson
track: devops
block: G · Terraform
order: 58
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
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
- read an address as `module.<call>.<resource>`, and why the call name is what counts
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

## Writing one

A module is just Terraform in a folder. Nothing marks it as a module except
being called.

```hcl
# modules/service/main.tf
variable "name" {
  description = "Service name, used for every object"
  type        = string
}

variable "replicas" {
  type    = number
  default = 1
}

resource "terraform_data" "this" {
  input = {
    name     = var.name
    replicas = var.replicas
  }
}

output "name" {
  value = terraform_data.this.output.name
}
```

Three conventions worth following:

| Convention | Why |
| --- | --- |
| Name the main resource `this` | Inside a module there is only one of it, and the full address at the call site is already `module.api.terraform_data.this` |
| Give every variable a `description` and a `type` | A module's variables are its public interface, and `terraform-docs` generates documentation from exactly those fields |
| Default what can be defaulted | A module with twelve required inputs is a module nobody wants to call |

## Calling it

```hcl
module "api" {
  source   = "./modules/service"
  name     = "shop-api"
  replicas = 3
}

module "worker" {
  source = "./modules/service"
  name   = "shop-worker"
}

output "names" {
  value = [module.api.name, module.worker.name]
}
```

Two calls, one module, two independent sets of resources. `worker` omits
`replicas` and gets the default of 1.

## Why it works — a module namespaces addresses

Calling a module twice would collide if the addresses were the same, so
Terraform prefixes them with the call name. Here is that run for real:

```python
import os, re, subprocess, tempfile

work = tempfile.mkdtemp()
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

def tf(*args):
    done = subprocess.run(["terraform", *args, "-no-color"], cwd=work,
                          capture_output=True, text=True)
    out = UUID.sub("<uuid>", (done.stdout + done.stderr)
                   .replace("\r\n", "\n").rstrip())
    # terraform prints module paths with the OS separator; normalise so the
    # output reads the same everywhere.
    return out.replace("modules\\service", "modules/service")

def write(path, text):
    full = os.path.join(work, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", newline="\n", encoding="utf-8") as fh:
        fh.write(text)

write("modules/service/main.tf", '''variable "name" {
  type = string
}

variable "replicas" {
  type    = number
  default = 1
}

resource "terraform_data" "this" {
  input = {
    name     = var.name
    replicas = var.replicas
  }
}

output "name" {
  value = terraform_data.this.output.name
}
''')

write("main.tf", '''module "api" {
  source   = "./modules/service"
  name     = "shop-api"
  replicas = 3
}

module "worker" {
  source = "./modules/service"
  name   = "shop-worker"
}

output "names" {
  value = [module.api.name, module.worker.name]
}
''')

print("$ terraform init")
# terraform lists the module calls in an arbitrary order, so sort them --
# otherwise this output differs between runs.
init = tf("init").split("\n")
print("Initializing modules...")
for line in sorted(l for l in init if " in modules/" in l):
    print(line)

tf("apply", "-auto-approve")

print("\n$ terraform state list")
for line in tf("state", "list").split("\n"):
    print(f"  {line}")

print("\n$ terraform output")
print(tf("output"))

print("\nwhat each call produced:")
for call, asked in [("api", "passed replicas = 3"),
                    ("worker", "passed nothing, so the module default applies")]:
    shown = tf("state", "show", f"module.{call}.terraform_data.this")
    got = [l.strip() for l in shown.split("\n") if "replicas" in l][0]
    print(f"  module.{call:7} {got:16} {asked}")

print()
print("The addresses are namespaced by the CALL name, not the module name --")
print("so the same ./modules/service is called twice with no collision, and")
print("'worker' took the default replicas = 1 because it passed none.")
```

```output
$ terraform init
Initializing modules...
- api in modules/service
- worker in modules/service

$ terraform state list
  module.api.terraform_data.this
  module.worker.terraform_data.this

$ terraform output
names = [
  "shop-api",
  "shop-worker",
]

what each call produced:
  module.api     replicas = 3     passed replicas = 3
  module.worker  replicas = 1     passed nothing, so the module default applies

The addresses are namespaced by the CALL name, not the module name --
so the same ./modules/service is called twice with no collision, and
'worker' took the default replicas = 1 because it passed none.
```

Three things from that.

| What you see | What it tells you |
| --- | --- |
| `- api in modules/service` and `- worker in modules/service` | `init` lists the module calls, resolving both to the same directory. For a local module nothing is downloaded; it is linked |
| `module.api.terraform_data.this` | Addresses are prefixed by the **call name**, not the module's folder name. That is why calling the same module twice works, and why `state list` on a real project is a tree |
| `module.worker replicas = 1` | The call omitted `replicas`, so the module's own default applied. Defaults belong to the module, not the caller |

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

module "git_ssh" {
  source = "git::ssh://git@github.com/riverside/terraform-modules.git//service?ref=v1.4.0"
}
```

| Source | When to use it |
| --- | --- |
| `./path` | A module private to this repository |
| Registry | Public, well-maintained modules — VPC, EKS |
| `git::...//subdir?ref=tag` | Your own shared modules |

:::warning
Pin the version, always — `version = "~> 5.0"` for a registry module and
`?ref=v1.4.0` for Git. Without a ref, Git gives you the default branch, so your
next `terraform init -upgrade` can change infrastructure because somebody merged
a pull request in another repository.
:::

:::note
`//subdir` is the double slash, and it selects a folder inside the repository.
It is easy to mistype as a single slash, which fails with a confusing message
about the module not being found.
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

There is no implicit sharing, no equivalent of Helm's `global`. If three modules
all need the environment name, you pass it three times. That is verbose and it
means a module's interface is visible where it is called, which is worth the
typing.

## count and for_each on modules

**What they do.** The same meta-arguments work on a `module` block.

```hcl
module "service" {
  source   = "./modules/service"
  for_each = var.services

  name     = each.key
  replicas = each.value.replicas
}

output "service_names" {
  value = { for k, m in module.service : k => m.name }
}
```

```bash
$ terraform state list
module.service["api"].terraform_data.this
module.service["worker"].terraform_data.this
```

:::warning
The `count` versus `for_each` lesson applies identically here, and the
consequences are larger — a shifted index renumbers every resource inside every
instance of the module, not just one.
:::

## When a module is the wrong answer

| What you wrote | Why it is not worth it |
| --- | --- |
| A module that wraps one resource | If `module "bucket"` sets one argument on one `aws_s3_bucket`, it has added a layer of indirection and no decision. Write the resource |
| A module with thirty inputs | It has encapsulated nothing — every decision moved to the call site, with a translation step added |
| A module per environment | Environments differ in *values*, not in structure. Three near-identical modules drift apart within months |

The test is whether reading the call tells you less than reading the resources
would.

:::tip
A good module removes a decision. "Our standard service" — encoding the tags,
the naming convention, the log retention and the monitoring — is worth having,
because calling it means you cannot forget any of them.
:::

## Real-world scenarios

**"I need a value from inside a module and cannot reach it."**

Resources inside a module are not addressable from outside. Add an `output` to
the module. If you do not own the module, that is a pull request — there is no
way around it, by design.

**"`terraform init` cannot find my Git module."**

Check the double slash before the subdirectory and the `?ref=`. A single slash,
or a `ref` that is not a real tag, both produce messages that do not say which
part is wrong.

**"We upgraded a registry module and it wants to replace everything."**

Read the module's changelog for renamed resources. A major version often changes
addresses, and the fix is `moved` blocks, which well-maintained modules now ship
themselves.

**"Our module has `source = "git::...//service"` with no ref."**

That tracks the default branch. Any merge in the modules repository changes your
next plan. Pin a tag today.

**"Two teams edit the same shared module and keep breaking each other."**

Version it and let callers upgrade deliberately. A shared module with no
versioning is a shared mutable global.

**"Can a module contain a provider block?"**

It can and it should not. A module with its own `provider` block cannot be used
with `for_each`, and it makes the module impossible to use against two accounts.
Pass providers in from the root with `providers = { aws = aws.eu }`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An unpinned module source | Git gives you the default branch, so somebody else's merge changes your next plan | `version = "~> 5.0"` for a registry module, `?ref=v1.4.0` for Git |
| A single slash before the subdirectory | `init` fails with a message that never says which part is wrong | `//subdir` — the double slash selects a folder inside a Git source |
| Expecting a module to see caller variables | The module's variable is unset or still at its default | Pass every input explicitly; there is no equivalent of Helm's `global` |
| Reaching into a module's resources | The address is not reachable from outside, by design | Add an `output` to the module — a pull request, if you do not own it |
| A `provider` block inside a reusable module | It cannot be used with `for_each`, or against two accounts | Pass providers from the root: `providers = { aws = aws.eu }` |
| A module per environment | Three near-identical modules drift apart within months | One module, one `.tfvars` per environment, migrated with `moved` blocks |
| `count` on a module over a changing list | Every resource inside every instance renumbers, not just one | `for_each` keyed by a stable name |
| Upgrading a registry module blind | A major version renames addresses and the plan replaces everything | Read the changelog, then use the `moved` blocks it ships |

## Practice

A team has `modules/vpc`, `modules/vpc-staging` and `modules/vpc-production`,
which are 90% identical. What is wrong, and how would you fix it without
rebuilding the networks?

The three modules encode **values** as **structure**. Environments differ in CIDR
ranges, sizes and counts — not in what resources exist — so the duplication
guarantees the three will drift apart, and a fix applied to production will be
forgotten in staging. That is already happening if they are only 90% identical.

The fix is one `modules/vpc` with the differences as variables, called from each
environment with its own `.tfvars`. The migration is the careful part, because
collapsing three modules into one **changes every address** — `module.vpc-staging.aws_vpc.this`
becomes `module.vpc.aws_vpc.this` — and a plan that rebuilds your production VPC
is not acceptable.

So do it with `moved` blocks, one per resource, mapping each old address to the
new one, and confirm the plan reports **zero changes** before merging. Do one
environment per pull request, starting with the least important, and keep the
`moved` blocks for a release or two before removing them. The goal throughout is
a refactor that Terraform reports as a no-op — if the plan shows any create or
destroy, the mapping is incomplete.

:::keypoints
- A module is a directory of `.tf` files; every configuration is already one, the root module.
- Addresses are namespaced by the **call name** — `module.api.terraform_data.this` — so the same module can be called many times.
- Nothing is shared implicitly: inputs go in as variables, results come out as outputs, and nothing else crosses the boundary.
- Pin every source — `version = "~> 5.0"` for a registry module, `?ref=v1.4.0` for Git — or an upstream merge changes your plan.
- `count` and `for_each` work on modules, and `for_each` is still the right one.
- A good module removes a decision. One that wraps a single resource, or takes thirty inputs, removes none.
:::
