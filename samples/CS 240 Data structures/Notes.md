# Lecture 1: Running time (2026-09-07)
Big O :: upper bound on how fast a running time grows
Big Theta :: tight bound, both upper and lower
Amortized cost :: average cost per operation over a long sequence, usually stated in [[Big O]]
! Drop constants and smaller terms in Big O
? Is Big Theta always better to state than Big O
- Only when the upper and lower bounds match. Otherwise there isn't one.

## Recursive code
Recurrence :: equation that gives a running time in terms of smaller inputs
Master theorem :: shortcut for solving a [[recurrence]] from divide and conquer

$$
T(n) = 2T(n/2) + O(n)
$$

This one is merge sort, and it solves to $O(n \log n)$.
??? redo the third case of the master theorem from the slides

# Lecture 2: Hashing (2026-09-14)
Hash table (aka hash map) :: maps keys to values with a [[hash function]]
- average lookup $O(1)$
- worst case $O(n)$, when everything collides
Hash function :: turns a key into an array index
Collision :: two keys that get the same index from the hash function
Chaining :: resolves a [[collision]] by keeping a [[linked list]] in each slot
Open addressing :: resolves a [[collision]] by looking for the next free slot
Load factor :: entries divided by slots in a [[hash table]]
! Resize when the [[load factor]] passes about 0.7, so inserts stay $O(1)$ amortized
? Why are table sizes often prime
- Keys that share a pattern then spread over more of the slots.

```python
def insert(table, key, value):
    i = hash(key) % len(table)
    table[i].append((key, value))
```

| | Chaining | Open addressing |
| --- | --- | --- |
| Memory | extra list nodes | none, but needs free slots |
| Deleting | easy | leaves markers behind |
| When nearly full | slows gently | slows badly |

# Lecture 3: Lists and trees (2026-09-21)
Linked list :: nodes that each point to the next one
Binary search tree (BST) :: tree where everything left is smaller and everything right is bigger
- search takes $O(\text{height})$
AVL tree :: [[BST]] that rebalances with a [[rotation]] after each change
Rotation :: local change that fixes the height and keeps the order
! An unbalanced [[BST]] is no faster than a linked list

```mermaid
graph TD
  8 --> 3
  8 --> 10
  3 --> 1
  3 --> 6
```

? How many rotations can one AVL insert need
TODO red-black trees, missed the last ten minutes

# Lecture 4: Heaps (2026-09-28)
Heap :: complete tree where each parent comes before its children
Priority queue :: always removes the most important item, usually built on a [[heap]]
Heapsort :: sorts by repeatedly removing the top of a [[heap]]
Sift down :: restores the heap after its top is removed
A [[heap]] is a tree like a [[BST]], but siblings can be in any order
! Building a [[heap]] from an array takes $O(n)$, not $O(n \log n)$
? When would you pick heapsort over quicksort
- When the worst case matters, or there is no memory to spare.

# Lecture 5: Graphs (2026-10-05)
Graph :: vertices joined by edges
Breadth-first search (BFS) :: explores a [[graph]] level by level, using a queue
Depth-first search (DFS) :: follows one path as far as it goes before backing up, using a stack
Dijkstra's algorithm :: finds shortest paths in a weighted [[graph]], using a [[priority queue]]
Topological sort :: orders a [[DAG]] so that every edge points forward, using [[DFS]]
! Use [[BFS]] for shortest paths only when every edge costs the same
? Why does Dijkstra fail with negative edges
