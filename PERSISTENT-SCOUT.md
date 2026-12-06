# Persistent Scout research architecture (draft)

The queue expands each task into individual item/vendor assignments, saves every result, checkpoints cumulative evidence using the pinned publisher, and requires verified final publication and no unresolved work to report complete. Provider failure leaves work pending; actual retailer restrictions may be recorded with evidence.

## Local execution
Requires Node 20+, authenticated GitHub CLI, and a trusted authorized research adapter. Set SCOUT_PRIVATE_ZIP privately (never commit it). State is in the local XDG state directory. The original runner blob hash is checked before execution.

Commands: node scout-local.cjs start | status | next | submit | run /path/to/trusted-adapter.cjs . Submit reads one real evidence result from stdin. Run drains the queue with early and five-assignment checkpoints. Start refuses to overwrite an unfinished mission.

Adapter exports async research(assignment,plan), returning {outcome,notes,method,quote_attempts,observations}. Follow plan.policy and README v1, actual UTC lookup timestamps, exact variants and quantities, cost evidence for each amount, and no private data. Report actual access restrictions; throw provider outages rather than claiming search coverage. Use only authorized sources allowing intended collection and public republication. No paid services, purchases, access bypass or Camel automation.

## Qualification
Synthetic 390-assignment test passed interruption after 17, resume of 373, final fixture publication and outage preserving pending work. No fixture evidence entered production. CLI syntax checked; local GitHub CLI, live research adapter, and scheduling not tested. No live research adapter bundled. Current connector sandbox has no callable web research provider. Next gates: authorized no-recurring-cost backend or persistent browser agent, live tracking and discovery, interruption and actual price readback, complete coverage, rejection correction and stale mission rollover before unattended deployment. Keep existing production task until replacement qualified.