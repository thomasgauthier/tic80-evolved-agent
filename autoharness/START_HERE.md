# Start Here

This is the first file a new agent should read.

## Read In This Order

1. [SKILL.md](/workspace/eval_based_iterative_loop/autoharness/skills/rpc-babysitting/SKILL.md)
   Use this for the execution procedure, including the fresh-run-directory requirement and the `bash -lc` launch requirement.
2. [what_why_how.md](/workspace/eval_based_iterative_loop/autoharness/what_why_how.md)
   Use this for project context, current mental model, and system state.
3. [elevator_pitch.md](/workspace/eval_based_iterative_loop/autoharness/elevator_pitch.md)
   Use this for the short persuasive framing.
4. [state/README.md](/workspace/eval_based_iterative_loop/autoharness/state/README.md)
   Use this for filesystem memory expectations.

## Repo Structure

- [skills/rpc-babysitting](/workspace/eval_based_iterative_loop/autoharness/skills/rpc-babysitting)
  Procedural babysitting skill.
- [pi_extensions](/workspace/eval_based_iterative_loop/autoharness/pi_extensions)
  Current extension stack.
- [boilerplate_workspace](/workspace/eval_based_iterative_loop/autoharness/boilerplate_workspace)
  Starter workspace files for TIC-80 runs.
- [launch_agent.sh](/workspace/eval_based_iterative_loop/autoharness/launch_agent.sh)
  Creates a fresh run directory, copies the scaffold, and launches `pi`.
- [state](/workspace/eval_based_iterative_loop/autoharness/state)
  Filesystem-backed memory for findings from real sessions.

## Rule Of Separation

In this repo:

- [SKILL.md](/workspace/eval_based_iterative_loop/autoharness/skills/rpc-babysitting/SKILL.md) owns execution procedure
- the rest of the `.md` files own context, framing, and evolving memory

When you learn from actual runs, write those findings under [state](/workspace/eval_based_iterative_loop/autoharness/state).
