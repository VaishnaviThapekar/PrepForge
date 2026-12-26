"""Zero-API-key Demo / Offline engine for testing every workflow end-to-end.

Produces realistic, deterministic results derived from the actual uploaded PDF,
job description, target track, candidate answers, and submitted code snippets.
"""

from __future__ import annotations

import asyncio
import re
from collections.abc import AsyncIterator
from typing import TYPE_CHECKING, Any, Optional, Sequence

if TYPE_CHECKING:
    from app.db.models import InterviewMessage
from app.schemas.ai_outputs import (
    BulletRewrite,
    FinalScorecard,
    GapAnalysisResult,
    ParsedResume,
    TurnEvaluation,
)
from app.services.embedding_service import cosine_similarity, generate_local_embedding

TECH_SKILL_CATALOG: dict[str, str] = {
    "python": "Python",
    "c++": "C++",
    "java": "Java",
    "javascript": "JavaScript",
    "typescript": "TypeScript",
    "react": "React",
    "next.js": "Next.js",
    "node.js": "Node.js",
    "fastapi": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "express": "Express",
    "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL",
    "mysql": "MySQL",
    "mongodb": "MongoDB",
    "sql": "SQL",
    "redis": "Redis",
    "kafka": "Kafka",
    "rabbitmq": "RabbitMQ",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "aws": "AWS",
    "git": "Git",
    "ci/cd": "CI/CD",
    "rest": "REST APIs",
    "graphql": "GraphQL",
    "pgvector": "pgvector",
    "microservices": "Microservices",
    "distributed": "Distributed Systems",
    "operating systems": "Operating Systems",
    "virtual memory": "Virtual Memory",
    "paging": "Paging",
    "deadlock": "Deadlocks",
    "scheduling": "CPU Scheduling",
    "synchronization": "Synchronization",
    "dbms": "DBMS",
    "bcnf": "BCNF Normalization",
    "acid": "ACID Transactions",
    "mvcc": "MVCC",
    "indexing": "B+ Tree Indexing",
    "computer networks": "Computer Networks",
    "tcp": "TCP/IP",
    "congestion": "Congestion Control",
    "http": "HTTP/2 & HTTP/3",
    "tls": "TLS",
    "pipelining": "Instruction Pipelining",
    "compilers": "Compilers",
    "algorithms": "Algorithms",
    "data structures": "Data Structures",
    "oop": "OOP",
    "unit testing": "Unit Testing",
    "prometheus": "Prometheus",
    "opentelemetry": "OpenTelemetry",
    "rate limiting": "Rate Limiting",
    "latency": "Latency Optimization",
}

DEMO_QUESTION_BANKS: dict[str, list[dict[str, Any]]] = {
    "Off-Campus SDE-1": [
        {
            "topic": "Arrays, Hashing & Complexity",
            "question": (
                "Welcome! Let's start with a core SDE-1 problem grounded in your resume. "
                "Suppose you receive a stream of API request logs and need to find the top `k` "
                "most frequent error codes in better than `O(n log n)` time. How would you "
                "design the algorithm and what data structures do you choose?"
            ),
            "keywords": ["hash", "map", "heap", "priority queue", "bucket", "o(n", "frequency", "complexity"],
            "model_answer": (
                "Count frequencies with a hash map in O(n), then either maintain a min-heap of size k "
                "in O(n log k) or use bucket sort indexed by frequency (0..n) for O(n) worst-case time "
                "and O(n) space. Mention tie-breaking rules and memory bounds if the keyspace is huge."
            ),
        },
        {
            "topic": "Database Indexing & SQL",
            "question": (
                "Good thinking. Now suppose your backend stores millions of user orders in PostgreSQL "
                "and a query filtering by `user_id` and sorting by `created_at DESC` becomes slow. "
                "What index would you create, why does column order matter, and how would you verify it?"
            ),
            "keywords": ["composite", "index", "b+", "explain", "analyze", "order", "leftmost", "scan"],
            "model_answer": (
                "Create a composite B+ tree index on `(user_id, created_at DESC)`. Equality predicates "
                "come before range/sort predicates (leftmost prefix rule). Verify with `EXPLAIN (ANALYZE, BUFFERS)` "
                "to confirm an Index Scan or Index-Only Scan replaces a Seq Scan and check heap fetches."
            ),
        },
        {
            "topic": "Coding: LRU Cache Design",
            "question": (
                "Let's write some code in the sandbox! Design an **LRU Cache** supporting `get(key)` "
                "and `put(key, value)` in **O(1)** time. Explain the invariants and paste your Python, "
                "C++, or Java implementation."
            ),
            "keywords": ["doubly", "linked list", "hash", "dict", "map", "o(1)", "evict", "ordereddict", "head", "tail"],
            "model_answer": (
                "Pair a hash map (key -> node pointer) with a doubly linked list ordered from most-recently "
                "used to least-recently used, using dummy head/tail sentinels to eliminate null edge cases. "
                "Both `get` and `put` run in O(1) time and O(capacity) space."
            ),
        },
        {
            "topic": "Operating Systems: Threads vs Processes",
            "question": (
                "Moving to core CS: when scaling an HTTP server under heavy concurrency, explain the "
                "key differences between multi-processing, multi-threading, and async event loops "
                "(e.g., FastAPI/Node.js). When does each win?"
            ),
            "keywords": ["memory", "context switch", "gil", "i/o", "cpu", "ipc", "shared", "event loop", "blocking"],
            "model_answer": (
                "Processes have isolated address spaces (higher safety, heavier context switch & IPC), "
                "while threads share memory (fast sharing, need locks/mutexes for race conditions). "
                "Async event loops excel at I/O-bound workloads with minimal overhead, whereas CPU-bound "
                "work needs multiple processes (especially in Python due to the GIL)."
            ),
        },
        {
            "topic": "Graphs & Shortest Paths",
            "question": (
                "You're building a service dependency graph where edges represent latency. Why does "
                "Dijkstra's algorithm fail with negative edge weights, and what algorithm would you "
                "switch to if negative weights or cycles might exist?"
            ),
            "keywords": ["greedy", "bellman", "negative", "cycle", "relax", "priority", "o(", "v+e", "ve"],
            "model_answer": (
                "Dijkstra greedily finalizes the closest unvisited node assuming path costs never decrease; "
                "a negative edge can later shorten an already finalized node. Use Bellman-Ford (O(VE)) which "
                "relaxes all edges V-1 times and detects negative cycles on the V-th pass."
            ),
        },
        {
            "topic": "System Design: API Rate Limiter",
            "question": (
                "Final question! Design a distributed rate limiter for a public REST API allowing "
                "100 requests/minute per user across multiple API servers. Discuss algorithm trade-offs "
                "and how you prevent race conditions."
            ),
            "keywords": ["token bucket", "sliding window", "redis", "lua", "atomic", "ttl", "burst", "429"],
            "model_answer": (
                "Use Token Bucket or Sliding Window Counter backed by Redis. Execute check-and-increment "
                "atomically via a Redis Lua script to prevent TOCTOU races across replicas. Return HTTP 429 "
                "with `Retry-After`, and decide fail-open vs fail-closed if Redis goes down."
            ),
        },
    ],
    "BARC/ISRO CS": [
        {
            "topic": "Operating Systems: Virtual Memory & TLB",
            "question": (
                "Welcome to your BARC/ISRO CS technical interview. Consider a system with a 2-level "
                "page table, memory access time of 100 ns, TLB lookup time of 10 ns, and a 90% TLB "
                "hit ratio. Derive the Effective Memory Access Time (EMAT) and explain thrashing."
            ),
            "keywords": ["tlb", "hit", "miss", "page table", "110", "310", "130", "working set", "thrashing", "page fault"],
            "model_answer": (
                "EMAT = 0.90*(10 + 100) + 0.10*(10 + 3*100) = 99 + 31 = 130 ns (on a TLB miss, "
                "2 table lookups + 1 data access = 3 memory accesses). Thrashing occurs when a process's "
                "working set exceeds allocated physical frames, causing constant page faults and low CPU utilization."
            ),
        },
        {
            "topic": "DBMS: BCNF vs 3NF & Lossless Join",
            "question": (
                "Sharp start. Explain the exact difference between **3NF** and **BCNF** in relational "
                "schema normalization. Is every BCNF decomposition dependency-preserving and lossless-join?"
            ),
            "keywords": ["superkey", "prime", "dependency", "lossless", "3nf", "bcnf", "functional", "transitive"],
            "model_answer": (
                "For every non-trivial FD X -> Y, BCNF requires X to be a superkey; 3NF also allows Y "
                "to be a prime attribute (part of some candidate key). Every BCNF decomposition is "
                "guaranteed lossless-join, NOT always dependency-preserving. 3NF guarantees both."
            ),
        },
        {
            "topic": "Computer Networks: TCP Congestion Control",
            "question": (
                "In TCP Reno, suppose `cwnd = 32 MSS` and `ssthresh = 16 MSS` during Congestion Avoidance. "
                "Compare precisely how `cwnd` and `ssthresh` change on: (a) 3 duplicate ACKs, and "
                "(b) a retransmission timeout."
            ),
            "keywords": ["slow start", "fast retransmit", "fast recovery", "timeout", "1 mss", "ssthresh", "halv", "16"],
            "model_answer": (
                "On 3 duplicate ACKs (mild congestion): `ssthresh = cwnd/2 = 16 MSS`, enter Fast Recovery "
                "with `cwnd = ssthresh + 3 MSS` (19 MSS) after Fast Retransmit. On timeout (severe congestion): "
                "`ssthresh = cwnd/2 = 16 MSS` and `cwnd` resets aggressively to `1 MSS` (Slow Start)."
            ),
        },
        {
            "topic": "COA: Instruction Pipelining Hazards",
            "question": (
                "In a classic 5-stage RISC pipeline (`IF, ID, EX, MEM, WB`), classify the three types "
                "of pipeline hazards. Which data hazard still causes a stall even with full operand "
                "forwarding, and why?"
            ),
            "keywords": ["structural", "data", "control", "raw", "load-use", "stall", "bubble", "forwarding", "branch"],
            "model_answer": (
                "The three hazards are Structural, Data (RAW, WAR, WAW), and Control (branches). "
                "A **load-use RAW hazard** (`LW` followed immediately by an instruction reading the loaded "
                "register) still stalls 1 cycle because memory data is only available after the MEM stage."
            ),
        },
        {
            "topic": "Operating Systems: Deadlocks & Banker's Algorithm",
            "question": (
                "List the four Coffman conditions required for deadlock. Then distinguish between "
                "deadlock **prevention**, **avoidance** (Banker's Algorithm), and **detection**."
            ),
            "keywords": ["mutual exclusion", "hold and wait", "no preemption", "circular wait", "safe", "banker", "graph"],
            "model_answer": (
                "Coffman conditions: Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait. "
                "Prevention structurally breaks at least one condition (e.g., lock ordering). Avoidance "
                "checks safety before granting requests (Need <= Available in Banker's). Detection allows "
                "deadlocks and runs cycle/wait-for graph checks to recover."
            ),
        },
        {
            "topic": "Coding & Algorithms: Graph Cycle Detection",
            "question": (
                "Final question — feel free to use the Code Sandbox! Write or explain an O(V + E) "
                "algorithm to detect a cycle in a **directed** graph (Kahn's BFS or 3-color DFS), "
                "and explain why simple visited tracking fails for directed graphs."
            ),
            "keywords": ["dfs", "kahn", "in-degree", "recursion stack", "gray", "black", "topological", "o(v+e)"],
            "model_answer": (
                "A plain visited set mistakes cross/forward edges in a DAG for cycles. Use 3-color DFS "
                "(unvisited, visiting/in-stack, visited) flagging a back-edge to a visiting node, or Kahn's "
                "BFS topological sort: a cycle exists iff processed vertex count < V. Both run in O(V + E)."
            ),
        },
    ],
    "Backend Engineer": [
        {
            "topic": "PostgreSQL Internals & MVCC",
            "question": (
                "Welcome! Let's dive into backend engineering. How does PostgreSQL's **MVCC** let "
                "readers avoid blocking writers? Explain `xmin`/`xmax` and why `VACUUM` is essential."
            ),
            "keywords": ["xmin", "xmax", "snapshot", "dead tuple", "vacuum", "bloat", "wraparound", "isolation"],
            "model_answer": (
                "MVCC stores row versions with transaction IDs (`xmin`, `xmax`). Readers see only tuples "
                "committed before their snapshot without taking row locks. Updated/deleted rows become "
                "dead tuples, so `VACUUM` reclaims space, updates the visibility map, and prevents TXID wraparound."
            ),
        },
        {
            "topic": "Query Tuning & Covering Indexes",
            "question": (
                "A critical dashboard query runs `SELECT status, created_at FROM jobs WHERE org_id = $1 "
                "ORDER BY created_at DESC LIMIT 20` and shows high disk reads. How would you optimize "
                "it with an Index-Only Scan?"
            ),
            "keywords": ["include", "covering", "composite", "visibility map", "explain", "buffers", "index-only"],
            "model_answer": (
                "Add `CREATE INDEX idx_jobs_org_created ON jobs (org_id, created_at DESC) INCLUDE (status);`. "
                "Including `status` covers the SELECT list so PostgreSQL skips heap lookups whenever the "
                "visibility map marks pages all-visible. Validate via `EXPLAIN (ANALYZE, BUFFERS)`."
            ),
        },
        {
            "topic": "Coding: Sliding Window Rate Limiter",
            "question": (
                "Open the Code Sandbox and write a clean function (Python/C++/Java) or SQL query to "
                "enforce a per-user sliding-window request limit (`allow_request(user_id, now_ts)`). "
                "Call out time and space complexity."
            ),
            "keywords": ["deque", "queue", "window", "popleft", "limit", "timestamp", "redis", "sorted set", "o(1)"],
            "model_answer": (
                "Store timestamps per user in a deque (in-memory) or Redis sorted set (`ZREMRANGEBYSCORE`, "
                "`ZCARD`, `ZADD`). Evict entries older than `now - window_size`; allow iff size < limit. "
                "Amortized O(1) per request in-memory, O(log M) in Redis sorted set."
            ),
        },
        {
            "topic": "Caching & Stampede Prevention",
            "question": (
                "When a hot Redis cache key expires under 10,000 RPS, your primary database spikes "
                "and crashes (**cache stampede** / thundering herd). Give three concrete strategies "
                "to prevent it."
            ),
            "keywords": ["mutex", "lock", "singleflight", "jitter", "ttl", "stale", "coalesc", "pre-warm", "probabilistic"],
            "model_answer": (
                "1) Request coalescing / singleflight distributed lock so only one worker recomputes. "
                "2) Add random jitter to TTLs so keys don't expire simultaneously. "
                "3) Serve stale-while-revalidate or trigger probabilistic early refresh before hard expiry."
            ),
        },
        {
            "topic": "Async Queues, Idempotency & Retries",
            "question": (
                "Your FastAPI worker consumes payment webhooks from a message queue that guarantees "
                "**at-least-once** delivery. How do you make processing idempotent and avoid poison-pill "
                "infinite retry loops?"
            ),
            "keywords": ["idempotency", "unique", "constraint", "exponential backoff", "dlq", "dead letter", "transaction"],
            "model_answer": (
                "Persist an `idempotency_key` (event ID) with a UNIQUE constraint inside the same DB "
                "transaction as the state change (`INSERT ... ON CONFLICT DO NOTHING`). Use exponential "
                "backoff with jitter and route messages exceeding max retries to a Dead Letter Queue (DLQ)."
            ),
        },
        {
            "topic": "Observability & p99 Latency",
            "question": (
                "Final question: average API latency is 45 ms, yet p99 latency suddenly jumped to 2.4 s. "
                "Why are averages misleading, and what exact signals (metrics, traces, logs) do you "
                "inspect first?"
            ),
            "keywords": ["histogram", "trace", "opentelemetry", "pool", "connection", "gc", "n+1", "tail", "lock"],
            "model_answer": (
                "Averages hide tail latency impacting power users and fan-out calls. Inspect OpenTelemetry "
                "distributed traces filtered to >1s requests, DB connection pool saturation, lock waits, "
                "GC pauses, and downstream timeouts using Prometheus histogram buckets."
            ),
        },
    ],
}


def _extract_skills(text: str) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    seen: set[str] = set()
    for needle, canonical in TECH_SKILL_CATALOG.items():
        if needle in lower and canonical not in seen:
            found.append(canonical)
            seen.add(canonical)
    return found


def _extract_bullet_candidates(raw_text: str) -> list[str]:
    candidates: list[str] = []
    for line in raw_text.splitlines():
        stripped = re.sub(r"^[\-\*\u2022]\s*", "", line.strip())
        if 35 <= len(stripped) <= 220 and not stripped.lower().startswith(
            ("email", "phone", "linkedin", "github", "education", "skills")
        ):
            candidates.append(stripped)
        if len(candidates) >= 5:
            break
    if not candidates:
        candidates = [
            "Built a REST API project using backend frameworks and database queries.",
            "Implemented core data structures and solved algorithmic problems in C++/Python.",
            "Collaborated with team members to deploy web application features.",
            "Worked on optimizing SQL queries and improving frontend responsiveness.",
        ]
    return candidates


def analyze_resume_demo(
    raw_text: str,
    job_description: str,
    target_track: str,
) -> tuple[ParsedResume, list[float], list[float], GapAnalysisResult]:
    """Perform deterministic local gap analysis with real cosine similarity math."""
    resume_emb = generate_local_embedding(raw_text)
    jd_emb = generate_local_embedding(job_description)
    raw_sim = cosine_similarity(resume_emb, jd_emb)

    resume_skills = _extract_skills(raw_text)
    jd_skills = _extract_skills(job_description)

    resume_lower_set = {s.lower() for s in resume_skills}
    missing = [s for s in jd_skills if s.lower() not in resume_lower_set]
    if not missing:
        track_defaults = {
            "BARC/ISRO CS": ["Virtual Memory", "BCNF Normalization", "TCP Congestion Control", "Instruction Pipelining"],
            "Backend Engineer": ["B+ Tree Indexing", "MVCC", "Redis Rate Limiting", "OpenTelemetry"],
            "Off-Campus SDE-1": ["System Design", "Unit Testing", "Docker", "Latency Optimization"],
        }
        missing = [
            kw for kw in track_defaults.get(target_track, track_defaults["Off-Campus SDE-1"])
            if kw.lower() not in resume_lower_set
        ]

    overlap_ratio = (
        (len(jd_skills) - len(missing)) / max(1, len(jd_skills))
        if jd_skills
        else 0.55
    )
    normalized_sim = max(0.0, min(1.0, (raw_sim - 0.12) / 0.55))
    match_score = round(max(34.0, min(94.0, (0.55 * overlap_ratio + 0.45 * normalized_sim) * 100.0)), 1)

    bullets_raw = _extract_bullet_candidates(raw_text)
    focus_kw = missing[:4] if missing else ["scalability", "unit testing", "latency", "observability"]
    rewritten: list[BulletRewrite] = []
    for idx, orig in enumerate(bullets_raw[:4]):
        kw = focus_kw[idx % len(focus_kw)]
        cleaned_orig = orig.rstrip(".")
        rewritten.append(
            BulletRewrite(
                original=orig,
                improved=(
                    f"{cleaned_orig}, incorporating {kw} best practices to reduce response latency "
                    f"by [X%] and improve reliability under [Y req/sec] load."
                ),
                reason=(
                    f"Quantifies engineering impact with the XYZ formula and weaves in the "
                    f"target-track keyword '{kw}' for {target_track} ATS & interviewer screening."
                ),
            )
        )

    parsed = ParsedResume(
        skills=resume_skills or ["Python", "SQL", "Data Structures", "Git"],
        projects=[
            {
                "name": "Resume Highlight Project",
                "tech_stack": (resume_skills[:4] or ["Python", "SQL"]),
                "summary": "Extracted locally in Demo mode from your uploaded PDF.",
                "highlights": bullets_raw[:2],
            }
        ],
        experience=[],
        education=[
            {
                "institution": "Extracted from uploaded PDF",
                "degree": "B.Tech / B.E. Computer Science",
                "graduation_year": "2026",
                "grade": "—",
            }
        ],
    )

    result = GapAnalysisResult(
        match_score=match_score,
        missing_keywords=missing[:10],
        rewritten_bullets=rewritten,
        cosine_similarity=round(raw_sim, 4),
        target_track=target_track,
        parsed_resume=parsed,
    )
    return parsed, resume_emb, jd_emb, result


def _get_bank(target_track: str) -> list[dict[str, Any]]:
    if target_track in DEMO_QUESTION_BANKS:
        return DEMO_QUESTION_BANKS[target_track]
    if "BARC" in target_track or "ISRO" in target_track:
        return DEMO_QUESTION_BANKS["BARC/ISRO CS"]
    if "Backend" in target_track:
        return DEMO_QUESTION_BANKS["Backend Engineer"]
    return DEMO_QUESTION_BANKS["Off-Campus SDE-1"]


def get_demo_opening_question(target_track: str) -> tuple[str, str]:
    bank = _get_bank(target_track)
    return str(bank[0]["question"]), str(bank[0]["topic"])


def evaluate_turn_demo(
    target_track: str,
    turn_number: int,
    answer: str,
    code_snippet: Optional[str],
    current_difficulty: int,
) -> TurnEvaluation:
    bank = _get_bank(target_track)
    idx = max(0, min(len(bank) - 1, turn_number - 1))
    item = bank[idx]
    expected_keywords: list[str] = item["keywords"]

    combined = f"{answer} {code_snippet or ''}".lower()
    matched = [kw for kw in expected_keywords if kw in combined]
    missing = [kw for kw in expected_keywords if kw not in combined][:4]

    word_count = len(answer.split())
    coverage = len(matched) / max(1, len(expected_keywords))
    code_bonus = 1.4 if code_snippet and len(code_snippet.strip()) > 30 else 0.0
    length_bonus = 1.8 if word_count >= 35 else (1.0 if word_count >= 15 else 0.0)

    raw_score = 3.5 + (coverage * 4.5) + code_bonus + length_bonus
    score = max(2, min(10, int(round(raw_score))))

    if score >= 8:
        depth = "Strong technical depth with crisp terminology and trade-off awareness."
        adjustment = 1
    elif score >= 5:
        depth = "Solid intuition; sharpen internals, edge cases, and quantitative precision."
        adjustment = 0
    else:
        depth = "Brief or surface-level response; revisit the core mechanism before scaling up."
        adjustment = -1

    next_idx = min(len(bank) - 1, idx + 1)
    return TurnEvaluation(
        score=score,
        technical_depth=depth,
        missing_concepts=missing,
        difficulty_adjustment=adjustment,
        next_topic_hint=str(bank[next_idx]["topic"]),
        model_answer=str(item["model_answer"]),
    )


async def stream_next_question_demo(
    target_track: str,
    next_turn_number: int,
    evaluation: TurnEvaluation,
) -> AsyncIterator[str]:
    bank = _get_bank(target_track)
    idx = max(0, min(len(bank) - 1, next_turn_number - 1))
    if evaluation.score >= 8:
        ack = "Nice — you hit the key invariants cleanly. Let's push deeper. "
    elif evaluation.score >= 5:
        ack = "Good baseline answer. We can sharpen a couple of edge cases later — moving on. "
    else:
        ack = "No worries, let's solidify the fundamentals on the next one. "

    full_text = ack + str(bank[idx]["question"])
    words = full_text.split(" ")
    for i, word in enumerate(words):
        yield word if i == 0 else f" {word}"
        await asyncio.sleep(0.022)


def generate_final_scorecard_demo(
    target_track: str,
    messages: Sequence[InterviewMessage],
) -> FinalScorecard:
    scores: list[int] = []
    missing_pool: list[str] = []
    for msg in messages:
        if msg.role == "user" and msg.evaluation:
            scores.append(int(msg.evaluation.get("score", 6)))
            for m in msg.evaluation.get("missing_concepts", []):
                if m not in missing_pool:
                    missing_pool.append(m)

    avg = (sum(scores) / len(scores)) * 10.0 if scores else 68.0
    overall = round(max(25.0, min(98.0, avg)), 1)

    def clamp_cat(delta: int) -> int:
        return max(20, min(98, int(round(overall + delta))))

    if "BARC" in target_track or "ISRO" in target_track:
        categories = {
            "CS Fundamentals (OS/DBMS/CN)": clamp_cat(4),
            "Algorithms & Problem Solving": clamp_cat(-2),
            "Code Quality & Complexity": clamp_cat(-4),
            "System Thinking": clamp_cat(2),
            "Communication Clarity": clamp_cat(5),
        }
        study_topics = [
            "Virtual Memory & Multi-level Page Tables",
            "BCNF vs 3NF Decomposition Proofs",
            "TCP Reno Congestion Control",
            "5-Stage RISC Pipeline Hazards",
            "Banker's Algorithm & Deadlock Recovery",
            "Directed Graph Cycle Detection (Kahn's & 3-Color DFS)",
        ]
    else:
        categories = {
            "Data Structures & Algorithms": clamp_cat(2),
            "Core CS Fundamentals": clamp_cat(-1),
            "Code Quality & Edge Cases": clamp_cat(-3),
            "Backend / System Design": clamp_cat(3),
            "Communication Clarity": clamp_cat(5),
        }
        study_topics = [
            "Composite B+ Tree & Covering Indexes",
            "LRU Cache Implementation (Hash Map + DLL)",
            "PostgreSQL MVCC & Isolation Levels",
            "Token Bucket vs Sliding Window Rate Limiting",
            "Cache Stampede Mitigation Patterns",
            "Idempotency Keys & Dead Letter Queues",
        ]

    strengths = [
        "Structured responses cleanly across multiple core technical domains.",
        "Maintained composure and clear engineering communication under follow-ups.",
        "Demonstrated practical intuition connecting concepts to production behavior.",
    ]
    weaknesses = [
        (
            f"Missed specific technical terms during evaluation: {', '.join(missing_pool[:4])}."
            if missing_pool
            else "Could include tighter asymptotic complexity proofs and boundary cases."
        ),
        "Include concrete numbers, failure modes, and trade-off comparisons in answers.",
        "Practice writing complete, edge-case-safe implementations inside the Code Sandbox.",
    ]

    return FinalScorecard(
        overall_score=overall,
        category_scores=categories,
        strengths=strengths,
        weaknesses=weaknesses,
        study_topics=study_topics,
    )
