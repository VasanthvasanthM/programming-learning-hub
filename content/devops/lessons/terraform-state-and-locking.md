---
title: Terraform state files and locking
description: What is really inside terraform.tfstate, why renaming a resource destroys it, and how remote backends and locking stop two applies colliding.
kind: lesson
track: devops
block: G · Terraform
order: 57
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-23
answer: State is Terraform's record of which real resource each address in your configuration maps to. Renaming a resource changes its address, so Terraform sees the old one destroyed and a new one created unless you move it in state. Remote backends add locking so two applies cannot run at once.
faq:
  - question: Why does renaming a resource destroy and recreate it?
    answer: Because Terraform identifies resources by address, not by name inside the cloud. A new address has no state entry, so it must be created, and the old address has no configuration, so it must be destroyed. A moved block or terraform state mv fixes it.
  - question: Is the state file sensitive?
    answer: Yes. It stores every attribute of every resource, including database passwords and generated keys, in plain text. Treat it as a secret, keep it out of Git and store it somewhere encrypted with access control.
  - question: What does terraform state rm do?
    answer: It makes Terraform forget a resource without touching the real thing. The resource keeps existing in the cloud and the next plan proposes creating it again, because Terraform no longer knows it is there.
  - question: Why do I need state locking?
    answer: Because two applies running at once can both read the same state, make conflicting changes and write over each other, leaving the record wrong. A remote backend takes a lock so the second one waits or fails.
  - question: Can I edit the state file by hand?
    answer: Avoid it. Use the state subcommands, which validate what they write. If you must edit, pull it, change it, and push it back with terraform state pull and push, and take a copy first.
---

State is the thing that makes Terraform work and the thing that goes wrong.

It is Terraform's record of **which real resource each address in your
configuration maps to**. Without it, Terraform could not tell the difference
between "create this" and "you already created this".

On this page you will learn how to:

- read what is actually inside a state file, secrets included
- rename a resource without rebuilding it, with `state mv` or a `moved` block
- tell `state rm` from `destroy` — one forgets, the other deletes
- configure a remote backend and understand what locking protects you from
- accept a manual change into state with `apply -refresh-only`

:::syntax
```bash
terraform state list            # every address under management
terraform state show <address>  # one resource's recorded attributes
terraform state mv <from> <to>  # rename an address, rebuilding nothing
```

The `state` subcommands act on Terraform's bookkeeping, never on real
infrastructure.
:::

## The commands at a glance

| Command | What it does |
| --- | --- |
| `terraform state list` | Every address under management |
| `terraform state show <addr>` | One resource's recorded attributes |
| `terraform show -json` | The whole state as JSON |
| `terraform state mv <from> <to>` | **Rename an address without rebuilding** |
| `terraform state rm <addr>` | Forget a resource, do **not** destroy it |
| `terraform import <addr> <id>` | Adopt an existing resource into state |
| `terraform state pull` / `push` | Read or replace the raw state |
| `terraform force-unlock <id>` | Release a stuck lock |
| `terraform refresh` | Update state from reality (now `apply -refresh-only`) |

## What is actually in the file

```python
import json, os, re, subprocess, tempfile

work = tempfile.mkdtemp()
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

def tf(*args):
    done = subprocess.run(["terraform", *args, "-no-color"], cwd=work,
                          capture_output=True, text=True)
    return UUID.sub("<uuid>", (done.stdout + done.stderr)
                    .replace("\r\n", "\n").rstrip())

with open(os.path.join(work, "main.tf"), "w", newline="\n") as fh:
    fh.write('''variable "db_password" {
  type      = string
  default   = "hunter2"
  sensitive = true
}

resource "terraform_data" "database" {
  input = {
    name     = "shop-db"
    password = var.db_password
  }
}

output "db_name" {
  value = terraform_data.database.output.name
}
''')

tf("init")
tf("apply", "-auto-approve")

with open(os.path.join(work, "terraform.tfstate")) as fh:
    state = json.load(fh)

print("top-level keys:", sorted(state.keys()))
print()
print(f"  version           {state['version']}   (the state FORMAT version)")
print(f"  serial            {state['serial']}   (incremented on every write)")
print(f"  resources         {len(state['resources'])}")
print(f"  outputs           {sorted(state['outputs'].keys())}")
print("  lineage           a random UUID, masked here -- identifies this state")
print()

resource = state["resources"][0]
print(f"the one resource: {resource['mode']} {resource['type']}.{resource['name']}")
instance = resource["instances"][0]
print(f"  attribute keys: {sorted(instance['attributes'].keys())}")
print()

# The point of this example.
password = instance["attributes"]["input"]["value"]["password"]
print(f"the variable was declared sensitive = true, and in the state file")
print(f"the password reads: {password!r}")
print()
print("terraform output redacts it:")
print("  " + tf("output").replace("\n", "\n  "))
print()
print("...and the state file does not. sensitive controls DISPLAY only.")
```

```output
top-level keys: ['check_results', 'lineage', 'outputs', 'resources', 'serial', 'terraform_version', 'version']

  version           4   (the state FORMAT version)
  serial            2   (incremented on every write)
  resources         1
  outputs           ['db_name']
  lineage           a random UUID, masked here -- identifies this state

the one resource: managed terraform_data.database
  attribute keys: ['id', 'input', 'output', 'triggers_replace']

the variable was declared sensitive = true, and in the state file
the password reads: 'hunter2'

terraform output redacts it:
  db_name = "shop-db"

...and the state file does not. sensitive controls DISPLAY only.
```

:::warning
That is the single most important fact about state. The variable was marked
`sensitive`, `terraform output` redacted it, and the state file holds it in
plain text anyway.
:::

Everything follows from that:

| Rule | What it means in practice |
| --- | --- |
| Never commit state to Git | Add `terraform.tfstate*` to `.gitignore`. If it is already committed, rotate every secret in it |
| Store it encrypted | An S3 bucket with encryption and a tight policy, not a shared drive and not a laptop |
| State access is credentials access | Anyone who can read state can read every secret in it, so grant it like production access |

## Why it works — state maps an address to a real thing

Terraform does not look up your resources by name in the cloud. It keeps a
mapping:

```text
   configuration address          state entry             real resource
   ----------------------         -----------             -------------
   terraform_data.database   ->   id <uuid>          ->   the actual thing
```

**The address is the identity.** So renaming the resource block changes the
identity, and Terraform concludes the old one is gone and a new one is needed:

```python
import os, re, subprocess, tempfile

work = tempfile.mkdtemp()
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

def tf(*args):
    done = subprocess.run(["terraform", *args, "-no-color"], cwd=work,
                          capture_output=True, text=True)
    return UUID.sub("<uuid>", (done.stdout + done.stderr)
                    .replace("\r\n", "\n").rstrip())

def config(name):
    with open(os.path.join(work, "main.tf"), "w", newline="\n") as fh:
        fh.write(f'resource "terraform_data" "{name}" {{\n'
                 f'  input = {{ name = "shop" }}\n}}\n')

def summary(label):
    plan = tf("plan")
    lines = [l.strip() for l in plan.split("\n")
             if "will be" in l or l.strip().startswith(("Plan:", "No changes"))]
    print(f"{label}")
    for line in lines:
        print(f"    {line}")
    print()

config("old_name")
tf("init")
tf("apply", "-auto-approve")
print("state after apply:", tf("state", "list"), "\n")

config("new_name")
summary("after renaming the block to new_name:")

print(tf("state", "mv", "terraform_data.old_name", "terraform_data.new_name"))
print()
summary("after terraform state mv:")

print(tf("state", "rm", "terraform_data.new_name"))
print(f"state list is now: {tf('state', 'list')!r}  (empty -- forgotten)")
print()
summary("after terraform state rm:")
print("Note the LAST plan: Terraform wants to CREATE it, because it no")
print("longer knows the resource exists. state rm forgets; it does not destroy.")
```

```output
state after apply: terraform_data.old_name

after renaming the block to new_name:
    # terraform_data.new_name will be created
    # terraform_data.old_name will be destroyed
    Plan: 1 to add, 0 to change, 1 to destroy.

Move "terraform_data.old_name" to "terraform_data.new_name"
Successfully moved 1 object(s).

after terraform state mv:
    No changes. Your infrastructure matches the configuration.

Removed terraform_data.new_name
Successfully removed 1 resource instance(s).
state list is now: ''  (empty -- forgotten)

after terraform state rm:
    # terraform_data.new_name will be created
    Plan: 1 to add, 0 to change, 0 to destroy.

Note the LAST plan: Terraform wants to CREATE it, because it no
longer knows the resource exists. state rm forgets; it does not destroy.
```

Three results there, each worth naming.

| Action | What the plan said | What it means |
| --- | --- | --- |
| Renamed the resource block | `1 to add, 0 to change, 1 to destroy` | No attribute changed; only the address did. On a database that is data loss from a refactor |
| `terraform state mv` | `No changes.` | It rewrites the address in state, so the existing resource is recognised under its new name |
| `terraform state rm` | `1 to add, 0 to change, 0 to destroy` | The real resource is still alive and Terraform has forgotten it, so the next apply tries to create a duplicate |

:::warning
`state rm` means *forget*. `destroy` means *delete*. Using `state rm` to "get
rid of" something leaves it running, unmanaged and billable — and using
`destroy` when you meant `state rm` deletes a resource you wanted to keep.
:::

## moved blocks — the reviewable version

**What they do.** Record a rename in the configuration instead of running a
command, so it goes through review and runs automatically everywhere.

```hcl
moved {
  from = terraform_data.old_name
  to   = terraform_data.new_name
}

resource "terraform_data" "new_name" {
  input = { name = "shop" }
}
```

```bash
$ terraform plan
Terraform will perform the following actions:

  # terraform_data.old_name has moved to terraform_data.new_name
    resource "terraform_data" "new_name" {
        id = "<uuid>"
    }

Plan: 0 to add, 0 to change, 0 to destroy.
```

:::tip
Prefer `moved` blocks to `state mv`. The command is a one-off on one machine;
the block is in the repository, reviewed with the rename, and applied by
everyone including CI. Leave it in place for a release or two, then delete it.
:::

## Remote backends and locking

:::warning
Local state lives on one laptop, so nobody else can apply and there is no
backup. Worse, there is no locking at all — two people can apply simultaneously
and the second write silently overwrites the first.
:::

```hcl
terraform {
  backend "s3" {
    bucket       = "riverside-terraform-state"
    key          = "shop/production/terraform.tfstate"
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
  }
}
```

```bash
$ terraform init -migrate-state
Initializing the backend...
Do you want to copy existing state to the new backend?
  Pre-existing state was found while migrating the previous "local" backend
  to the newly configured "s3" backend. Enter "yes" to copy and "no" to start
  with an empty state.

  Enter a value: yes

Successfully configured the backend "s3"! Terraform will automatically
use this backend unless the backend configuration changes.
```

| Backend | Locking via |
| --- | --- |
| `local` | **Nothing** |
| `s3` | A lock file in the bucket (`use_lockfile`), or DynamoDB on older setups |
| `azurerm` | Blob lease |
| `gcs` | Native object locking |
| `http` | Whatever the server implements |

**What a lock looks like when it works:**

```bash
$ terraform apply
Acquiring state lock. This may take a few moments...
```

**And when somebody else holds it:**

```bash
$ terraform apply
Error: Error acquiring the state lock

Error message: operation error S3: PutObject, https response error StatusCode: 412
Lock Info:
  ID:        9f3b7c1e-5a2d-8046-f7e1-c4b93a5d2e8f
  Path:      shop/production/terraform.tfstate.tflock
  Operation: OperationTypeApply
  Who:       ada@laptop
  Created:   2026-12-23 11:42:07.3 +0000 UTC

Terraform acquires a state lock to protect the state from being written
by multiple users at the same time.
```

**Read the `Who` and `Created` fields before doing anything.** If a colleague is
mid-apply, wait. If the lock is stale because a pipeline was killed, release it:

```bash
$ terraform force-unlock 9f3b7c1e-5a2d-8046-f7e1-c4b93a5d2e8f
```

:::warning
`force-unlock` is dangerous if the other apply is still running, because you
then get exactly the concurrent write the lock existed to prevent. Confirm the
other process is dead first — a cancelled CI job is the normal cause of a stale
lock, and a colleague mid-apply is not.
:::

## Drift and refresh

**What it does.** Updates state from reality without changing anything.

```bash
$ terraform plan -refresh-only
terraform_data.database: Refreshing state... [id=<uuid>]

Note: Objects have changed outside of Terraform

Terraform detected the following changes made outside of Terraform since the
last "terraform apply" which may have affected this plan:

  # aws_db_instance.main has changed
  ~ resource "aws_db_instance" "main" {
      ~ allocated_storage = 20 -> 100
        id                = "shop-db"
    }
```

```bash
$ terraform apply -refresh-only
```

That accepts reality into state **without** changing infrastructure — useful
when somebody's manual change was correct and you want state to agree before
deciding what the configuration should say. It is the honest alternative to
immediately reverting them.

:::note
`terraform refresh` is deprecated in favour of `apply -refresh-only`, which
shows you a plan first.
:::

## Real-world scenarios

**"We renamed a module and the plan wants to rebuild everything."**

Addresses changed. Add `moved` blocks mapping each old address to the new one,
and the plan collapses to zero changes. For a module rename that is one `moved`
block per resource, which is tedious and still much better than rebuilding.

**"Our state file is in Git."**

Treat every secret in it as compromised and rotate them, then move to a remote
backend and add `terraform.tfstate*` to `.gitignore`. Removing it from history
is secondary; the exposure already happened.

**"Two pipelines applied at once and state is wrong."**

That is the no-locking failure. Move to a backend with locking. To repair, pull
the state, compare against reality, and fix with `state rm` and `import` — there
is no automatic reconciliation.

**"`state rm` did not delete the resource."**

Correct, it was never meant to. It forgot it. The resource is still running and
unmanaged; either `import` it back or delete it in the console.

**"The lock is stuck after CI was cancelled."**

`terraform force-unlock <id>` with the ID from the error, **after** confirming
the pipeline is genuinely dead. Cancelled jobs are the normal cause of stale
locks.

**"Can two environments share one state file?"**

They can and they should not. One state per environment, in separate keys or
separate buckets, so a mistake in staging cannot destroy production and the lock
on one does not block the other.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Committing state to Git | Every secret in it is exposed in plain text, in history, to everyone with read access | Rotate the secrets, move to a remote backend, add `terraform.tfstate*` to `.gitignore` |
| Using local state with more than one person | No locking, no backup, and the state lives on one laptop | A remote backend with locking — `s3` with `use_lockfile`, `azurerm`, `gcs` |
| Thinking `sensitive` protects state | The value is redacted in output and stored in the file in plain text | Treat state access as production credentials access |
| Confusing `state rm` with `destroy` | The resource keeps running, unmanaged, and the next apply tries to create a duplicate | `state rm` plus deleting the resource block; `destroy` when you really mean delete |
| `force-unlock` while another apply is running | You cause exactly the concurrent write the lock existed to prevent | Read `Who` and `Created` in the error, confirm the process is dead, then unlock |
| Renaming resources without `moved` blocks | The plan proposes one destroy and one create per rename — data loss from a refactor | A `moved` block per address, reviewed with the rename |
| One state file for every environment | A staging mistake reaches production, and one lock blocks everybody | Separate keys or separate buckets, one per environment |
| `destroy -target` to stop managing something | The resource and its contents are deleted; `-target` only narrows *which* | `terraform state rm <address>` and delete the resource block |

## Practice

A colleague wants to stop managing an S3 bucket with Terraform but keep the
bucket and its contents. They run `terraform destroy -target=aws_s3_bucket.logs`.
What happens, and what should they have run?

**The bucket and everything in it is deleted.** `destroy` deletes real
infrastructure; `-target` only narrows *which* resource it deletes. The contents
are gone unless versioning and a backup exist.

What they wanted is `terraform state rm aws_s3_bucket.logs`, which removes the
resource from Terraform's record and leaves the bucket untouched. They must also
**delete the resource block from the configuration** in the same change —
otherwise the next plan sees a configured resource with no state entry and
proposes to create it, which for a bucket means a name clash and a failed apply.

The general rule worth carrying: **`destroy` acts on infrastructure, `state`
acts on bookkeeping.** When the goal is "Terraform should stop caring about
this", the answer is always a `state` subcommand plus a configuration change,
and never `destroy`.

:::keypoints
- State maps each configuration address to a real resource — the address is the identity.
- State holds every value in plain text, `sensitive` ones included. Anyone who can read it can read your secrets.
- Never commit state; store it in an encrypted remote backend with tight access control.
- Renaming a resource proposes a destroy and a create. `moved` blocks (preferred) or `state mv` fix that.
- `state rm` forgets a resource and leaves it running; `destroy` deletes it. They are not interchangeable.
- Local state has no locking at all. Use a backend that locks, and `force-unlock` only once the other process is confirmed dead.
- One state file per environment, so a staging mistake cannot reach production.
:::
