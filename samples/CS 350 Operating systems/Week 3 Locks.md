# Lecture 4: Locks (2026-09-22)
Race condition :: when the result depends on which [[thread]] gets there first
Critical section :: code that only one [[thread]] may run at a time
Lock (aka mutex) :: lets one [[thread]] at a time into a [[critical section]]
Semaphore :: a counter that threads wait on when it reaches zero

# Lecture 5: Deadlock (2026-09-24)
Deadlock :: threads that each hold a [[lock]] another one needs
! Always taking locks in the same order prevents [[deadlock]]
? What are the four conditions for deadlock
? Can a [[monitor]] deadlock
