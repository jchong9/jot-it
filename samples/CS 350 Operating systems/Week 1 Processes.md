# Lecture 1: Processes (2026-09-08)
Process :: a running program with its own memory
Thread :: one line of execution inside a [[process]], sharing its memory
Context switch :: saving one [[thread]] and loading another
- the direct cost is small
- the cold cache afterwards costs more
! Threads share the heap but each has its own stack
? What does fork return
- Zero in the child, and the child's id in the parent.

# Lecture 2: System calls (2026-09-10)
Kernel :: the part of the system that runs with full privileges
System call :: how a [[process]] asks the [[kernel]] to do something
Trap :: a jump into the [[kernel]] caused by an error or a [[system call]]
TBD what happens to the registers during a trap
