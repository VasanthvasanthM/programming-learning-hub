---
title: Terraform count, for_each and lifecycle
description: Why count renumbers everything when you remove an item and for_each does not, what forces a replacement, and how lifecycle blocks change the plan.
kind: lesson
track: devops
block: G · Terraform
order: 56
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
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

## The meta-arguments at a glance

| Argument | What it does |
| --- | --- |
| `count` | Create N copies, addressed `name[0]`, `name[1]` … |
| `for_each` | Create one per key, addressed `name["key"]` |
| `depends_on` | Force an ordering Terraform cannot infer |
| `lifecycle` | Change how replacement and destruction behave |
| `provider` | Use a non-default provider configuration |

## count — by position

```hcl
variable "names" {
  type    = list(string)
  default = ["api", "web", "worker"]
}

resource "terraform_data" "by_count" {
  count = length(var.names)
  input = var.names[count.index]
}
```

Inside the block, `count.index` is the position. The addresses are
`terraform_data.by_count[0]`, `[1]`, `[2]`.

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

## for_each — by key

```hcl
resource "terraform_data" "by_each" {
  for_each = toset(var.names)
  input    = each.key
}
```

Inside the block, `each.key` and `each.value` are the current entry. The
addresses are `terraform_data.by_each["api"]`, `["web"]`, `["worker"]`.

`for_each` takes a **set** or a **map**. Over a map you get both halves:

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

## Why it works — an address is an identity

Terraform tracks a resource by its **address**, and the address is what links
configuration to state. `count` builds the address from a position;
`for_each` builds it from a key. So changing a list changes the addresses under
`count` and leaves them alone under `for_each`.

Here is that run for real — the same list, the same removal, both forms side by
side:

```python
import os, re, subprocess, tempfile

work = tempfile.mkdtemp()
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

def tf(*args):
    done = subprocess.run(["terraform", *args, "-no-color"], cwd=work,
                          capture_output=True, text=True)
    return UUID.sub("<uuid>", (done.stdout + done.stderr)
                    .replace("\r\n", "\n").rstrip())

def write(names):
    with open(os.path.join(work, "main.tf"), "w", newline="\n") as fh:
        fh.write(f'''variable "names" {{
  type    = list(string)
  default = {names}
}}

resource "terraform_data" "by_count" {{
  count = length(var.names)
  input = var.names[count.index]
}}

resource "terraform_data" "by_each" {{
  for_each = toset(var.names)
  input    = each.key
}}
''')

write('["api", "web", "worker"]')
tf("init")
tf("apply", "-auto-approve")

print("addresses after the first apply:")
for line in tf("state", "list").split("\n"):
    print(f"  {line}")

# Remove "web" -- the MIDDLE item.
write('["api", "worker"]')
plan = tf("plan")

print('\nnow remove "web", the middle item. What does the plan do?\n')
for line in plan.split("\n"):
    stripped = line.strip()
    if (stripped.startswith("#") and ("will be" in stripped or "because" in stripped)) \
            or stripped.startswith("Plan:"):
        print(f"  {stripped}")

print()
counted = [l for l in plan.split("\n")
           if "by_count" in l and "will be" in l]
eached = [l for l in plan.split("\n")
          if "by_each" in l and "will be" in l]
print(f"  count   touched {len(counted)} resource(s)")
print(f"  for_each touched {len(eached)} resource(s)")
```

```output
addresses after the first apply:
  terraform_data.by_count[0]
  terraform_data.by_count[1]
  terraform_data.by_count[2]
  terraform_data.by_each["api"]
  terraform_data.by_each["web"]
  terraform_data.by_each["worker"]

now remove "web", the middle item. What does the plan do?

  # terraform_data.by_count[1] will be updated in-place
  # terraform_data.by_count[2] will be destroyed
  # (because index [2] is out of range for count)
  # terraform_data.by_each["web"] will be destroyed
  # (because key ["web"] is not in for_each map)
  Plan: 0 to add, 1 to change, 2 to destroy.

  count   touched 2 resource(s)
  for_each touched 1 resource(s)
```

Read that plan carefully, because it is the whole argument.

| | `count` | `for_each` |
| --- | --- | --- |
| Address | `name[0]`, `name[1]`, `name[2]` | `name["api"]`, `name["web"]` |
| Built from | The position in a list | A key in a set or map |
| Inside the block | `count.index` | `each.key` and `each.value` |
| Takes | A number | A set or a map |
| Removing a middle item | Every later index shifts, so **two** resources moved to remove one | Exactly one resource destroyed; the others keep their keys |
| Reordering the list | Every address maps to a different thing — changes or replacements across the board | An empty plan. A set has no order |
| Must be known at plan time | The length | The keys |
| Right for | A 0-or-1 switch | **Anything you will add to or remove from** |

:::warning
`count` touched two resources to remove one item. `by_count[1]` was *updated in
place* from `"web"` to `"worker"` — the resource that used to be "web" has been
mutated into the one that used to be "worker" — and `by_count[2]` was destroyed
because the index no longer exists. For `terraform_data` that is harmless; for a
database or a disk it means the wrong thing was destroyed.
:::

`for_each` touched exactly one. `by_each["web"]` was destroyed and nothing else
moved, because `api` and `worker` keep their keys regardless of position.

:::note
Migrating an existing `count` resource to `for_each` is not free — the addresses
change, so Terraform sees every one as destroyed and recreated. `moved` blocks
or `terraform state mv` are how you do it without rebuilding, which the state
lesson covers.
:::

## What forces a replacement

**What it means.** Some fields cannot be changed in place, so Terraform destroys
the resource and creates a new one. The plan marks it `-/+`.

```python
import os, re, subprocess, tempfile

work = tempfile.mkdtemp()
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

def tf(*args):
    done = subprocess.run(["terraform", *args, "-no-color"], cwd=work,
                          capture_output=True, text=True)
    return UUID.sub("<uuid>", (done.stdout + done.stderr)
                    .replace("\r\n", "\n").rstrip())

with open(os.path.join(work, "main.tf"), "w", newline="\n") as fh:
    fh.write('''variable "version_tag" {
  type    = string
  default = "1.0"
}

resource "terraform_data" "server" {
  triggers_replace = [var.version_tag]
  input            = { tag = var.version_tag }
}
''')

tf("init")
tf("apply", "-auto-approve")

print("changing a value that triggers replacement:\n")
plan = tf("plan", "-var", "version_tag=2.0")
for line in plan.split("\n"):
    stripped = line.strip()
    if stripped.startswith(("-/+", "~ triggers_replace", "# terraform_data", "Plan:")) \
            or "must be replaced" in stripped:
        print(f"  {stripped}")
```

```output
changing a value that triggers replacement:

  -/+ destroy and then create replacement
  # terraform_data.server must be replaced
  -/+ resource "terraform_data" "server" {
  ~ triggers_replace = [
  Plan: 1 to add, 0 to change, 1 to destroy.
```

The symbol `-/+ destroy and then create replacement` and the comment
`# terraform_data.server must be replaced` are what to look for. In a real
provider the plan also annotates the specific field with
`# forces replacement`, which tells you *which* attribute caused it.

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

```hcl
resource "terraform_data" "database" {
  input = { size = var.size }

  lifecycle {
    prevent_destroy       = true
    create_before_destroy = true
    ignore_changes        = [input]

    precondition {
      condition     = var.size >= 20
      error_message = "size must be at least 20 GB."
    }
  }
}
```

| Setting | What it does |
| --- | --- |
| `prevent_destroy` | **Fail any plan that would destroy this** |
| `create_before_destroy` | Create the replacement before removing the old one |
| `ignore_changes` | Stop reconciling listed attributes |
| `replace_triggered_by` | Replace this when another resource changes |
| `precondition` / `postcondition` | Assert something at plan or apply time |

Three of those deserve a note.

:::warning
`prevent_destroy` is a guard rail, not a lock. A plan that would destroy the
resource fails with an error — which is exactly what you want on a production
database. It does not stop you deleting the resource block from the
configuration, and once the block is gone so is the guard.
:::

:::note
`create_before_destroy` avoids downtime and demands room. Both copies exist at
once, so anything with a globally unique name — a bucket, a DNS record, a fixed
port — cannot use it without also changing the name.
:::

:::warning
`ignore_changes` is how you stop fighting another system. If an autoscaler owns
the replica count, listing it here means Terraform stops proposing to reset it.
Used carelessly it hides real drift, so list specific attributes rather than
reaching for `ignore_changes = all`.
:::

## apply -replace — recreate one resource

**What it does.** Forces a replacement of one resource, for when it is broken in
a way Terraform cannot detect.

```bash
$ terraform apply -replace=terraform_data.server
```

This replaced `terraform taint`, which is deprecated. The advantage is that the
intent appears in a plan you can read before anything happens, rather than being
recorded as a state modification first.

## Real-world scenarios

**"I removed one subnet and Terraform wants to rebuild three."**

`count` with a list. The removed item shifted every later index. Switch to
`for_each` keyed by a stable name, and use `moved` blocks so the migration does
not rebuild anything.

**"`for_each` says the keys cannot be determined until apply."**

```text
Error: Invalid for_each argument
The "for_each" value depends on resource attributes that cannot be determined
until apply.
```

The keys come from something not yet created. Keys must be known at plan time,
so derive them from variables or locals rather than from another resource's
output — or split the apply in two.

**"Changing a tag replaced our database."**

Read which field the plan annotated with `forces replacement`. If it genuinely
is unchangeable, `create_before_destroy` plus a new name is the safe route; if
the change is cosmetic, `ignore_changes` on that attribute avoids it entirely.

**"`prevent_destroy` did not stop someone deleting it."**

It only fails a plan that destroys a resource still in the configuration.
Deleting the block removes the guard along with the resource. Protection against
that is review and provider-side deletion protection, not Terraform.

**"Terraform keeps resetting a value another tool manages."**

`ignore_changes` on that attribute. This is the normal arrangement when an HPA
owns replicas or a deployment pipeline owns an image tag.

**"Can I make a resource depend on another without referencing it?"**

`depends_on`. Terraform infers ordering from references automatically, so you
only need this when the dependency is invisible — an IAM policy that must exist
before a service can use it, for instance.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `count` over a list that changes | Every later index shifts, so removing one item rebuilds several resources | `for_each` keyed by a stable name, migrated with `moved` blocks |
| Alphabetising a list under `count` | Nothing was added or removed, and every resource is changed or replaced | `for_each = toset(...)` — a set has no order, so reordering is an empty plan |
| `for_each` keys derived from another resource's output | `Error: Invalid for_each argument` — keys cannot be determined until apply | Derive keys from variables or locals, or split the apply in two |
| `ignore_changes = all` | Real drift becomes invisible and no plan ever reports it | List the specific attributes another system owns |
| `create_before_destroy` on something with a unique name | Both copies cannot exist at once, so the replacement fails | Change the name as part of the same change, or accept the downtime |
| Trusting `prevent_destroy` as a permission control | Deleting the resource block removes the guard along with the resource | Review, plus provider-side deletion protection |
| Using `terraform taint` | Deprecated, and the intent is recorded in state before you can read a plan | `terraform apply -replace=<address>`, which is reviewable |

## Practice

A configuration manages five S3 buckets with
`count = length(var.bucket_names)`. Someone alphabetises the list, changing it
from `["logs", "assets", "backups"]` to `["assets", "backups", "logs"]`. What
does the plan propose?

Nothing was added or removed — and Terraform proposes to **change all three
buckets**, because every address now maps to a different name. `[0]` was `logs`
and is now `assets`, `[1]` was `assets` and is now `backups`, and so on. For a
bucket, whose name cannot be changed in place, that is three replacements:
three buckets destroyed and three created, taking their contents with them.

**Sorting a list is a destructive operation under `count`**, which is a genuinely
alarming sentence and the clearest possible argument for `for_each`. Keyed by
name, the same reordering produces an empty plan, because a set has no order.

The migration is `for_each = toset(var.bucket_names)` plus a `moved` block per
bucket mapping `aws_s3_bucket.this[0]` to `aws_s3_bucket.this["logs"]` and so
on. Terraform then rewrites the addresses in state and proposes no changes at
all — which is the only acceptable way to make this change on buckets that hold
data.

:::keypoints
- An address is an identity: `count` builds it from a position, `for_each` from a key.
- Removing or reordering an item under `count` shifts every later index and rebuilds resources.
- Use `for_each` for anything you will add to or remove from; keep `count` for a 0-or-1 switch.
- `for_each` keys must be known at plan time, so derive them from variables, not another resource's output.
- A `-/+` plan means destroy and recreate — find the field annotated `forces replacement`.
- `prevent_destroy` is a plan-time guard rail, not a permission control, and deleting the block removes it.
:::
