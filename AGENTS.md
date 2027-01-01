# Repository Instructions

Before starting any coding task in this repository, read:

```text
docs/DEVELOPMENT_RULES.md
```

Follow those project-specific rules even if the user did not mention them in the request.

Verification is strictly time-boxed. In the Codex VS Code extension on Windows, use the configured Playwright MCP browser for interactive visual checks; the built-in Browser is not available in the IDE extension. Attempt browser verification at most once per scope, never retry an unavailable browser, and stop any Playwright MCP or repository Playwright run that has no result within 30 seconds. Use the fallback checks and targeted deterministic tests defined in `docs/DEVELOPMENT_RULES.md`; do not spend repeated attempts on broken browser or test-server infrastructure.

## Core Invariants

These rules apply to every change, without exceptions (full text: "Инварианты Core" in `docs/OPEN_ABUNDANCE_MASTER_PLAN.md`):

- Core always earns `0.0633%` per day. Accrual is never stopped or reduced by any event; the coverage traffic light limits only withdrawals and new withdrawable rewards.
- Core is non-decreasing and inalienable: it cannot be reduced, sold, transferred, inherited, converted back to Wallet, pledged as an asset or seized. Only a contractual direction of future income is allowed (installments, P2P pledge).
- If the user has an installment obligation, up to 50% of the daily accrual goes first to repayment.
- Bought, earned and rewarded Core behave identically.

## FOUNDER OS Mode

When the user explicitly says `FOUNDER OS`, `что делать дальше`, or `статус проекта`, read `docs/FOUNDER_OS.md` completely and follow it for that request.

FOUNDER OS is a read-only operating review by default. Do not change project state until the user explicitly asks to carry out the recommended work.

## Image queue

When the user asks to take the next image task ("очередь картинок", "задание на картинку"), follow [docs/image-queue/README.md](docs/image-queue/README.md): draw with the built-in image generation tool and change only `docs/image-queue/`.

## Documentation and delivery

Check shared working memory before taking a task and leave a brief handoff when pausing or finishing tracked work. See [operations](docs/AI_OPERATIONS.md).

For project analysis, run `node scripts/project-context.mjs` with an optional tracker ID before opening large files. For cross-agent work and integration boundaries read the [operations guide](docs/AI_OPERATIONS.md). The [short brief](docs/PROJECT_BRIEF.md) routes agents to canonical sources.

Use [the documentation map](docs/README.md) to find the relevant plan. Keep priorities, owners and delivery status in [the tracker](docs/MASTER_KANBAN.md). Update the existing topic document with decisions, acceptance criteria and verified results. Label proposals and dated snapshots clearly. Preserve unique context and check links and file consumers before retiring duplicate material.

For this project, unless the user specifies otherwise, push completed, verified work to `origin/main` without a separate confirmation. Review the outgoing commits, exclude unrelated work, follow the pre-push checks in the development rules and verify the remote commit. Never force-push to main.
