# Timer state machine

Source: `client/src/features/timer/timerMachine.ts` (pure reducer, unit-tested
in `client/tests/unit/timerMachine.spec.ts`). Events come from `useTimer`:
space or pointer down is `press`, up is `release`, a `requestAnimationFrame`
loop sends `tick`, Escape sends `cancel`. All timestamps are
`performance.now()`.

## Without inspection

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> holding: press
  stopped --> holding: press
  holding --> ready: tick, held ≥ 300 ms
  holding --> idle: release early (false start)
  holding --> stopped: release early, previous result kept
  ready --> running: release (startAt = now)
  running --> stopped: press (result = now − startAt)
  running --> idle: cancel (solve discarded)
  stopped --> stopped: release of the stopping press (ignored)
```

## With WCA inspection

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> idle: press (armed)
  idle --> inspecting: release while armed
  stopped --> inspecting: press then release (armed)
  inspecting --> holding: press
  holding --> inspecting: release early (inspection keeps running)
  holding --> ready: tick, held ≥ 300 ms
  ready --> running: release, penalty from inspection time
  running --> stopped: press
```

Inspection penalty at the moment the solve starts:

| Inspection time | Penalty |
|---|---|
| ≤ 15 s | none |
| > 15 s and ≤ 17 s | +2 |
| > 17 s | DNF |

Flags:

- `pressed` filters key repeat and makes the release of the stopping press a
  no-op.
- `armed` is set only by a press in `idle` or `stopped` with inspection on, so
  stopping the timer never immediately starts the next inspection.
