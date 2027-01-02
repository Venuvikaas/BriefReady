# Scope Compiler and Firewall

Use Basic Review to turn one client request into reviewed scope. The compiler runs in the browser. The workspace keeps approvals, client replies and tests in memory until the user clears or refreshes the tab.

## Three-minute walkthrough

1. Open the reviewer and choose **Restaurant scope** under the synthetic examples. Start Basic Review. The original sentence establishes three pages, a contact form and a gallery.
2. In **Scope approvals**, inspect and approve the form and gallery. Approve the payment exclusion to generate a reviewed test specification. The source exclusion already prevents an implementation task from passing.
3. Open **Acceptance criteria**. Approve the form availability, gallery contents and payment exclusion tests. Form delivery stays open until a recipient is confirmed. Download the manifest and acceptance checklist.
4. Load the restaurant task plan and validate it. The form and gallery are authorized. Stripe payments and user login are blocked. The admin dashboard needs a client decision.
5. Compare the reply `Remove the gallery.` under Scope Delta. Attest the reply and approve the proposed change. The previous plan now refers to a stale revision. Select **Use current revision** and validate again. The gallery is blocked, and the contact form still passes.
6. Open the **Adversarial verification lab** and run the local mutations. Try the **Booking clarification** example to see how one unresolved decision affects four planning concerns.

## Manifest and structured tasks

The downloaded `scope-manifest.json` has schema version 1, a content-derived revision, original and approved follow-up documents, requirements, approved Given/When/Then specifications, and open decisions. Requirements have stable IDs, their current state and owner, typed values where available, and exact UTF-16 spans or labelled client attestation. The download includes the source text. Read it before sharing it with an agent.

The plan uses `schemaVersion`, `manifestRevision` and `tasks`. Each task has an `id`, `description`, normalized `subject`, `operation` and `requirementIds`. Use one supported action and subject per task. For example, use `Build contact form` with the `contact-form` subject and `implement` operation. Copy the current revision and requirement IDs from the workspace. The agent instructions download lists these rules for use with coding agents.

The gate checks the exact structured task against the current in-tab manifest. It also checks the description for a matching action and subject, the claimed requirement IDs, the owner and approval, and applicable source exclusions. It returns Authorized, Blocked, Needs approval, Unsupported or Invalid with evidence or the unresolved condition. It supports a bounded set of common website and app subjects. Broader wording and dependencies need a reviewer's judgment. The revision digest detects content mismatches. Client attestation records the user's acknowledgement. Code review, legal review and execution of tests are separate tasks.

## Scope Firewall CLI

Use Node.js 24 from a source checkout with `npm ci` already complete. Download the current reviewed manifest. Copy the proposed task plan JSON from the workspace into `task-plan.json`, or use the agent's plan with the same revision and requirement IDs. Save both files as UTF-8. Run either command below.

```sh
npm run scope:check -- scope-manifest.json task-plan.json
npm run --silent scope:check -- --json scope-manifest.json task-plan.json
```

The first command prints each task's status, source spans or attestation, and corrective step. The second writes the shared validator's JSON report to standard output for CI or agent tooling. Both run locally with no credentials or network calls.

| Exit code | Meaning |
| --- | --- |
| `0` | Every task is Authorized. |
| `1` | At least one task is Blocked, Needs approval, Unsupported or Invalid, or the plan refers to a stale revision. |
| `2` | The invocation or input files are invalid, or the manifest fails validation. |

After approving a Scope Delta, export the new manifest and update the plan's revision and requirement references before running the check again. Use a manifest from a review you trust. The revision digest checks file consistency without authenticating who approved the scope.

## Dependencies and acceptance

The graph links review decisions and evidence to proposed planning concerns for booking, access roles and content ownership. The graph counts each affected node once. The question planner uses downstream reach as a tie-breaker after the existing decision weights. A settled client answer makes planning concerns reviewable. Builder commitments still come from the scoped ledger.

Acceptance proposals are editable specifications. Approve or reject them individually. A changed or withdrawn source requirement makes its previous specification stale. Only current approved specifications compile into the manifest. The checklist export leaves room to record execution evidence.
