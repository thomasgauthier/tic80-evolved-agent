# Autoharness

This repo is a clean handoff for a specific method:

- run a weaker coding model inside `pi --mode rpc`
- supervise it live from a stronger babysitter
- intercept meaningful actions with extensions
- choose `approve`, `disapprove`, `nudge`, or `heuristic suggestion`
- log those choices
- improve the heuristic harness until it agrees with the babysitter more often
- periodically cash that out into real downstream task success

The current proving ground is TIC-80 game creation with `tic80ctl`, but the method is more general than TIC-80.

The current extension stack is:

- [live-host-approval.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/live-host-approval.ts)
- [selene-on-lua-write.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/selene-on-lua-write.ts)
- [tic80-heuristic-suggestor.ts](/workspace/eval_based_iterative_loop/autoharness/pi_extensions/tic80-heuristic-suggestor.ts)

## Start Here

- [START_HERE.md](/workspace/eval_based_iterative_loop/autoharness/START_HERE.md)
  First document to read in this repo.
- [SKILL.md](/workspace/eval_based_iterative_loop/autoharness/skills/rpc-babysitting/SKILL.md)
  Execution manual for launching and babysitting the RPC agent, including the fresh-run-directory and login-shell requirements.
- [state/README.md](/workspace/eval_based_iterative_loop/autoharness/state/README.md)
  Filesystem-backed memory and note-taking instructions for future babysitters.

## Repo Layout

- [START_HERE.md](/workspace/eval_based_iterative_loop/autoharness/START_HERE.md)
  Short routing doc for a new agent.
- [SKILL.md](/workspace/eval_based_iterative_loop/autoharness/skills/rpc-babysitting/SKILL.md)
  Procedural user manual for RPC babysitting.
- [what_why_how.md](/workspace/eval_based_iterative_loop/autoharness/what_why_how.md)
  Complete project context, mental model, and current system state.
- [elevator_pitch.md](/workspace/eval_based_iterative_loop/autoharness/elevator_pitch.md)
  Short internal pitch.
- [pi_extensions](/workspace/eval_based_iterative_loop/autoharness/pi_extensions)
  The current extension stack.
- [boilerplate_workspace](/workspace/eval_based_iterative_loop/autoharness/boilerplate_workspace)
  Starter files for a supervised TIC-80 workspace.
- [launch_agent.sh](/workspace/eval_based_iterative_loop/autoharness/launch_agent.sh)
  Creates a fresh run directory, copies the scaffold, and launches `pi`.
- [state](/workspace/eval_based_iterative_loop/autoharness/state)
  Persistent notes for operator findings, model quirks, and harness lessons.
