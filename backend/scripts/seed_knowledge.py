"""Seed script populating cs_knowledge_chunks with 1536-dim pgvector embeddings.

Usage:
    cd backend
    python -m scripts.seed_knowledge
"""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy import select

from app.db.models import CSKnowledgeChunk
from app.db.session import AsyncSessionLocal, init_db
from app.services.embedding_service import generate_embeddings_batch

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

KNOWLEDGE_SEEDS: list[dict[str, object]] = [
    {
        "subject": "Operating Systems",
        "topic": "Virtual Memory, Paging & TLB",
        "track": "BARC/ISRO CS",
        "difficulty": 3,
        "source": "Silberschatz OS Concepts",
        "content": (
            "Virtual memory decouples logical addresses from physical frames via page tables. "
            "TLB (Translation Lookaside Buffer) caches recent VPN->PFN mappings; Effective Memory "
            "Access Time = hit_rate*(t_tlb + t_mem) + (1-hit_rate)*(t_tlb + (k+1)*t_mem) for a "
            "k-level page table. Thrashing happens when the working set exceeds available frames, "
            "dramatically raising page fault frequency and collapsing CPU utilization."
        ),
    },
    {
        "subject": "Operating Systems",
        "topic": "Deadlocks & Banker's Algorithm",
        "track": "All",
        "difficulty": 3,
        "source": "Silberschatz OS Concepts",
        "content": (
            "A deadlock requires four Coffman conditions simultaneously: Mutual Exclusion, "
            "Hold and Wait, No Preemption, and Circular Wait. Prevention breaks at least one "
            "condition (e.g., global lock ordering breaks Circular Wait). Banker's Algorithm "
            "avoids deadlock by checking whether granting a resource request preserves a safe "
            "sequence where every process can finish using Need <= Available."
        ),
    },
    {
        "subject": "Operating Systems",
        "topic": "Process Synchronization, Mutex vs Semaphore",
        "track": "All",
        "difficulty": 4,
        "source": "OSTEP",
        "content": (
            "A mutex enforces ownership (only the locking thread may unlock it) and supports "
            "priority inheritance to mitigate priority inversion. A counting semaphore has no "
            "ownership and tracks resource capacity with atomic wait/signal operations. "
            "On multicore CPUs, correctness relies on hardware atomic primitives (CAS/LL-SC) "
            "and memory barriers to prevent reordering."
        ),
    },
    {
        "subject": "DBMS",
        "topic": "Normalization, BCNF & Lossless Join",
        "track": "BARC/ISRO CS",
        "difficulty": 3,
        "source": "Korth DBMS",
        "content": (
            "BCNF requires that for every non-trivial functional dependency X -> Y, X is a "
            "superkey. Every BCNF decomposition is guaranteed lossless-join, though not always "
            "dependency-preserving (unlike 3NF, which preserves all FDs and is lossless). "
            "Check lossless join of R1, R2 via whether (R1 ∩ R2) is a superkey of R1 or R2."
        ),
    },
    {
        "subject": "DBMS",
        "topic": "B+ Tree Indexing & Query Optimization",
        "track": "Backend Engineer",
        "difficulty": 4,
        "source": "Database Internals",
        "content": (
            "B+ trees store routing keys in internal nodes and all records/pointers in doubly "
            "linked leaf nodes, maximizing fanout and enabling fast range scans. In PostgreSQL, "
            "composite indexes follow the leftmost prefix rule; a covering index (INCLUDE clause) "
            "enables Index-Only Scans once the visibility map confirms pages are all-visible."
        ),
    },
    {
        "subject": "DBMS",
        "topic": "MVCC, Isolation Levels & Anomalies",
        "track": "All",
        "difficulty": 4,
        "source": "PostgreSQL Docs",
        "content": (
            "SQL defines four isolation levels: Read Uncommitted, Read Committed, Repeatable Read, "
            "and Serializable. PostgreSQL implements MVCC using tuple xmin/xmax transaction IDs so "
            "readers do not block writers and writers do not block readers. Snapshot Isolation "
            "prevents dirty/non-repeatable reads but permits write skew unless SSI (Serializable "
            "Snapshot Isolation) detects dangerous rw-antidependency cycles."
        ),
    },
    {
        "subject": "Computer Networks",
        "topic": "TCP Congestion Control (AIMD, Reno, BBR)",
        "track": "BARC/ISRO CS",
        "difficulty": 4,
        "source": "Kurose & Ross",
        "content": (
            "TCP starts in Slow Start (cwnd doubles per RTT up to ssthresh), then enters Congestion "
            "Avoidance (linear +1 MSS per RTT). On 3 duplicate ACKs (Fast Retransmit), TCP Reno sets "
            "ssthresh = cwnd/2 and cwnd = ssthresh + 3 MSS (Fast Recovery). On timeout, ssthresh = cwnd/2 "
            "and cwnd resets to 1 MSS. BBR models bottleneck bandwidth and min RTT instead of loss."
        ),
    },
    {
        "subject": "Computer Networks",
        "topic": "HTTP/2, TLS Handshake & Latency",
        "track": "Backend Engineer",
        "difficulty": 3,
        "source": "High Performance Browser Networking",
        "content": (
            "HTTP/2 multiplexes concurrent streams over a single TCP connection with HPACK header "
            "compression, eliminating HTTP-level head-of-line blocking—though TCP-level HoL blocking "
            "remains until HTTP/3 moves to QUIC over UDP. TLS 1.3 reduces the handshake to 1-RTT "
            "(and optional 0-RTT resumption) while mandating ephemeral forward-secret key exchange."
        ),
    },
    {
        "subject": "Computer Organization & Architecture",
        "topic": "Instruction Pipelining & Hazards",
        "track": "BARC/ISRO CS",
        "difficulty": 4,
        "source": "Patterson & Hennessy",
        "content": (
            "A 5-stage RISC pipeline (IF, ID, EX, MEM, WB) faces structural, data (RAW, WAR, WAW), "
            "and control hazards. Forwarding/bypassing resolves most RAW hazards without stalling, "
            "except load-use hazards which incur a 1-cycle bubble unless scheduled away. "
            "Speedup = Ideal_CPI * k / (1 + Stall_Cycles_Per_Instruction)."
        ),
    },
    {
        "subject": "Data Structures & Algorithms",
        "topic": "Dynamic Programming & State Compression",
        "track": "Off-Campus SDE-1",
        "difficulty": 3,
        "source": "CLRS",
        "content": (
            "Dynamic programming applies when a problem exhibits optimal substructure and "
            "overlapping subproblems. Convert top-down memoization to bottom-up tabulation to "
            "remove recursion stack overhead, then apply rolling arrays when transition dp[i] "
            "depends only on dp[i-1]. Always analyze both time complexity and state space."
        ),
    },
    {
        "subject": "Data Structures & Algorithms",
        "topic": "Graphs: Dijkstra, Bellman-Ford & Topological Sort",
        "track": "All",
        "difficulty": 3,
        "source": "CLRS",
        "content": (
            "Dijkstra with a binary heap computes single-source shortest paths in O((V + E) log V) "
            "for non-negative edge weights. Bellman-Ford handles negative weights in O(VE) and detects "
            "negative cycles on the V-th relaxation pass. Kahn's BFS algorithm produces a topological "
            "order of a DAG in O(V + E) and detects cycles if fewer than V nodes are popped."
        ),
    },
    {
        "subject": "System Design",
        "topic": "Rate Limiting, Caching & Consistent Hashing",
        "track": "Backend Engineer",
        "difficulty": 4,
        "source": "Designing Data-Intensive Applications",
        "content": (
            "Distributed rate limiters commonly use Token Bucket or Sliding Window Counter algorithms "
            "executed atomically in Redis via Lua scripts. Consistent hashing maps nodes and keys onto "
            "a hash ring with virtual nodes so adding/removing a shard remaps only O(K/N) keys. "
            "Mitigate cache stampedes with request coalescing, jittered TTLs, or probabilistic early expiry."
        ),
    },
]


async def seed() -> None:
    await init_db()
    async with AsyncSessionLocal() as db:
        existing_topics = set(
            (await db.execute(select(CSKnowledgeChunk.topic))).scalars().all()
        )
        pending = [item for item in KNOWLEDGE_SEEDS if item["topic"] not in existing_topics]
        if not pending:
            logger.info("All %d CS knowledge chunks are already seeded.", len(KNOWLEDGE_SEEDS))
            return

        texts = [
            f"{item['subject']} - {item['topic']}: {item['content']}"
            for item in pending
        ]
        logger.info("Generating 1536-dim embeddings for %d chunks...", len(pending))
        embeddings = await generate_embeddings_batch(texts)

        for item, vector in zip(pending, embeddings):
            db.add(
                CSKnowledgeChunk(
                    subject=str(item["subject"]),
                    topic=str(item["topic"]),
                    track=str(item["track"]),
                    difficulty=int(item["difficulty"]),  # type: ignore[arg-type]
                    content=str(item["content"]),
                    source=str(item["source"]),
                    embedding=vector,
                )
            )
        await db.commit()
        logger.info("Inserted %d CS knowledge chunks into pgvector.", len(pending))


if __name__ == "__main__":
    asyncio.run(seed())
