---
title: Terraform count, for_each and lifecycle
description: Why count renumbers everything when you remove an item and for_each does not, what forces a replacement, and how lifecycle blocks change the plan.
kind: lesson
track: devops
block: G · Terraform
order: 56
runtime: terraform
version: Terraform 1.15
tested: yes
reviewed: 2026-12-27
answer: count addresses resources by position, so removing an item from the middle shifts every later index and Terraform rebuilds them. for_each addresses them by key, so removing one touches only that one. Prefer for_each for anything you will add to or remove from.
faq:
  - question: Should I use count or for_each?
    answer: for_each for almost everything. count addresses by numeric index, so inserting or removing an item in the middle renumbers the rest and Terraform treats them as different resources. Use count only for a simple on or off switch.
  - question: What does forces replacement mean in a plan?
    answer: That the provider cannot change that field in place, so Terraform will destroy the resource and create a new one. The plan marks it with a minus-slash-plus symbol and the field with a forces replacement comment.
  - question: How do I stop Terraform destroying something important?
    answer: A lifecycle block with prevent_destroy makes any plan that would destroy it fail instead. It is a guard rail, not a lock — removing the block or the resource from the configuration still works.
  - question: What does create_before_destroy do?
    answer: It reverses the order of a replacement, so the new resource is created before the old one is removed. That avoids downtime, and it requires that both can exist at once, which rules out anything with a unique name.
  - question: How do I force one resource to be recreated?
    answer: terraform apply -replace with the resource address. It replaces the taint command, which is deprecated, and it is the right tool when a resource is broken in a way Terraform cannot see.
---

Two meta-arguments create several copies of a resource, and the choice between
them decides what happens when the list changes. One of them is almost always
wrong.

On this page you will learn how to:

- choose between `count` and `for_each`, and see what each does when a list changes
- read an address as an identity — `name[0]` against `name["api"]`
- recognise a `-/+` plan and the fields that force replacement
- use `lifecycle` to protect, reorder or ignore a change
- recreate one broken resource with `apply -replace`

:::syntax
```hcl
resource "<type>" "<name>" {
  for_each = toset(var.names)
  input    = each.key
}
```

`for_each` takes a set or a map, and addresses each copy by its key.
:::

:::note
The captured sessions below create several resources at once. Terraform walks
independent resources in an order it does not define.

So the per-resource `Creating...` lines are shown in a fixed order, not one
arbitrary interleaving. Everything else is exactly what the commands printed.
:::

## The meta-arguments at a glance

| Argument | What it does |
| --- | --- |
| `count` | Create N copies, addressed `name[0]`, `name[1]` … |
| `for_each` | Create one per key, addressed `name["key"]` |
| `depends_on` | Force an ordering Terraform cannot infer |
| `lifecycle` | Change how replacement and destruction behave |
| `provider` | Use a non-default provider configuration |

Inside a `count` block, `count.index` is the position. Inside a `for_each`
block, `each.key` and `each.value` are the current entry.

`count` is genuinely right for one thing: a resource that exists or does not.

```hcl
resource "aws_eip" "public" {
  count = var.assign_public_ip ? 1 : 0
}
```

:::tip
That is the idiomatic conditional resource, and `count` is the correct tool for
it. A 0-or-1 switch has no list to reorder, so none of the trouble below
applies.
:::

## Why it works — an address is an identity

Terraform tracks a resource by its **address**, and the address is what links
configuration to state. `count` builds the address from a position; `for_each`
builds it from a key.

So changing a list changes the addresses under `count` and leaves them alone
under `for_each`. Here is that run for real — the same list, the same removal,
both forms side by side:


```terraform
cat > main.tf <<'HCL'
variable "services" {
  type    = list(string)
  default = ["api", "web", "worker"]
}

resource "terraform_data" "by_count" {
  count = length(var.services)
  input = var.services[count.index]
}

resource "terraform_data" "by_each" {
  for_each = toset(var.services)
  input    = each.key
}
HCL
terraform init
terraform apply -auto-approve
terraform state list
terraform plan -var 'services=["api","worker"]'
```

```output
$ cat > main.tf <<'HCL'
variable "services" {
  type    = list(string)
  default = ["api", "web", "worker"]
}

resource "terraform_data" "by_count" {
  count = length(var.services)
  input = var.services[count.index]
}

resource "terraform_data" "by_each" {
  for_each = toset(var.services)
  input    = each.key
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
$ terraform apply -auto-approve

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # terraform_data.by_count[0] will be created
  + resource "terraform_data" "by_count" {
      + id     = (known after apply)
      + input  = "api"
      + output = (known after apply)
    }

  # terraform_data.by_count[1] will be created
  + resource "terraform_data" "by_count" {
      + id     = (known after apply)
      + input  = "web"
      + output = (known after apply)
    }

  # terraform_data.by_count[2] will be created
  + resource "terraform_data" "by_count" {
      + id     = (known after apply)
      + input  = "worker"
      + output = (known after apply)
    }

  # terraform_data.by_each["api"] will be created
  + resource "terraform_data" "by_each" {
      + id     = (known after apply)
      + input  = "api"
      + output = (known after apply)
    }

  # terraform_data.by_each["web"] will be created
  + resource "terraform_data" "by_each" {
      + id     = (known after apply)
      + input  = "web"
      + output = (known after apply)
    }

  # terraform_data.by_each["worker"] will be created
  + resource "terraform_data" "by_each" {
      + id     = (known after apply)
      + input  = "worker"
      + output = (known after apply)
    }

Plan: 6 to add, 0 to change, 0 to destroy.
terraform_data.by_count[0]: Creating...
terraform_data.by_count[0]: Creation complete after ...s [id=...]
terraform_data.by_count[1]: Creating...
terraform_data.by_count[1]: Creation complete after ...s [id=...]
terraform_data.by_count[2]: Creating...
terraform_data.by_count[2]: Creation complete after ...s [id=...]
terraform_data.by_each["api"]: Creating...
terraform_data.by_each["api"]: Creation complete after ...s [id=...]
terraform_data.by_each["web"]: Creating...
terraform_data.by_each["web"]: Creation complete after ...s [id=...]
terraform_data.by_each["worker"]: Creating...
terraform_data.by_each["worker"]: Creation complete after ...s [id=...]

Apply complete! Resources: 6 added, 0 changed, 0 destroyed.
$ terraform state list
terraform_data.by_count[0]
terraform_data.by_count[1]
terraform_data.by_count[2]
terraform_data.by_each["api"]
terraform_data.by_each["web"]
terraform_data.by_each["worker"]
$ terraform plan -var 'services=["api","worker"]'
terraform_data.by_count[0]: Refreshing state... [id=...]
terraform_data.by_count[1]: Refreshing state... [id=...]
terraform_data.by_count[2]: Refreshing state... [id=...]
terraform_data.by_each["api"]: Refreshing state... [id=...]
terraform_data.by_each["web"]: Refreshing state... [id=...]
terraform_data.by_each["worker"]: Refreshing state... [id=...]

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  ~ update in-place
  - destroy

Terraform will perform the following actions:

  # terraform_data.by_count[1] will be updated in-place
  ~ resource "terraform_data" "by_count" {
        id     = "..."
      ~ input  = "web" -> "worker"
      ~ output = "web" -> (known after apply)
    }

  # terraform_data.by_count[2] will be destroyed
  # (because index [2] is out of range for count)
  - resource "terraform_data" "by_count" {
      - id     = "..." -> null
      - input  = "worker" -> null
      - output = "worker" -> null
    }

  # terraform_data.by_each["web"] will be destroyed
  # (because key ["web"] is not in for_each map)
  - resource "terraform_data" "by_each" {
      - id     = "..." -> null
      - input  = "web" -> null
      - output = "web" -> null
    }

Plan: 0 to add, 1 to change, 2 to destroy.

─────────────────────────────────────────────────────────────────────────────

Note: You didn't use the -out option to save this plan, so Terraform can't
guarantee to take exactly these actions if you run "terraform apply" now.
```

Read that last plan carefully, because it is the whole argument. One item,
`web`, was removed from the middle. The plan proposes:

```text
  # terraform_data.by_count[1] will be updated in-place
  # terraform_data.by_count[2] will be destroyed
  # terraform_data.by_each["web"] will be destroyed
  Plan: 0 to add, 1 to change, 2 to destroy.
```

`count` touched **two** resources to remove one item. `for_each` touched one.

| | `count` | `for_each` |
| --- | --- | --- |
| Address | `name[0]`, `name[1]`, `name[2]` | `name["api"]`, `name["web"]` |
| Built from | The position in a list | A key in a set or map |
| Inside the block | `count.index` | `each.key` and `each.value` |
| Takes | A number | A set or a map |
| Removing a middle item | Every later index shifts, so **two** resources moved to remove one | Exactly one destroyed; the others keep their keys |
| Reordering the list | Every address maps to a different thing | An empty plan. A set has no order |
| Must be known at plan time | The length | The keys |
| Right for | A 0-or-1 switch | **Anything you will add to or remove from** |

:::warning
Look at what happened to `by_count[1]`. It was **updated in place** from `"web"`
to `"worker"`. The resource that used to be "web" has been mutated into the one
that used to be "worker".

And `by_count[2]` was destroyed, because that index no longer exists. For
`terraform_data` this is harmless. For a database or a disk it means the wrong
thing was destroyed.
:::

Over a map, `for_each` gives you both halves:

```hcl
variable "services" {
  type = map(object({
    replicas = number
    tier     = string
  }))
  default = {
    api    = { replicas = 3, tier = "frontend" }
    worker = { replicas = 2, tier = "backend" }
  }
}

resource "terraform_data" "service" {
  for_each = var.services
  input = {
    name     = each.key
    replicas = each.value.replicas
  }
}
```

## What forces a replacement

**What it means.** Some fields cannot be changed in place, so Terraform destroys
the resource and creates a new one. The plan marks it `-/+`:


```terraform
cat > main.tf <<'HCL'
variable "version_tag" {
  type    = string
  default = "1.0"
}

resource "terraform_data" "server" {
  triggers_replace = [var.version_tag]
  input            = "shop-api"
}
HCL
terraform init
terraform apply -auto-approve
terraform plan -var version_tag=1.1
```

```output
$ cat > main.tf <<'HCL'
variable "version_tag" {
  type    = string
  default = "1.0"
}

resource "terraform_data" "server" {
  triggers_replace = [var.version_tag]
  input            = "shop-api"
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
$ terraform apply -auto-approve

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # terraform_data.server will be created
  + resource "terraform_data" "server" {
      + id               = (known after apply)
      + input            = "shop-api"
      + output           = (known after apply)
      + triggers_replace = [
          + "1.0",
        ]
    }

Plan: 1 to add, 0 to change, 0 to destroy.
terraform_data.server: Creating...
terraform_data.server: Creation complete after ...s [id=...]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.
$ terraform plan -var version_tag=1.1
terraform_data.server: Refreshing state... [id=...]

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
-/+ destroy and then create replacement

Terraform will perform the following actions:

  # terraform_data.server must be replaced
-/+ resource "terraform_data" "server" {
      ~ id               = "..." -> (known after apply)
      ~ output           = "shop-api" -> (known after apply)
      ~ triggers_replace = [
          ~ "1.0" -> "1.1",
        ]
        # (1 unchanged attribute hidden)
    }

Plan: 1 to add, 0 to change, 1 to destroy.

─────────────────────────────────────────────────────────────────────────────

Note: You didn't use the -out option to save this plan, so Terraform can't
guarantee to take exactly these actions if you run "terraform apply" now.
```

The symbol `-/+ destroy and then create replacement` and the comment
`# terraform_data.server must be replaced` are what to look for. In a real
provider the plan also annotates the specific field with `# forces replacement`,
which tells you *which* attribute caused it.

Common fields that force replacement, and the pattern behind them:

| Field | Typical resource | Why it cannot change in place |
| --- | --- | --- |
| `ami` | An EC2 instance | The image is chosen at launch; there is no API call to swap it |
| `name` | Almost anything | The name is the identifier the provider stores it under |
| `cidr_block` | A subnet | The address range is fixed when the subnet is created |
| `availability_zone` | A disk or an instance | The resource physically lives in one zone |
| `engine_version` | A database, on some engines | A major upgrade is a new instance, not an edit |

The pattern is that the provider's API has no update operation for them.

## lifecycle — changing what the plan does

| Setting | What it does |
| --- | --- |
| `prevent_destroy` | **Fail any plan that would destroy this** |
| `create_before_destroy` | Create the replacement before removing the old one |
| `ignore_changes` | Stop reconciling listed attributes |
| `replace_triggered_by` | Replace this when another resource changes |
| `precondition` / `postcondition` | Assert something at plan or apply time |

`prevent_destroy` is the one worth seeing work:


```terraform
cat > main.tf <<'HCL'
resource "terraform_data" "database" {
  input = "shop-db"

  lifecycle {
    prevent_destroy = true
  }
}
HCL
terraform init
terraform apply -auto-approve
terraform destroy -auto-approve
```

```output
$ cat > main.tf <<'HCL'
resource "terraform_data" "database" {
  input = "shop-db"

  lifecycle {
    prevent_destroy = true
  }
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
$ terraform apply -auto-approve

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # terraform_data.database will be created
  + resource "terraform_data" "database" {
      + id     = (known after apply)
      + input  = "shop-db"
      + output = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.
terraform_data.database: Creating...
terraform_data.database: Creation complete after ...s [id=...]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.
$ terraform destroy -auto-approve
terraform_data.database: Refreshing state... [id=...]

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  - destroy

Terraform planned the following actions, but then encountered a problem:

  # terraform_data.database will be destroyed
  - resource "terraform_data" "database" {
      - id     = "..." -> null
      - input  = "shop-db" -> null
      - output = "shop-db" -> null
    }

Plan: 0 to add, 0 to change, 1 to destroy.
╷
│ Error: Instance cannot be destroyed
│
│   on main.tf line 1:
│    1: resource "terraform_data" "database" {
│
│ Resource terraform_data.database has lifecycle.prevent_destroy set, but the
│ plan calls for this resource to be destroyed. To avoid this error and
│ continue with the plan, either disable lifecycle.prevent_destroy or reduce
│ the scope of the plan using the -target option.
╵
```

The destroy was planned and then refused. Terraform named the resource, the
file, the line and the two ways out.

:::warning
`prevent_destroy` is a guard rail, not a lock. It fails a plan that would destroy
the resource — exactly what you want on a production database.

It does **not** stop you deleting the resource block. Once the block is gone, so
is the guard.
:::

:::note
`create_before_destroy` avoids downtime and demands room. Both copies exist at
once. So anything with a globally unique name — a bucket, a DNS record, a fixed
port — needs its name changed too.
:::

:::warning
`ignore_changes` is how you stop fighting another system. If an autoscaler owns
the replica count, listing it here means Terraform stops proposing to reset it.
Used carelessly it hides real drift, so list specific attributes rather than
reaching for `ignore_changes = all`.
:::

## apply -replace — recreate one resource

**What it does.** Forces a replacement of one resource, for when it is broken in a
way Terraform cannot detect.

```bash
$ terraform apply -replace=terraform_data.server
```

This replaced `terraform taint`, which is deprecated. The advantage is that the
intent appears in a plan you can read before anything happens.

## Real-world scenarios

**"I removed one subnet and Terraform wants to rebuild three."**

`count` with a list. The removed item shifted every later index. Switch to
`for_each` keyed by a stable name, and use `moved` blocks so the migration does
not rebuild anything.

**"`for_each` says the keys cannot be determined until apply."**

The keys come from something not yet created. Keys must be known at plan time, so
derive them from variables or locals rather than from another resource's output.

**"Changing a tag replaced our database."**

Read which field the plan annotated with `forces replacement`. If it genuinely is
unchangeable, `create_before_destroy` plus a new name is the safe route. If the
change is cosmetic, `ignore_changes` on that attribute avoids it entirely.

**"`prevent_destroy` did not stop someone deleting it."**

It only fails a plan that destroys a resource still in the configuration.
Deleting the block removes the guard along with the resource.

**"Terraform keeps resetting a value another tool manages."**

`ignore_changes` on that attribute. This is the normal arrangement when an HPA
owns replicas or a pipeline owns an image tag.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `count` over a list that changes | Every later index shifts, so removing one item rebuilds several resources | `for_each` keyed by a stable name, migrated with `moved` blocks |
| Alphabetising a list under `count` | Nothing was added or removed, and every resource is changed or replaced | `for_each = toset(...)` — a set has no order |
| `for_each` keys derived from another resource's output | `Error: Invalid for_each argument` — keys cannot be determined until apply | Derive keys from variables or locals, or split the apply in two |
| `ignore_changes = all` | Real drift becomes invisible and no plan ever reports it | List the specific attributes another system owns |
| `create_before_destroy` on something with a unique name | Both copies cannot exist at once, so the replacement fails | Change the name as part of the same change |
| Trusting `prevent_destroy` as a permission control | Deleting the resource block removes the guard along with the resource | Review, plus provider-side deletion protection |
| Using `terraform taint` | Deprecated, and the intent is recorded in state before you can read a plan | `terraform apply -replace=<address>` |

## Practice

A configuration manages three S3 buckets with
`count = length(var.bucket_names)`. Someone alphabetises the list, changing it
from `["logs", "assets", "backups"]` to `["assets", "backups", "logs"]`. What does
the plan propose?

Nothing was added or removed, and Terraform proposes to **change all three
buckets**. Every address now maps to a different name. `[0]` was `logs` and is now
`assets`, `[1]` was `assets` and is now `backups`, and so on.

For a bucket, `bucket` forces replacement, so that is three destroys and three
creates — of buckets containing data.

The same list under `for_each = toset(var.bucket_names)` produces an **empty
plan**. A set has no order, so every key still maps to the same resource. That is
the argument for `for_each`.

:::keypoints
- An address is an identity. `count` builds it from a position, `for_each` from a key.
- Removing a middle item under `count` shifts every later index: two resources moved to remove one.
- Reordering a list under `count` changes everything; under `for_each = toset(...)` it is an empty plan.
- `count` is right for a 0-or-1 switch and little else.
- `-/+` means destroy and recreate. Find the field annotated `forces replacement`.
- `prevent_destroy` fails a destroy plan, but deleting the block removes the guard too.
:::
