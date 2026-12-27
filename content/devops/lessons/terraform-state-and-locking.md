---
title: Terraform state files and locking
description: What is really inside terraform.tfstate, why renaming a resource destroys it, and how remote backends and locking stop two applies colliding.
kind: lesson
track: devops
block: G · Terraform
order: 57
runtime: terraform
version: Terraform 1.15
tested: yes
reviewed: 2026-12-27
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
configuration maps to**. Without it, Terraform could not tell "create this" from
"you already created this".

On this page you will learn how to:

- read what is actually inside a state file, secrets included
- rename a resource without rebuilding it, with `state mv` or a `moved` block
- tell `state rm` from `destroy` — one forgets, the other deletes
- configure a remote backend and understand what locking protects you from
- accept a manual change into state with `apply -refresh-only`

:::note
The state sessions below were really run against local state. The remote-backend
and locking sections are transcripts: an S3 bucket and a held lock cannot be
produced without an account.
:::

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
| `terraform state mv <from> <to>` | **Rename an address without rebuilding** |
| `terraform state rm <addr>` | Forget a resource, do **not** destroy it |
| `terraform import <addr> <id>` | Adopt an existing resource into state |
| `terraform force-unlock <id>` | Release a stuck lock |
| `terraform apply -refresh-only` | Accept reality into state, change nothing |

## What is actually in the file

The variable below is declared `sensitive = true`. Watch what `terraform output`
does with it, and then what the state file does:


```terraform
cat > main.tf <<'HCL'
variable "db_password" {
  type      = string
  sensitive = true
  default   = "hunter2"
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
HCL
terraform init
terraform apply -auto-approve
terraform output
ls
cat terraform.tfstate
```

```output
$ cat > main.tf <<'HCL'
variable "db_password" {
  type      = string
  sensitive = true
  default   = "hunter2"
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
      + input  = {
          + name     = "shop-db"
          + password = (sensitive value)
        }
      + output = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.

Changes to Outputs:
  + db_name = (known after apply)
terraform_data.database: Creating...
terraform_data.database: Creation complete after ...s [id=...]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.

Outputs:

db_name = "shop-db"
$ terraform output
db_name = "shop-db"
$ ls
main.tf  terraform.tfstate
$ cat terraform.tfstate
{
  "version": 4,
  "terraform_version": "1.15.3",
  "serial": 2,
  "lineage": "...",
  "outputs": {
    "db_name": {
      "value": "shop-db",
      "type": "string"
    }
  },
  "resources": [
    {
      "mode": "managed",
      "type": "terraform_data",
      "name": "database",
      "provider": "provider[\"terraform.io/builtin/terraform\"]",
      "instances": [
        {
          "schema_version": 0,
          "attributes": {
            "id": "...",
            "input": {
              "value": {
                "name": "shop-db",
                "password": "hunter2"
              },
              "type": [
                "object",
                {
                  "name": "string",
                  "password": "string"
                }
              ]
            },
            "output": {
              "value": {
                "name": "shop-db",
                "password": "hunter2"
              },
              "type": [
                "object",
                {
                  "name": "string",
                  "password": "string"
                }
              ]
            },
            "triggers_replace": null
          },
          "sensitive_attributes": [
            [
              {
                "type": "get_attr",
                "value": "input"
              },
              {
                "type": "get_attr",
                "value": "password"
              }
            ]
          ],
          "identity_schema_version": 0
        }
      ]
    }
  ],
  "check_results": null
}
```

:::warning
That is the single most important fact about state. The variable was marked
`sensitive`, `terraform output` redacted it, and the state file holds `hunter2`
in plain text anyway — twice.
:::

Look at `sensitive_attributes` near the bottom. Terraform **recorded that the
password is sensitive**, in the same file, right beside the plaintext. The flag
controls display and nothing else.

The other fields are worth knowing:

| Field | What it is |
| --- | --- |
| `version` | The state **format** version, not your Terraform version |
| `serial` | Incremented on every write. Two writers with the same serial is the collision locking prevents |
| `lineage` | A UUID identifying this state's history. A different lineage means a different state, not a newer one |
| `resources` | One entry per address, with every attribute recorded |

Everything follows from the plaintext:

| Rule | What it means in practice |
| --- | --- |
| Never commit state to Git | Add `terraform.tfstate*` to `.gitignore`. If it is already committed, rotate every secret in it |
| Store it encrypted | An S3 bucket with encryption and a tight policy, not a shared drive and not a laptop |
| State access is credentials access | Anyone who can read state can read every secret in it |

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


```terraform
cat > main.tf <<'HCL'
resource "terraform_data" "old_name" {
  input = "shop-db"
}
HCL
terraform init
terraform apply -auto-approve
terraform state list
cat > main.tf <<'HCL'
resource "terraform_data" "new_name" {
  input = "shop-db"
}
HCL
terraform plan
terraform state mv terraform_data.old_name terraform_data.new_name
terraform plan
terraform state rm terraform_data.new_name
terraform state list
terraform plan
```

```output
$ cat > main.tf <<'HCL'
resource "terraform_data" "old_name" {
  input = "shop-db"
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

  # terraform_data.old_name will be created
  + resource "terraform_data" "old_name" {
      + id     = (known after apply)
      + input  = "shop-db"
      + output = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.
terraform_data.old_name: Creating...
terraform_data.old_name: Creation complete after ...s [id=...]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.
$ terraform state list
terraform_data.old_name
$ cat > main.tf <<'HCL'
resource "terraform_data" "new_name" {
  input = "shop-db"
}
HCL
$ terraform plan
terraform_data.old_name: Refreshing state... [id=...]

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create
  - destroy

Terraform will perform the following actions:

  # terraform_data.new_name will be created
  + resource "terraform_data" "new_name" {
      + id     = (known after apply)
      + input  = "shop-db"
      + output = (known after apply)
    }

  # terraform_data.old_name will be destroyed
  # (because terraform_data.old_name is not in configuration)
  - resource "terraform_data" "old_name" {
      - id     = "..." -> null
      - input  = "shop-db" -> null
      - output = "shop-db" -> null
    }

Plan: 1 to add, 0 to change, 1 to destroy.

─────────────────────────────────────────────────────────────────────────────

Note: You didn't use the -out option to save this plan, so Terraform can't
guarantee to take exactly these actions if you run "terraform apply" now.
$ terraform state mv terraform_data.old_name terraform_data.new_name
Move "terraform_data.old_name" to "terraform_data.new_name"
Successfully moved 1 object(s).
$ terraform plan
terraform_data.new_name: Refreshing state... [id=...]

No changes. Your infrastructure matches the configuration.

Terraform has compared your real infrastructure against your configuration
and found no differences, so no changes are needed.
$ terraform state rm terraform_data.new_name
Removed terraform_data.new_name
Successfully removed 1 resource instance(s).
$ terraform state list
$ terraform plan

Terraform used the selected providers to generate the following execution
plan. Resource actions are indicated with the following symbols:
  + create

Terraform will perform the following actions:

  # terraform_data.new_name will be created
  + resource "terraform_data" "new_name" {
      + id     = (known after apply)
      + input  = "shop-db"
      + output = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.

─────────────────────────────────────────────────────────────────────────────

Note: You didn't use the -out option to save this plan, so Terraform can't
guarantee to take exactly these actions if you run "terraform apply" now.
```

Three results there, each worth naming.

| Action | What the plan said | What it means |
| --- | --- | --- |
| Renamed the resource block | `1 to add, 0 to change, 1 to destroy` | No attribute changed; only the address did. On a database that is data loss from a refactor |
| `terraform state mv` | `No changes.` | It rewrites the address in state, so the existing resource is recognised under its new name |
| `terraform state rm` | `1 to add, 0 to change, 0 to destroy` | The real resource is still alive and Terraform has forgotten it, so the next apply tries to create a duplicate |

Terraform even says why, in the first plan:
`# (because terraform_data.old_name is not in configuration)`.

:::warning
`state rm` means *forget*. `destroy` means *delete*. Using `state rm` to "get rid
of" something leaves it running, unmanaged and billable. Using `destroy` when you
meant `state rm` deletes a resource you wanted to keep.
:::

## moved blocks — the reviewable version

**What they do.** Record a rename in the configuration instead of running a
command, so it goes through review and runs automatically everywhere:


```terraform
cat > main.tf <<'HCL'
resource "terraform_data" "old_name" {
  input = "shop"
}
HCL
terraform init
terraform apply -auto-approve
cat > main.tf <<'HCL'
moved {
  from = terraform_data.old_name
  to   = terraform_data.new_name
}

resource "terraform_data" "new_name" {
  input = "shop"
}
HCL
terraform plan
```

```output
$ cat > main.tf <<'HCL'
resource "terraform_data" "old_name" {
  input = "shop"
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

  # terraform_data.old_name will be created
  + resource "terraform_data" "old_name" {
      + id     = (known after apply)
      + input  = "shop"
      + output = (known after apply)
    }

Plan: 1 to add, 0 to change, 0 to destroy.
terraform_data.old_name: Creating...
terraform_data.old_name: Creation complete after ...s [id=...]

Apply complete! Resources: 1 added, 0 changed, 0 destroyed.
$ cat > main.tf <<'HCL'
moved {
  from = terraform_data.old_name
  to   = terraform_data.new_name
}

resource "terraform_data" "new_name" {
  input = "shop"
}
HCL
$ terraform plan
terraform_data.new_name: Refreshing state... [id=...]

Terraform will perform the following actions:

  # terraform_data.old_name has moved to terraform_data.new_name
    resource "terraform_data" "new_name" {
        id     = "..."
        # (2 unchanged attributes hidden)
    }

Plan: 0 to add, 0 to change, 0 to destroy.

─────────────────────────────────────────────────────────────────────────────

Note: You didn't use the -out option to save this plan, so Terraform can't
guarantee to take exactly these actions if you run "terraform apply" now.
```

`# terraform_data.old_name has moved to terraform_data.new_name`, and
`Plan: 0 to add, 0 to change, 0 to destroy.` Same result as `state mv`, with a
record in the repository.

:::tip
Prefer `moved` blocks to `state mv`. The command is a one-off on one machine.
The block is in the repository, reviewed with the rename, and applied by everyone
including CI. Leave it in place for a release or two, then delete it.
:::

## Remote backends and locking

:::warning
Local state lives on one laptop, so nobody else can apply and there is no backup.
Worse, there is no locking at all. Two people can apply simultaneously and the
second write silently overwrites the first.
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

| Backend | Locking via |
| --- | --- |
| `local` | **Nothing** |
| `s3` | A lock file in the bucket (`use_lockfile`), or DynamoDB on older setups |
| `azurerm` | Blob lease |
| `gcs` | Native object locking |

**When somebody else holds the lock:**

```bash
$ terraform apply
Error: Error acquiring the state lock

Lock Info:
  ID:        9f3b7c1e-5a2d-8046-f7e1-c4b93a5d2e8f
  Path:      shop/production/terraform.tfstate.tflock
  Operation: OperationTypeApply
  Who:       ada@laptop
  Created:   2026-12-23 11:42:07.3 +0000 UTC
```

**Read the `Who` and `Created` fields before doing anything.** If a colleague is
mid-apply, wait. If the lock is stale because a pipeline was killed, release it
with `terraform force-unlock <id>`.

:::warning
`force-unlock` is dangerous if the other apply is still running. You then get
exactly the concurrent write the lock existed to prevent.

Confirm the other process is dead first. A cancelled CI job is the normal cause
of a stale lock; a colleague mid-apply is not.
:::

## Drift and refresh

**What it does.** Updates state from reality without changing anything.

```bash
$ terraform plan -refresh-only

Note: Objects have changed outside of Terraform

  # aws_db_instance.main has changed
  ~ resource "aws_db_instance" "main" {
      ~ allocated_storage = 20 -> 100
        id                = "shop-db"
    }
```

`terraform apply -refresh-only` then accepts reality into state **without**
changing infrastructure. That is useful when somebody's manual change was correct
and you want state to agree before deciding what the configuration should say.

:::note
`terraform refresh` is deprecated in favour of `apply -refresh-only`, which shows
you a plan first.
:::

## Real-world scenarios

**"We renamed a module and the plan wants to rebuild everything."**

Addresses changed. Add `moved` blocks mapping each old address to the new one,
and the plan collapses to zero changes, as above.

**"Our state file is in Git."**

Treat every secret in it as compromised and rotate them, then move to a remote
backend and add `terraform.tfstate*` to `.gitignore`. Removing it from history is
secondary; the exposure already happened.

**"Two pipelines applied at once and state is wrong."**

That is the no-locking failure. Move to a backend with locking. To repair, pull
the state, compare against reality, and fix with `state rm` and `import`.

**"`state rm` did not delete the resource."**

Correct, it was never meant to. It forgot it. The resource is still running and
unmanaged; either `import` it back or delete it in the console.

**"Can two environments share one state file?"**

They can and they should not. One state per environment, in separate keys or
buckets, so a mistake in staging cannot destroy production.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Committing state to Git | Every secret in it is exposed in plain text, in history, to everyone with read access | Rotate the secrets, move to a remote backend, add `terraform.tfstate*` to `.gitignore` |
| Using local state with more than one person | No locking, no backup, and the state lives on one laptop | A remote backend with locking |
| Thinking `sensitive` protects state | The value is redacted in output and stored in the file in plain text | Treat state access as production credentials access |
| Confusing `state rm` with `destroy` | The resource keeps running, unmanaged, and the next apply tries to create a duplicate | `state rm` plus deleting the resource block; `destroy` when you really mean delete |
| `force-unlock` while another apply is running | You cause exactly the concurrent write the lock existed to prevent | Read `Who` and `Created`, confirm the process is dead, then unlock |
| Renaming resources without `moved` blocks | The plan proposes one destroy and one create per rename | A `moved` block per address, reviewed with the rename |
| One state file for every environment | A staging mistake reaches production, and one lock blocks everybody | Separate keys or buckets, one per environment |
| `destroy -target` to stop managing something | The resource and its contents are deleted; `-target` only narrows *which* | `terraform state rm <address>` and delete the resource block |

## Practice

A colleague wants to stop managing an S3 bucket with Terraform but keep the bucket
and its contents. They run `terraform destroy -target=aws_s3_bucket.logs`. What
happens, and what should they have run?

**The bucket and everything in it is deleted.** `destroy` deletes real
infrastructure, and `-target` only narrows *which* resources it deletes. It does
not change what the verb does.

They wanted `terraform state rm aws_s3_bucket.logs`, which removes the entry from
state and leaves the bucket alone. The resource block must then be deleted from
the configuration too, or the next plan proposes creating a bucket that already
exists.

The session above shows that sequence. After `state rm`, the plan reads
`1 to add, 0 to change, 0 to destroy`. Terraform has forgotten the resource and
wants to build it again.

:::keypoints
- State records which real resource each address maps to. The address is the identity.
- Renaming a resource block is a destroy and a create unless you use `moved` or `state mv`.
- `state rm` forgets; `destroy` deletes. Mixing them up costs either a duplicate or the data.
- A `sensitive` value is redacted in output and stored in state in **plain text**, next to a note saying it is sensitive.
- Local state has no locking at all. Two applies overwrite each other silently.
- Read `Who` and `Created` before `force-unlock`, or you cause the collision the lock prevented.
:::
