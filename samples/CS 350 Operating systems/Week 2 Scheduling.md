# Lecture 3: Scheduling (2026-09-15)
Scheduler :: picks which [[thread]] runs next
Round robin :: gives every [[thread]] a turn of the same length
Time slice :: the longest a [[thread]] runs before the [[scheduler]] takes over
Starvation :: when a [[thread]] never gets a turn
! A short [[time slice]] feels responsive but wastes time on each context switch
? How do priorities lead to starvation
- Low ones wait for as long as higher ones keep arriving.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Ready
  Ready --> Running: scheduled
  Running --> Ready: time is up
  Running --> Blocked: waits for a disk
  Blocked --> Ready: data arrives
  Running --> [*]
```
