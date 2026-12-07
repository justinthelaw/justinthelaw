# Protect

- Protect is admitted for Squirtle's level-28 and Mudkip's level-37 retry learnsets.
- [Pinned comparative Red source](https://github.com/pret/pmd-red/tree/013475aa04f5be3191e5527c186d9bfceae7cae0) routes the self move through `ProtectStatusTarget`: a fresh application draws `2..5` and stores one more turn, while an existing Protect status reports the duplicate without drawing or refreshing its timer.
- Protect shares the Reflect/Light Screen/Counter class and expires in the ordinary status tick with the native `Protect wore off!` message.
- The opening roster cannot contain both retained Protect learners, and no Tiny Woods wild knows the move.

- The incoming-move guard is separate from accuracy.
- It reports that the target protected itself, runs the selected target presentation, then plays native failed-move sound 342 for the leader or 343 for another attacker, reports that the target is unaffected, and emits the `9999` no-hit marker.
- It consumes no accuracy draw.
- Regular attacks and charged releases are blocked; fresh charge turns finish before target processing.

- The application animation uses effect 140 and sequence 708.
- The finite SE5 projection reuses existing wave 99 and adds no decoded sample bytes.
- Its 12 notes finish before sequence FINE at source tick 178 (PCM frame 79), while the 27-tick visual may finish earlier.
- The existing dynamic SE5/SE6/shared admission can reject competing sequence cues at capacity, so this is source-backed routing rather than a blanket all-audible claim.
- Guarded 342/343 receipts use a separate source-bound request counter before entering their unchanged SE2 player.
- The 129 admitted party pairs contain no Squirtle/Mudkip pair, and no Tiny Woods wild learns Protect, so one holder leaves at most eleven attackers.
- Five admitted move passes per actor bound the complete result at 55 requests; each published cue subset is therefore also within its local 55-request counter.
- SE2 replacement timing remains unchanged.
- Battle media remains inside three banks, 4 MiB decoded, and the 3 MiB distribution cap.

- The typed blocked-target receipt adds at most two events per protected target
  attempt beyond the earlier protected message. Even the existing conservative
  74-attempt result bound adds only 148 events to the prior 5,777-event proof,
  remaining below `MAX_EVENTS=8192`; this is a capacity bound, not a claim that
  74 protected attempts are reachable.

- Protect's shield artwork is loaded but its active bit is absent from current
  `statusMask()`; [status indicators](blue-status-effects.md) records this gap.
  No natural high-level cast or Blue device/audio identity is claimed.
