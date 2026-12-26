"""Curated CS Quiz & Flashcard bank covering SDE-1, BARC/ISRO CS & Backend tracks."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Query
from pydantic import BaseModel

router = APIRouter(prefix="/api/practice", tags=["Practice Hub"])


class PracticeQuestion(BaseModel):
    id: str
    subject: str
    track: str
    difficulty: int
    prompt: str
    answer_summary: str
    options: list[str]
    correct_index: int
    explanation: str


PRACTICE_BANK: list[PracticeQuestion] = [
    PracticeQuestion(
        id="os-tlb-1",
        subject="Operating Systems",
        track="BARC/ISRO CS",
        difficulty=3,
        prompt=(
            "A system uses a 2-level page table, 100 ns memory access, 10 ns TLB lookup, "
            "and a 90% TLB hit rate. What is the Effective Memory Access Time (EMAT)?"
        ),
        answer_summary="130 ns = 0.90 × (10 + 100) + 0.10 × (10 + 3×100)",
        options=["110 ns", "120 ns", "130 ns", "140 ns"],
        correct_index=2,
        explanation=(
            "On a TLB hit (90%), time = 10 ns (TLB) + 100 ns (data) = 110 ns. "
            "On a TLB miss (10%), a 2-level page table needs 2 lookups + 1 data access = 300 ns, "
            "plus 10 ns TLB = 310 ns. EMAT = 0.9×110 + 0.1×310 = 99 + 31 = 130 ns."
        ),
    ),
    PracticeQuestion(
        id="os-deadlock-2",
        subject="Operating Systems",
        track="BARC/ISRO CS",
        difficulty=2,
        prompt="Which Coffman condition is broken by imposing a strict global ordering on lock acquisition?",
        answer_summary="Circular Wait — ordered acquisition prevents cycles in the resource-allocation graph.",
        options=["Mutual Exclusion", "Hold and Wait", "No Preemption", "Circular Wait"],
        correct_index=3,
        explanation=(
            "If every thread acquires locks in strictly increasing lock ID order (L1 < L2 < ... < Lk), "
            "no cycle can ever form in the wait-for graph, eliminating Circular Wait."
        ),
    ),
    PracticeQuestion(
        id="os-mutex-3",
        subject="Operating Systems",
        track="Off-Campus SDE-1",
        difficulty=3,
        prompt="What is the primary semantic difference between a mutex and a binary semaphore?",
        answer_summary="Mutex enforces thread ownership (only owner unlocks) and supports priority inheritance.",
        options=[
            "Semaphores only work on single-core CPUs",
            "A mutex enforces ownership; only the locking thread may unlock it",
            "A binary semaphore prevents priority inversion automatically",
            "Mutexes cannot be used between threads in the same process",
        ],
        correct_index=1,
        explanation=(
            "Mutexes track ownership, enabling safe unlock enforcement and priority inheritance. "
            "Semaphores are signaling counters without ownership—any thread can call signal()/post()."
        ),
    ),
    PracticeQuestion(
        id="dbms-bcnf-1",
        subject="DBMS",
        track="BARC/ISRO CS",
        difficulty=3,
        prompt="Which property is guaranteed by 3NF decomposition but NOT always by BCNF decomposition?",
        answer_summary="Dependency preservation (both 3NF and BCNF guarantee lossless-join).",
        options=[
            "Lossless-join decomposition",
            "Elimination of all redundancy",
            "Dependency preservation",
            "Atomicity of attributes",
        ],
        correct_index=2,
        explanation=(
            "Every relation can be decomposed into BCNF with lossless-join, yet some functional "
            "dependencies may span multiple resulting tables. 3NF always achieves both lossless-join "
            "and dependency preservation."
        ),
    ),
    PracticeQuestion(
        id="dbms-mvcc-2",
        subject="DBMS",
        track="Backend Engineer",
        difficulty=4,
        prompt="Under PostgreSQL MVCC, why is periodic VACUUM essential even if you never run DELETE?",
        answer_summary="UPDATE creates dead tuples, bloat, and risks transaction ID (TXID) wraparound.",
        options=[
            "PostgreSQL doesn't update indexes during INSERT",
            "UPDATE writes new row versions leaving dead tuples and old TXIDs",
            "VACUUM compiles SQL queries into native machine code",
            "VACUUM disables Read Committed isolation automatically",
        ],
        correct_index=1,
        explanation=(
            "In MVCC, every UPDATE marks the old tuple's xmax and appends a new tuple. "
            "VACUUM reclaims dead tuples, updates the visibility map for Index-Only Scans, "
            "and freezes old TXIDs to prevent wraparound."
        ),
    ),
    PracticeQuestion(
        id="dbms-index-3",
        subject="DBMS",
        track="Backend Engineer",
        difficulty=3,
        prompt=(
            "Which index best speeds up: SELECT status FROM orders WHERE user_id = $1 "
            "ORDER BY created_at DESC LIMIT 20?"
        ),
        answer_summary="Composite covering index: (user_id, created_at DESC) INCLUDE (status).",
        options=[
            "Hash index on status",
            "Single-column index on created_at",
            "(user_id, created_at DESC) INCLUDE (status)",
            "(status, user_id, created_at)",
        ],
        correct_index=2,
        explanation=(
            "Put the equality filter (user_id) first, the sort column (created_at DESC) second, "
            "and INCLUDE (status) so PostgreSQL can satisfy the query with an Index-Only Scan."
        ),
    ),
    PracticeQuestion(
        id="cn-tcp-1",
        subject="Computer Networks",
        track="BARC/ISRO CS",
        difficulty=4,
        prompt=(
            "In TCP Reno during Congestion Avoidance with cwnd = 32 MSS, a retransmission "
            "timeout occurs. What are the new values of ssthresh and cwnd?"
        ),
        answer_summary="ssthresh = 16 MSS (cwnd/2), cwnd = 1 MSS (re-enters Slow Start).",
        options=[
            "ssthresh = 16 MSS, cwnd = 19 MSS",
            "ssthresh = 16 MSS, cwnd = 1 MSS",
            "ssthresh = 32 MSS, cwnd = 16 MSS",
            "ssthresh = 8 MSS, cwnd = 1 MSS",
        ],
        correct_index=1,
        explanation=(
            "A timeout indicates severe congestion: TCP sets ssthresh = cwnd/2 (16 MSS) and resets "
            "cwnd = 1 MSS to restart Slow Start. (3 duplicate ACKs trigger Fast Recovery with cwnd = ssthresh + 3 MSS.)"
        ),
    ),
    PracticeQuestion(
        id="cn-http-2",
        subject="Computer Networks",
        track="Backend Engineer",
        difficulty=3,
        prompt="Why does HTTP/3 replace TCP with QUIC (built on UDP)?",
        answer_summary="Eliminates TCP-level head-of-line blocking across multiplexed streams and cuts handshake RTT.",
        options=[
            "UDP guarantees in-order packet delivery without ACKs",
            "To eliminate TCP-level head-of-line blocking between multiplexed streams",
            "Because HTTP/2 did not support TLS encryption",
            "To bypass DNS resolution completely",
        ],
        correct_index=1,
        explanation=(
            "In HTTP/2, one lost TCP packet stalls all multiplexed streams sharing that connection. "
            "QUIC handles independent stream loss recovery over UDP and embeds TLS 1.3 for 1-RTT/0-RTT handshakes."
        ),
    ),
    PracticeQuestion(
        id="coa-pipe-1",
        subject="COA",
        track="BARC/ISRO CS",
        difficulty=4,
        prompt=(
            "In a 5-stage RISC pipeline (IF, ID, EX, MEM, WB) with full forwarding, which "
            "hazard still forces at least a 1-cycle stall bubble?"
        ),
        answer_summary="Load-use RAW hazard (data isn't available until after the MEM stage).",
        options=[
            "ALU-to-ALU RAW hazard",
            "Load-use RAW hazard",
            "WAW hazard",
            "Structural hazard on separate I/D caches",
        ],
        correct_index=1,
        explanation=(
            "An ALU result can be forwarded from the EX/MEM register to the next instruction's EX stage, "
            "but a load value only emerges after MEM, forcing 1 stall cycle for an immediately dependent instruction."
        ),
    ),
    PracticeQuestion(
        id="dsa-dijkstra-1",
        subject="DSA",
        track="Off-Campus SDE-1",
        difficulty=3,
        prompt="Why can Dijkstra's algorithm produce incorrect shortest paths when negative edge weights exist?",
        answer_summary="It greedily finalizes vertices assuming path costs can never decrease later.",
        options=[
            "Binary heaps cannot store negative integers",
            "Greedy settlement assumes adding an edge never decreases path cost",
            "It only works on directed acyclic graphs (DAGs)",
            "It runs in O(V^2) instead of O(VE)",
        ],
        correct_index=1,
        explanation=(
            "Once Dijkstra pops the minimum-distance vertex u, it assumes no alternate path can beat dist[u]. "
            "A negative edge encountered later can violate that invariant; use Bellman-Ford instead."
        ),
    ),
    PracticeQuestion(
        id="dsa-lru-2",
        subject="DSA",
        track="Off-Campus SDE-1",
        difficulty=3,
        prompt="Which data-structure pairing achieves O(1) get() and put() for an LRU Cache?",
        answer_summary="Hash map (key → node) + Doubly linked list ordered by recency.",
        options=[
            "Sorted array + binary search",
            "Hash map + singly linked list",
            "Hash map + doubly linked list with sentinel nodes",
            "Min-heap + stack",
        ],
        correct_index=2,
        explanation=(
            "A doubly linked list supports O(1) arbitrary node removal and move-to-front given the node "
            "pointer stored in the hash map. Dummy head/tail sentinels simplify edge cases cleanly."
        ),
    ),
    PracticeQuestion(
        id="sd-cache-1",
        subject="System Design",
        track="Backend Engineer",
        difficulty=4,
        prompt="Which technique most directly stops 10,000 concurrent requests from hitting the DB when a hot cache key expires?",
        answer_summary="Request coalescing (singleflight / distributed lock) + jittered TTLs.",
        options=[
            "Increasing database connection timeout to 60s",
            "Request coalescing (singleflight) so only one worker recomputes the key",
            "Storing all keys without TTL indefinitely",
            "Disabling Redis persistence (RDB/AOF)",
        ],
        correct_index=1,
        explanation=(
            "Request coalescing/singleflight ensures only one caller queries the database on a miss while "
            "others wait for the populated value. Combining this with jittered TTLs prevents thundering herds."
        ),
    ),
]


@router.get(
    "/questions",
    response_model=list[PracticeQuestion],
    summary="Fetch curated CS quiz & flashcard questions filtered by track or subject",
)
async def get_practice_questions(
    track: Optional[str] = Query(default=None),
    subject: Optional[str] = Query(default=None),
) -> list[PracticeQuestion]:
    items = PRACTICE_BANK
    if track and track != "All":
        items = [q for q in items if q.track == track]
    if subject and subject != "All":
        items = [q for q in items if q.subject == subject]
    return items
