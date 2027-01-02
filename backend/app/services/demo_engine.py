"""Zero-API-key Demo / Offline engine for testing every workflow end-to-end.

Supports 10 tracks spanning Software/CS, Data & AI, Cloud/DevOps, Core Engineering
(Electronics/ECE, Mechanical, Civil), Product/Business Analytics, and UI/UX Design.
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
    TurnRubricBreakdown,
)
from app.services.embedding_service import cosine_similarity, generate_local_embedding

TECH_SKILL_CATALOG: dict[str, str] = {
    # Software & CS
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
    "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL",
    "mysql": "MySQL",
    "mongodb": "MongoDB",
    "sql": "SQL",
    "redis": "Redis",
    "kafka": "Kafka",
    "rabbitmq": "RabbitMQ",
    "git": "Git",
    "rest": "REST APIs",
    "graphql": "GraphQL",
    "pgvector": "pgvector",
    "microservices": "Microservices",
    "distributed": "Distributed Systems",
    "operating systems": "Operating Systems",
    "virtual memory": "Virtual Memory",
    "paging": "Paging",
    "deadlock": "Deadlocks",
    "dbms": "DBMS",
    "bcnf": "BCNF Normalization",
    "acid": "ACID Transactions",
    "mvcc": "MVCC",
    "indexing": "B+ Tree Indexing",
    "computer networks": "Computer Networks",
    "tcp": "TCP/IP",
    "pipelining": "Instruction Pipelining",
    "compilers": "Compilers",
    "algorithms": "Algorithms",
    "data structures": "Data Structures",
    "oop": "OOP",
    "unit testing": "Unit Testing",
    "rate limiting": "Rate Limiting",
    "latency": "Latency Optimization",
    # Data Science, ML & AI
    "machine learning": "Machine Learning",
    "deep learning": "Deep Learning",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "scikit-learn": "scikit-learn",
    "xgboost": "XGBoost",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "nlp": "NLP",
    "transformers": "Transformers",
    "llm": "LLMs",
    "rag": "RAG",
    "statistics": "Statistics & Probability",
    "a/b testing": "A/B Testing",
    "feature engineering": "Feature Engineering",
    "mlops": "MLOps",
    "tableau": "Tableau",
    "power bi": "Power BI",
    "spark": "Apache Spark",
    "airflow": "Airflow",
    # Cloud & DevOps
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "terraform": "Terraform",
    "ansible": "Ansible",
    "aws": "AWS",
    "azure": "Azure",
    "gcp": "GCP",
    "linux": "Linux",
    "ci/cd": "CI/CD",
    "github actions": "GitHub Actions",
    "jenkins": "Jenkins",
    "prometheus": "Prometheus",
    "grafana": "Grafana",
    "opentelemetry": "OpenTelemetry",
    "nginx": "Nginx",
    "helm": "Helm",
    "sre": "SRE",
    # Electronics, Embedded & Electrical (ECE/EE)
    "verilog": "Verilog",
    "vhdl": "VHDL",
    "vlsi": "VLSI",
    "fpga": "FPGA",
    "rtos": "RTOS",
    "freertos": "FreeRTOS",
    "stm32": "STM32",
    "arduino": "Arduino",
    "esp32": "ESP32",
    "embedded": "Embedded C",
    "uart": "UART",
    "spi": "SPI",
    "i2c": "I2C",
    "can bus": "CAN Bus",
    "pcb": "PCB Design",
    "kicad": "KiCad",
    "matlab": "MATLAB",
    "simulink": "Simulink",
    "dsp": "Digital Signal Processing",
    "oscilloscope": "Oscilloscope",
    "microcontroller": "Microcontrollers",
    "op-amp": "Op-Amps",
    "power electronics": "Power Electronics",
    "control systems": "Control Systems",
    # Mechanical & Aerospace
    "solidworks": "SolidWorks",
    "catia": "CATIA",
    "autocad": "AutoCAD",
    "ansys": "ANSYS",
    "fea": "FEA",
    "cfd": "CFD",
    "cad": "CAD/CAM",
    "gd&t": "GD&T",
    "thermodynamics": "Thermodynamics",
    "heat transfer": "Heat Transfer",
    "fluid mechanics": "Fluid Mechanics",
    "strength of materials": "Strength of Materials",
    "cnc": "CNC Machining",
    "six sigma": "Six Sigma",
    "lean": "Lean Manufacturing",
    "fusion 360": "Fusion 360",
    "manufacturing": "Manufacturing Processes",
    "robotics": "Robotics",
    # Civil & Structural
    "staad": "STAAD.Pro",
    "etabs": "ETABS",
    "revit": "Revit BIM",
    "bim": "BIM",
    "primavera": "Primavera P6",
    "surveying": "Surveying",
    "concrete": "Concrete Technology",
    "rcc": "RCC Design",
    "geotechnical": "Geotechnical Engineering",
    "structural": "Structural Analysis",
    "hydraulics": "Hydraulics",
    "is 456": "IS 456 Codes",
    "transportation": "Transportation Engineering",
    "quantity estimation": "Quantity Estimation",
    # Product & Business Analysis
    "product management": "Product Management",
    "prd": "PRD Writing",
    "roadmap": "Roadmapping",
    "kpi": "KPIs & Metrics",
    "sql": "SQL",
    "excel": "Excel",
    "jira": "Jira",
    "agile": "Agile / Scrum",
    "stakeholder": "Stakeholder Management",
    "market research": "Market Research",
    "financial modeling": "Financial Modeling",
    "cohort": "Cohort Analysis",
    "funnel": "Funnel Optimization",
    "pricing": "Pricing Strategy",
    # UI/UX & Product Design
    "figma": "Figma",
    "wireframing": "Wireframing",
    "prototyping": "Prototyping",
    "user research": "User Research",
    "usability": "Usability Testing",
    "design system": "Design Systems",
    "accessibility": "Accessibility (WCAG)",
    "typography": "Typography",
    "information architecture": "Information Architecture",
    "journey map": "User Journey Mapping",
    "adobe xd": "Adobe XD",
    "sketch": "Sketch",
}

DEMO_QUESTION_BANKS: dict[str, list[dict[str, Any]]] = {
    "Off-Campus SDE-1": [
        {
            "topic": "Arrays, Hashing & Complexity",
            "question": (
                "Welcome! Let's start with a core SDE-1 problem. Suppose you receive a stream of API "
                "request logs and need the top `k` most frequent error codes in better than `O(n log n)` "
                "time. How would you design the algorithm and what data structures do you choose?"
            ),
            "keywords": ["hash", "map", "heap", "priority queue", "bucket", "o(n", "frequency", "complexity"],
            "model_answer": (
                "Count frequencies with a hash map in O(n), then maintain a min-heap of size k in "
                "O(n log k) or use bucket sort indexed by frequency (0..n) for O(n) time and O(n) space."
            ),
        },
        {
            "topic": "Database Indexing & SQL",
            "question": (
                "Your backend stores millions of user orders in PostgreSQL and a query filtering by "
                "`user_id` and sorting by `created_at DESC` becomes slow. What index would you create, "
                "why does column order matter, and how would you verify it?"
            ),
            "keywords": ["composite", "index", "b+", "explain", "analyze", "order", "leftmost", "scan"],
            "model_answer": (
                "Create a composite B+ tree index on `(user_id, created_at DESC)`. Equality predicates "
                "precede sort/range predicates. Verify via `EXPLAIN (ANALYZE, BUFFERS)`."
            ),
        },
        {
            "topic": "Coding: LRU Cache Design",
            "question": (
                "Let's code in the sandbox! Design an **LRU Cache** supporting `get(key)` and "
                "`put(key, value)` in **O(1)** time. Explain the invariants and paste your solution."
            ),
            "keywords": ["doubly", "linked list", "hash", "dict", "map", "o(1)", "evict", "ordereddict"],
            "model_answer": (
                "Pair a hash map (key -> node) with a doubly linked list ordered by recency using dummy "
                "head/tail sentinels. Both `get` and `put` run in O(1) time and O(capacity) space."
            ),
        },
        {
            "topic": "OS: Threads vs Processes vs Async",
            "question": (
                "When scaling an HTTP server under heavy load, explain the trade-offs between "
                "multi-processing, multi-threading, and async event loops. When does each win?"
            ),
            "keywords": ["memory", "context switch", "gil", "i/o", "cpu", "ipc", "event loop", "blocking"],
            "model_answer": (
                "Processes isolate memory (safer, heavier context switch). Threads share memory (fast, need locks). "
                "Async event loops dominate I/O-bound concurrency; CPU-bound tasks need multiple processes."
            ),
        },
        {
            "topic": "Graphs & Shortest Paths",
            "question": (
                "Why does Dijkstra's algorithm fail with negative edge weights, and what algorithm "
                "should you switch to if negative weights or cycles exist?"
            ),
            "keywords": ["greedy", "bellman", "negative", "cycle", "relax", "priority", "ve"],
            "model_answer": (
                "Dijkstra greedily settles vertices assuming path costs never drop later. Bellman-Ford "
                "relaxes all edges V-1 times in O(VE) and detects negative cycles on the V-th pass."
            ),
        },
        {
            "topic": "System Design: API Rate Limiter",
            "question": (
                "Final question! Design a distributed rate limiter allowing 100 req/min per user across "
                "multiple API servers. Discuss algorithm trade-offs and race-condition prevention."
            ),
            "keywords": ["token bucket", "sliding window", "redis", "lua", "atomic", "ttl", "429"],
            "model_answer": (
                "Use Token Bucket or Sliding Window Counter in Redis executed atomically via Lua script "
                "to prevent TOCTOU races. Return HTTP 429 with `Retry-After`."
            ),
        },
    ],
    "BARC/ISRO CS": [
        {
            "topic": "OS: Virtual Memory & TLB",
            "question": (
                "Welcome to your BARC/ISRO CS interview. With a 2-level page table, 100 ns memory access, "
                "10 ns TLB lookup, and 90% TLB hit rate, derive the EMAT and explain thrashing."
            ),
            "keywords": ["tlb", "hit", "miss", "page table", "110", "310", "130", "working set", "thrashing"],
            "model_answer": (
                "EMAT = 0.90*(10+100) + 0.10*(10+3*100) = 130 ns. Thrashing happens when a process's "
                "working set exceeds physical frames, triggering constant page faults."
            ),
        },
        {
            "topic": "DBMS: BCNF vs 3NF",
            "question": (
                "Explain the exact difference between **3NF** and **BCNF**. Is every BCNF decomposition "
                "dependency-preserving and lossless-join?"
            ),
            "keywords": ["superkey", "prime", "dependency", "lossless", "3nf", "bcnf", "functional"],
            "model_answer": (
                "For every non-trivial FD X -> Y, BCNF requires X to be a superkey; 3NF also allows Y "
                "to be prime. BCNF is always lossless-join, not always dependency-preserving."
            ),
        },
        {
            "topic": "CN: TCP Congestion Control",
            "question": (
                "In TCP Reno with `cwnd = 32 MSS` and `ssthresh = 16 MSS`, compare how both change on "
                "(a) 3 duplicate ACKs and (b) a retransmission timeout."
            ),
            "keywords": ["slow start", "fast retransmit", "fast recovery", "timeout", "1 mss", "ssthresh", "16"],
            "model_answer": (
                "On 3 dup ACKs: ssthresh=16, cwnd=19 (Fast Recovery). On timeout: ssthresh=16, cwnd=1 MSS (Slow Start)."
            ),
        },
        {
            "topic": "COA: Instruction Pipelining",
            "question": (
                "In a 5-stage RISC pipeline (`IF, ID, EX, MEM, WB`), classify the three hazard types. "
                "Which data hazard still stalls 1 cycle even with full operand forwarding?"
            ),
            "keywords": ["structural", "data", "control", "raw", "load-use", "stall", "bubble", "forwarding"],
            "model_answer": (
                "Structural, Data (RAW/WAR/WAW), and Control hazards. Load-use RAW stalls 1 cycle because "
                "memory data emerges only after the MEM stage."
            ),
        },
        {
            "topic": "OS: Deadlocks & Banker's Algorithm",
            "question": (
                "State the four Coffman conditions and distinguish deadlock prevention, avoidance, and detection."
            ),
            "keywords": ["mutual exclusion", "hold and wait", "no preemption", "circular wait", "safe", "banker"],
            "model_answer": (
                "Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait. Prevention breaks one structurally; "
                "Banker's avoidance checks safe sequences (Need <= Available); detection checks wait-for graph cycles."
            ),
        },
        {
            "topic": "Algorithms: Directed Cycle Detection",
            "question": (
                "Final question! Explain an O(V+E) cycle detection algorithm for a **directed** graph "
                "(Kahn's BFS or 3-color DFS), and why a simple visited set fails."
            ),
            "keywords": ["dfs", "kahn", "in-degree", "recursion stack", "topological", "o(v+e)"],
            "model_answer": (
                "Plain visited sets mistake cross edges in DAGs for cycles. Use 3-color DFS (back-edge to visiting node) "
                "or Kahn's BFS (cycle iff popped count < V). Both run in O(V+E)."
            ),
        },
    ],
    "Backend Engineer": [
        {
            "topic": "PostgreSQL MVCC & VACUUM",
            "question": (
                "How does PostgreSQL's **MVCC** let readers avoid blocking writers? Explain `xmin`/`xmax` "
                "and why `VACUUM` is essential."
            ),
            "keywords": ["xmin", "xmax", "snapshot", "dead tuple", "vacuum", "bloat", "wraparound"],
            "model_answer": (
                "Row versions carry transaction IDs (`xmin`, `xmax`). Readers inspect committed snapshots lock-free. "
                "`VACUUM` reclaims dead tuples, updates visibility maps, and prevents TXID wraparound."
            ),
        },
        {
            "topic": "Covering Indexes & Query Plans",
            "question": (
                "Optimize `SELECT status, created_at FROM jobs WHERE org_id = $1 ORDER BY created_at DESC LIMIT 20` "
                "to achieve an Index-Only Scan in PostgreSQL."
            ),
            "keywords": ["include", "covering", "composite", "visibility map", "explain", "buffers", "index-only"],
            "model_answer": (
                "Use `CREATE INDEX ON jobs (org_id, created_at DESC) INCLUDE (status);` so the index covers "
                "the SELECT list. Verify via `EXPLAIN (ANALYZE, BUFFERS)`."
            ),
        },
        {
            "topic": "Coding: Sliding Window Rate Limiter",
            "question": (
                "Write or explain a per-user sliding-window limiter (`allow_request(user_id, now_ts)`) "
                "in the sandbox, stating time and space complexity."
            ),
            "keywords": ["deque", "window", "popleft", "limit", "timestamp", "redis", "sorted set"],
            "model_answer": (
                "Maintain a deque of timestamps per user (or Redis sorted set). Evict `< now - window`, allow iff "
                "`len < limit`. Amortized O(1) in-memory, O(log M) in Redis."
            ),
        },
        {
            "topic": "Cache Stampede Prevention",
            "question": (
                "A hot Redis key expires under 10,000 RPS and crashes your database. Give three concrete "
                "ways to prevent this cache stampede."
            ),
            "keywords": ["singleflight", "lock", "jitter", "ttl", "stale", "coalesc", "probabilistic"],
            "model_answer": (
                "Use request coalescing/singleflight locks, jittered TTLs to avoid synchronized expiry, and "
                "stale-while-revalidate or probabilistic early refresh."
            ),
        },
        {
            "topic": "Idempotency & Message Queues",
            "question": (
                "A worker consumes payment webhooks with **at-least-once** delivery. How do you guarantee "
                "idempotency and stop poison-pill retry loops?"
            ),
            "keywords": ["idempotency", "unique", "conflict", "exponential backoff", "dlq", "dead letter"],
            "model_answer": (
                "Store an `idempotency_key` with a UNIQUE constraint in the same transaction (`ON CONFLICT DO NOTHING`). "
                "Apply exponential backoff with jitter and send repeated failures to a Dead Letter Queue."
            ),
        },
        {
            "topic": "Observability & p99 Latency",
            "question": (
                "Final question: average latency is 45 ms, yet p99 spiked to 2.4 s. Why are averages "
                "misleading and what signals do you inspect first?"
            ),
            "keywords": ["histogram", "trace", "opentelemetry", "pool", "connection", "gc", "n+1", "lock"],
            "model_answer": (
                "Averages hide tail latency. Check Prometheus histograms, OpenTelemetry traces filtered >1s, "
                "DB connection pool exhaustion, lock waits, and N+1 queries."
            ),
        },
    ],
    "Data Science & ML": [
        {
            "topic": "Bias-Variance Trade-off",
            "question": (
                "Welcome to your Data Science & ML interview! Your model gets 98% training accuracy "
                "but 71% validation accuracy. Diagnose the problem using bias-variance and list 4 fixes."
            ),
            "keywords": ["overfit", "variance", "regularization", "l1", "l2", "dropout", "cross-validation", "data"],
            "model_answer": (
                "Classic high variance (overfitting). Remedies: add L1/L2 regularization or dropout, collect more "
                "training data, simplify model depth/features, use early stopping, and tune via k-fold CV."
            ),
        },
        {
            "topic": "Imbalanced Classification Metrics",
            "question": (
                "In a fraud detection dataset with 0.2% positive cases, why is accuracy misleading? "
                "Compare Precision, Recall, F1, and PR-AUC vs ROC-AUC."
            ),
            "keywords": ["precision", "recall", "f1", "pr-auc", "roc", "false negative", "threshold", "majority"],
            "model_answer": (
                "Predicting all zeros gets 99.8% accuracy. PR-AUC focuses on the minority positive class and "
                "is far more informative than ROC-AUC under severe imbalance; tune thresholds based on business cost."
            ),
        },
        {
            "topic": "Coding: Train/Eval Feature Leak Check",
            "question": (
                "Explain **data leakage** and write a clean Python snippet (scikit-learn style) in the "
                "sandbox showing how to scale features without leaking validation statistics."
            ),
            "keywords": ["fit_transform", "transform", "pipeline", "split", "leak", "scaler", "train"],
            "model_answer": (
                "Split first, then call `scaler.fit_transform(X_train)` and only `scaler.transform(X_val)` "
                "(best wrapped in a `sklearn.pipeline.Pipeline` inside cross-validation)."
            ),
        },
        {
            "topic": "Statistics: p-value & A/B Testing",
            "question": (
                "A product team runs an A/B test and stops early the moment `p < 0.05`. Explain why "
                "peeking inflates false positives and how you design a rigorous experiment."
            ),
            "keywords": ["power", "sample size", "peeking", "multiple testing", "bonferroni", "sequential", "alpha"],
            "model_answer": (
                "Repeated peeking inflates Type-I error well above 5%. Pre-compute sample size from desired MDE, "
                "alpha, and power (80%), run full duration, or use formal sequential testing / alpha spending."
            ),
        },
        {
            "topic": "Transformers & Self-Attention",
            "question": (
                "Why do Transformers scale dot-product attention by `1 / sqrt(d_k)` before softmax? "
                "What happens if you omit that scaling factor?"
            ),
            "keywords": ["variance", "gradient", "vanish", "softmax", "saturat", "dot product", "dk"],
            "model_answer": (
                "As dimension d_k grows, dot product variance grows proportional to d_k, pushing softmax into "
                "flat regions with tiny vanishing gradients. Dividing by sqrt(d_k) keeps variance ~1."
            ),
        },
        {
            "topic": "MLOps: Drift & Monitoring",
            "question": (
                "Final question! After deploying a churn model, production accuracy drops silently 3 months "
                "later. Distinguish **data drift** vs **concept drift** and how you detect both."
            ),
            "keywords": ["data drift", "concept drift", "psi", "ks test", "distribution", "retrain", "label"],
            "model_answer": (
                "Data drift shifts P(X) (detected quickly with PSI, KL-divergence, or KS tests). Concept drift "
                "shifts P(y|X) (requires delayed ground-truth labels and rolling performance monitoring)."
            ),
        },
    ],
    "Cloud & DevOps": [
        {
            "topic": "Docker Internals & Layering",
            "question": (
                "Welcome! Explain how Docker containers stay isolated without running a full guest OS "
                "(mention Linux kernel features) and how multi-stage builds shrink image size."
            ),
            "keywords": ["namespace", "cgroup", "union", "overlay", "kernel", "multi-stage", "alpine", "layer"],
            "model_answer": (
                "Containers share the host Linux kernel using namespaces (isolation: PID/NET/MNT) and cgroups "
                "(CPU/memory limits). Multi-stage builds copy only compiled artifacts into a slim runtime image."
            ),
        },
        {
            "topic": "Kubernetes Pods & CrashLoopBackOff",
            "question": (
                "A production Kubernetes Deployment suddenly enters `CrashLoopBackOff`. Walk through your "
                "exact `kubectl` debugging sequence and distinguish liveness vs readiness probes."
            ),
            "keywords": ["describe", "logs", "previous", "oomkilled", "liveness", "readiness", "probe", "restart"],
            "model_answer": (
                "Run `kubectl describe pod`, `kubectl logs --previous`, and inspect exit codes (e.g. 137 OOMKilled). "
                "Readiness removes traffic from unhealthy pods; liveness restarts stuck containers."
            ),
        },
        {
            "topic": "Networking: DNS, Load Balancers & TLS",
            "question": (
                "Trace what happens from typing `https://api.example.com` to receiving HTTP 200 across "
                "DNS, L4 vs L7 Load Balancer, TLS termination, and an upstream pod."
            ),
            "keywords": ["dns", "tcp", "tls", "l4", "l7", "ingress", "routing", "header", "syn"],
            "model_answer": (
                "DNS resolves domain -> IP; TCP 3-way handshake + TLS 1.3 (1-RTT) completes. An L7 load balancer/"
                "Ingress inspects HTTP host/path headers to route requests to healthy backend pod endpoints."
            ),
        },
        {
            "topic": "Terraform & IaC State Management",
            "question": (
                "Why should Terraform state never live on a developer's laptop or in Git? Explain remote "
                "state locking and how to recover safely from manual console drift."
            ),
            "keywords": ["s3", "dynamodb", "lock", "secret", "drift", "plan", "import", "remote"],
            "model_answer": (
                "State holds plaintext secrets and resource mappings. Store remotely (e.g., encrypted S3 + DynamoDB "
                "locking) to avoid concurrent corruption. Detect drift via `terraform plan` and reconcile deliberately."
            ),
        },
        {
            "topic": "CI/CD Deployment Strategies",
            "question": (
                "Compare **Rolling Update**, **Blue-Green**, and **Canary** deployments. Which fits a "
                "high-risk payment service change with automated rollback?"
            ),
            "keywords": ["blue-green", "canary", "rolling", "rollback", "traffic", "percent", "blast radius"],
            "model_answer": (
                "Canary shifts 1%->5%->25% traffic while watching error/latency SLOs, minimizing blast radius. "
                "Blue-Green swaps 100% instantly for fast rollback; Rolling replaces pods gradually."
            ),
        },
        {
            "topic": "SRE: SLOs, Error Budgets & Incidents",
            "question": (
                "Final question! Explain the relationship between SLIs, SLOs, and Error Budgets. How do "
                "error budgets guide engineering velocity vs reliability?"
            ),
            "keywords": ["sli", "slo", "sla", "budget", "99.9", "downtime", "postmortem", "blameless"],
            "model_answer": (
                "SLI measures reliability (e.g., % requests <200ms). SLO sets the target (e.g., 99.9%). Error budget "
                "is `1 - SLO` (43.8 min/month at 99.9%). Burning budget freezes risky releases in favor of reliability."
            ),
        },
    ],
    "Electronics & Embedded (ECE)": [
        {
            "topic": "Digital Logic: Setup & Hold Time",
            "question": (
                "Welcome to your Electronics & Embedded interview! Define **setup time**, **hold time**, "
                "and **metastability** in flip-flops. Which violation can be fixed by lowering clock frequency?"
            ),
            "keywords": ["setup", "hold", "clock", "skew", "metastab", "synchronizer", "frequency", "delay"],
            "model_answer": (
                "Setup requires stable data before the clock edge; hold requires stability after. Lowering clock "
                "frequency fixes **setup** violations only—hold violations are clock-period independent and need "
                "extra combinational delay. Mitigate metastability across clock domains with a 2-FF synchronizer."
            ),
        },
        {
            "topic": "Communication Protocols: UART vs SPI vs I2C",
            "question": (
                "You're interfacing a high-speed ADC and a low-speed temperature sensor with an STM32 MCU. "
                "Compare **UART**, **SPI**, and **I2C** on wires, speed, full-duplex, and addressing."
            ),
            "keywords": ["full-duplex", "clock", "pull-up", "address", "chip select", "speed", "async", "ack"],
            "model_answer": (
                "SPI uses 4 wires (MOSI/MISO/SCLK/CS), full-duplex, fastest (ideal for ADC). I2C uses 2 open-drain "
                "wires with pull-ups, 7/10-bit addressing, multi-device (great for sensors). UART is async 2-wire point-to-point."
            ),
        },
        {
            "topic": "Embedded C: volatile & ISRs",
            "question": (
                "Why must a flag modified inside an Interrupt Service Routine (ISR) and polled in `main()` "
                "be declared **`volatile`**? Also list two things you should NEVER do inside an ISR."
            ),
            "keywords": ["volatile", "cache", "register", "optimiz", "blocking", "malloc", "printf", "short"],
            "model_answer": (
                "`volatile` stops the compiler from caching the variable in a register or optimizing away repeated reads. "
                "Inside ISRs, never block/sleep, avoid `malloc()`/`printf()`, and keep execution deterministic and short."
            ),
        },
        {
            "topic": "Signals & Systems: Nyquist Sampling",
            "question": (
                "A sensor outputs a 1.8 kHz analog signal, sampled at 2.4 kHz with no anti-aliasing filter. "
                "What alias frequency appears digitally, and what filter prevents this?"
            ),
            "keywords": ["nyquist", "3.6", "0.6", "600", "alias", "low-pass", "anti-alias", "2*f"],
            "model_answer": (
                "Nyquist requires fs > 2*fm (3.6 kHz). Alias appears at `|fs - fm| = |2.4 - 1.8| = 600 Hz`. "
                "Place an analog **low-pass anti-aliasing filter** before the ADC cutting off below fs/2."
            ),
        },
        {
            "topic": "RTOS: Priority Inversion",
            "question": (
                "Explain **priority inversion** in a real-time OS (like FreeRTOS) with High, Medium, and Low "
                "priority tasks sharing a mutex. How does priority inheritance fix it?"
            ),
            "keywords": ["mutex", "inheritance", "preempt", "medium", "deadline", "mars", "ceiling"],
            "model_answer": (
                "Low holds a mutex needed by High; Medium preempts Low, starving High indefinitely. Priority inheritance "
                "temporarily boosts Low to High's priority until it releases the mutex."
            ),
        },
        {
            "topic": "Analog Electronics: Op-Amps & Feedback",
            "question": (
                "Final question! Compare ideal negative vs positive feedback in an Op-Amp, and explain "
                "why a real Op-Amp cannot maintain its open-loop gain at high frequency (GBWP)."
            ),
            "keywords": ["virtual", "short", "stability", "gain-bandwidth", "gbwp", "slew", "schmitt", "comparator"],
            "model_answer": (
                "Negative feedback linearizes gain and enables the virtual short assumption; positive feedback "
                "creates hysteresis (Schmitt trigger/oscillators). Gain-Bandwidth Product (GBWP = A_v * f) is constant, "
                "so higher closed-loop gain reduces usable bandwidth."
            ),
        },
    ],
    "Mechanical & Aerospace": [
        {
            "topic": "Thermodynamics: Carnot & Entropy",
            "question": (
                "Welcome to your Mechanical Engineering interview! A heat engine operates between 900 K and "
                "300 K. Compute the maximum theoretical efficiency and explain why real cycles fall short."
            ),
            "keywords": ["66.7", "66", "carnot", "1 -", "irreversib", "friction", "entropy", "heat"],
            "model_answer": (
                "Carnot efficiency = `1 - T_c/T_h = 1 - 300/900 = 66.7%`. Real engines lose efficiency to friction, "
                "finite temperature differences during heat transfer, turbulence, and internal irreversibilities."
            ),
        },
        {
            "topic": "Strength of Materials: Factor of Safety",
            "question": (
                "Distinguish **Von Mises** vs **Tresca** yield criteria for ductile materials. When does "
                "brittle failure require Maximum Principal Stress theory instead?"
            ),
            "keywords": ["ductile", "brittle", "shear", "distortion", "yield", "principal", "conservative", "mohr"],
            "model_answer": (
                "Tresca (max shear) is slightly more conservative; Von Mises (distortion energy) matches ductile "
                "yield experiments closely. Brittle materials (cast iron, ceramics) fail in tension rather than shear, "
                "so Rankine's Maximum Principal Stress theory applies."
            ),
        },
        {
            "topic": "Fluid Mechanics: Boundary Layer & Separation",
            "question": (
                "What causes **boundary layer separation** over an airfoil or cylinder, and how does it "
                "affect pressure drag? Why do golf balls have dimples?"
            ),
            "keywords": ["adverse", "pressure gradient", "turbulent", "wake", "drag", "laminar", "momentum"],
            "model_answer": (
                "An adverse pressure gradient (`dP/dx > 0`) decelerates near-wall fluid until flow reverses and "
                "separates, leaving a wide low-pressure wake (high pressure drag). Golf ball dimples trip the layer "
                "turbulent, adding momentum near the wall to delay separation and shrink drag."
            ),
        },
        {
            "topic": "Heat Transfer: Conduction vs Convection",
            "question": (
                "Define the **Biot number** (`Bi`) and **Nusselt number** (`Nu`). When can you safely use "
                "the lumped capacitance method for transient cooling?"
            ),
            "keywords": ["biot", "nusselt", "0.1", "lumped", "conduction", "convection", "uniform", "hl/k"],
            "model_answer": (
                "`Bi = h*L_c / k_solid` compares internal conduction vs external convection resistance; lumped "
                "capacitance is valid when `Bi < 0.1` (uniform internal temperature). `Nu = h*L / k_fluid` measures "
                "convective enhancement over pure fluid conduction."
            ),
        },
        {
            "topic": "CAD/FEA: Mesh Convergence & Singularities",
            "question": (
                "In ANSYS FEA, refining the mesh around a sharp 90° re-entrant corner keeps driving peak "
                "stress higher with no convergence. What is happening and how do you handle it?"
            ),
            "keywords": ["singular", "fillet", "radius", "convergence", "stress concentration", "refine", "saint-venant"],
            "model_answer": (
                "That is a geometric **stress singularity** (theoretical infinite stress at zero fillet radius). "
                "Model the realistic manufactured fillet radius, apply mesh refinement locally, and check convergence "
                "away from point constraints."
            ),
        },
        {
            "topic": "Manufacturing & GD&T",
            "question": (
                "Final question! Explain the difference between **tolerance** and **clearance**, and why "
                "GD&T (true position, flatness, MMC) improves assembly reliability over ± linear dimensions."
            ),
            "keywords": ["mmc", "datum", "position", "clearance", "fit", "bonus", "interchangeab", "assembly"],
            "model_answer": (
                "Tolerance is allowable part variation; clearance is the gap between mating parts. GD&T defines "
                "functional datum frames, circular tolerance zones (57% larger usable area for true position), "
                "and MMC bonus tolerance to prevent false rejections."
            ),
        },
    ],
    "Civil & Structural": [
        {
            "topic": "RCC Design: Under-Reinforced Sections",
            "question": (
                "Welcome to your Civil & Structural interview! Why do design codes like IS 456 prefer "
                "**under-reinforced** beams over over-reinforced beams? Compare their failure modes."
            ),
            "keywords": ["ductile", "steel", "yield", "brittle", "crush", "warning", "concrete", "is 456"],
            "model_answer": (
                "In under-reinforced beams, tension steel yields first causing visible cracks and large deflection "
                "(ductile failure with warning). Over-reinforced beams fail suddenly by concrete crushing (brittle, "
                "catastrophic)."
            ),
        },
        {
            "topic": "Geotechnical: Effective Stress & Liquefaction",
            "question": (
                "State Terzaghi's **effective stress** equation. What causes **soil liquefaction** during "
                "an earthquake, and which soil type is most vulnerable?"
            ),
            "keywords": ["pore", "water", "pressure", "sigma", "sand", "saturated", "shear", "zero"],
            "model_answer": (
                "`σ' = σ - u` (total stress minus pore water pressure). Rapid cyclic earthquake loading spikes `u` "
                "in loose, saturated cohesionless sand until `σ' -> 0`, eliminating shear strength so soil behaves like liquid."
            ),
        },
        {
            "topic": "Concrete Tech: Water-Cement Ratio",
            "question": (
                "Explain Abrams' law regarding **water-cement ratio** and concrete strength. How do "
                "superplasticizers improve workability without sacrificing strength?"
            ),
            "keywords": ["strength", "poros", "void", "workability", "slump", "admixture", "dispersion", "durability"],
            "model_answer": (
                "Excess water evaporates leaving capillary pores, sharply lowering strength and durability. "
                "Superplasticizers electrostatically/sterically disperse cement flocculations, achieving high slump "
                "at low w/c ratios."
            ),
        },
        {
            "topic": "Structural Analysis: Determinacy & Buckling",
            "question": (
                "For a slender steel column, compare Euler's critical buckling load for pinned-pinned vs "
                "fixed-fixed end conditions using effective length factor `K`."
            ),
            "keywords": ["effective length", "k", "0.5", "4", "euler", "pi", "slender", "buckl"],
            "model_answer": (
                "`P_cr = π²EI / (K·L)²`. Pinned-pinned has `K = 1.0`; fixed-fixed has `K = 0.5` (theoretically "
                "4× higher buckling capacity, though codes use slightly conservative K=0.65 for practical fixity)."
            ),
        },
        {
            "topic": "Transportation: Stopping Sight Distance",
            "question": (
                "What two components make up **Stopping Sight Distance (SSD)** on a highway, and how does "
                "an uphill vs downhill gradient change braking distance?"
            ),
            "keywords": ["lag", "reaction", "braking", "gradient", "friction", "uphill", "downhill", "piev"],
            "model_answer": (
                "SSD = lag distance (v·t_r, PIEV ~2.5 s) + braking distance (`v² / (2g(f ± n))`). Uphill (+) shortens "
                "braking distance; downhill (−) lengthens it."
            ),
        },
        {
            "topic": "Project Management: CPM & Critical Path",
            "question": (
                "Final question! In construction scheduling (CPM), define the **Critical Path** and "
                "**Total Float**. If a non-critical task slips by less than its float, does project finish slip?"
            ),
            "keywords": ["longest", "zero", "float", "slack", "delay", "schedule", "dependency", "duration"],
            "model_answer": (
                "The critical path is the longest-duration dependency chain (activities have zero Total Float). "
                "A slip within a non-critical activity's float does NOT delay overall completion—though it consumes "
                "available schedule buffer."
            ),
        },
    ],
    "Product & Business Analyst": [
        {
            "topic": "Metrics & North Star Framework",
            "question": (
                "Welcome to your Product & Business Analyst interview! Define a **North Star Metric** "
                "for a food-delivery app, plus 2 guardrail metrics so teams don't game it."
            ),
            "keywords": ["on-time", "order", "retention", "cancel", "refund", "margin", "guardrail", "repeat"],
            "model_answer": (
                "North Star: weekly completed on-time orders per active user (captures value for diners, restaurants, "
                "and riders). Guardrails: order cancellation rate, refund/complaint rate, and contribution margin per order."
            ),
        },
        {
            "topic": "Root-Cause Analysis (Metric Drop)",
            "question": (
                "Daily active orders suddenly dropped 18% yesterday. Walk me through a structured "
                "hypothesis tree to isolate the cause before suggesting fixes."
            ),
            "keywords": ["logging", "funnel", "segment", "platform", "ios", "android", "region", "competitor", "payment"],
            "model_answer": (
                "1) Sanity-check tracking/data pipeline. 2) Slice by platform, geo, new vs returning, channel. "
                "3) Walk the funnel (visit -> search -> cart -> payment -> confirm) to find exact drop step. "
                "4) Check external factors (holidays, outages, competitor promos)."
            ),
        },
        {
            "topic": "SQL & Cohort Retention",
            "question": (
                "Write or outline a SQL query (use the sandbox!) to compute **Month-1 retention** for "
                "users who signed up in January using `users(id, signup_date)` and `events(user_id, event_date)`."
            ),
            "keywords": ["join", "distinct", "cohort", "date", "month", "count", "group by", "cte"],
            "model_answer": (
                "Define a CTE for January signups, LEFT JOIN events occurring in February, and compute "
                "`COUNT(DISTINCT e.user_id) * 1.0 / COUNT(DISTINCT u.id)`."
            ),
        },
        {
            "topic": "Prioritization Frameworks",
            "question": (
                "You have engineering capacity for only 2 of 6 roadmap ideas. Compare **RICE** vs "
                "**Value vs Effort** and explain when you'd override the highest score."
            ),
            "keywords": ["reach", "impact", "confidence", "effort", "strategic", "risk", "dependency", "compliance"],
            "model_answer": (
                "RICE = `(Reach × Impact × Confidence) / Effort` forces quantitative rigor. Override scores for "
                "legal/security compliance, strategic platform bets, or prerequisite technical debt."
            ),
        },
        {
            "topic": "Experimentation & A/B Tests",
            "question": (
                "A checkout redesign raises conversion by +2.1% (`p = 0.03`), yet average order value drops "
                "by 6%. Do you ship it? Explain how you evaluate net business impact."
            ),
            "keywords": ["revenue", "aov", "ltv", "novelty", "segment", "guardrail", "net", "rollback"],
            "model_answer": (
                "Compute net revenue per visitor and check segment mix/novelty effects. A positive conversion lift "
                "can still lower net contribution margin—decide on total expected LTV/margin, not one metric alone."
            ),
        },
        {
            "topic": "PRD & Stakeholder Alignment",
            "question": (
                "Final question! Sales demands a custom enterprise feature immediately, while Engineering "
                "flags 3 weeks of core reliability debt. How do you align stakeholders?"
            ),
            "keywords": ["trade-off", "data", "arr", "sla", "scope", "mvp", "phase", "align"],
            "model_answer": (
                "Quantify revenue at risk vs SLA/outage risk using shared numbers. Propose a phased compromise: "
                "ship a lightweight MVP workaround if viable, protect P0 reliability, and agree on explicit exit criteria."
            ),
        },
    ],
    "UI/UX & Product Design": [
        {
            "topic": "User Research & Problem Framing",
            "question": (
                "Welcome to your UI/UX Design interview! Stakeholders ask you to 'add a chatbot to reduce "
                "support tickets.' How do you validate the root problem before opening Figma?"
            ),
            "keywords": ["interview", "ticket", "journey", "pain point", "why", "hypothesis", "usability", "data"],
            "model_answer": (
                "Audit top support ticket categories, shadow customer calls, and map the user journey to see "
                "where confusion actually begins. Often clearer copy or better IA solves 60% of issues faster than a chatbot."
            ),
        },
        {
            "topic": "Information Architecture & Flows",
            "question": (
                "Users abandon a 5-step onboarding form at Step 3. Diagnose possible friction points "
                "and redesign the progressive disclosure flow."
            ),
            "keywords": ["progressive", "cognitive", "friction", "default", "trust", "validation", "defer", "step"],
            "model_answer": (
                "Check why Step 3 drops (unexpected data ask, poor error feedback, no clear benefit). Defer non-essential "
                "fields post-activation, add smart defaults, show clear value per step, and keep inline validation gentle."
            ),
        },
        {
            "topic": "Design Systems & Tokens",
            "question": (
                "Explain how **design tokens** (primitive vs semantic) keep Figma and frontend code "
                "in sync across both light and dark modes."
            ),
            "keywords": ["token", "semantic", "primitive", "variable", "theme", "dark mode", "component", "consistency"],
            "model_answer": (
                "Primitive tokens hold raw values (`zinc-950`, `indigo-500`); semantic tokens encode intent "
                "(`--bg-surface`, `--text-muted`). Switching themes remaps semantic tokens once across both Figma "
                "variables and CSS custom properties."
            ),
        },
        {
            "topic": "Accessibility (WCAG 2.2)",
            "question": (
                "List 4 essential accessibility checks you verify on every screen before handing off "
                "to engineering (contrast, keyboard, semantics, motion)."
            ),
            "keywords": ["contrast", "4.5", "keyboard", "focus", "aria", "screen reader", "reduced motion", "target"],
            "model_answer": (
                "1) Contrast >= 4.5:1 (3:1 large text/UI). 2) Visible focus rings & logical Tab order. "
                "3) Semantic headings, labels & alt/ARIA text (never color-alone meaning). 4) Touch targets >= 24–44px "
                "and `prefers-reduced-motion` support."
            ),
        },
        {
            "topic": "Usability Testing & Bias",
            "question": (
                "When running a moderated usability test, why should you avoid asking 'Do you like this "
                "button?' Write a better task-based prompt."
            ),
            "keywords": ["leading", "observe", "task", "behavior", "scenario", "bias", "think aloud", "metric"],
            "model_answer": (
                "Leading questions trigger politeness bias. Give realistic goal-based scenarios ('Show me how "
                "you'd export last month's invoice') and observe task completion, hesitation, and misclicks silently."
            ),
        },
        {
            "topic": "Design Critique & Trade-offs",
            "question": (
                "Final question! Engineering pushes back on a subtle gesture animation due to timeline. "
                "How do you decide what to fight for vs simplify without losing UX quality?"
            ),
            "keywords": ["impact", "clarity", "fallback", "phase", "v1", "feedback", "motion", "user"],
            "model_answer": (
                "Separate polish that clarifies state/feedback (essential) from purely decorative motion (defer to v1.1). "
                "Offer a crisp CSS transition fallback delivering 90% of the perceived quality in 10% of the effort."
            ),
        },
    ],
}

DOMAIN_SCORECARD_PROFILES: dict[str, tuple[list[str], list[str]]] = {
    "BARC/ISRO CS": (
        [
            "CS Fundamentals (OS/DBMS/CN)",
            "Algorithms & Problem Solving",
            "Code Quality & Complexity",
            "System Thinking",
            "Communication Clarity",
        ],
        [
            "Virtual Memory & Multi-level Page Tables",
            "BCNF vs 3NF Decomposition Proofs",
            "TCP Reno Congestion Control",
            "5-Stage RISC Pipeline Hazards",
            "Banker's Algorithm & Deadlocks",
            "Directed Graph Cycle Detection",
        ],
    ),
    "Data Science & ML": (
        [
            "ML Theory & Modeling",
            "Statistics & Experimentation",
            "Python & Data Hygiene",
            "System & MLOps Thinking",
            "Communication Clarity",
        ],
        [
            "Bias-Variance & Regularization",
            "PR-AUC vs ROC-AUC on Imbalanced Data",
            "Preventing Feature Data Leakage",
            "A/B Testing Power & Peeking Bias",
            "Scaled Dot-Product Self-Attention",
            "Data Drift vs Concept Drift Monitoring",
        ],
    ),
    "Cloud & DevOps": (
        [
            "Linux & Container Internals",
            "Kubernetes & Debugging",
            "Networking & Security",
            "IaC & CI/CD Architecture",
            "SRE & Communication",
        ],
        [
            "Linux Namespaces & Cgroups",
            "CrashLoopBackOff Troubleshooting",
            "TLS 1.3 & L4/L7 Load Balancing",
            "Terraform Remote State Locking",
            "Canary vs Blue-Green Rollouts",
            "SLIs, SLOs & Error Budgets",
        ],
    ),
    "Electronics & Embedded (ECE)": (
        [
            "Digital Logic & Timing",
            "Embedded C & Protocols",
            "Signals & Analog Depth",
            "RTOS & System Thinking",
            "Communication Clarity",
        ],
        [
            "Setup/Hold Time & Metastability",
            "UART vs SPI vs I2C Trade-offs",
            "volatile Keyword & Safe ISRs",
            "Nyquist Sampling & Anti-Aliasing",
            "RTOS Priority Inversion Fixes",
            "Op-Amp GBWP & Feedback",
        ],
    ),
    "Mechanical & Aerospace": (
        [
            "Thermo & Heat Transfer",
            "Solid & Fluid Mechanics",
            "CAD / FEA Judgment",
            "Manufacturing & GD&T",
            "Communication Clarity",
        ],
        [
            "Carnot Cycle & Irreversibilities",
            "Von Mises vs Tresca Failure Criteria",
            "Boundary Layer Separation & Drag",
            "Biot Number & Lumped Capacitance",
            "FEA Mesh Singularities",
            "GD&T True Position & MMC",
        ],
    ),
    "Civil & Structural": (
        [
            "Structural & RCC Design",
            "Geotechnical Fundamentals",
            "Concrete & Materials",
            "Scheduling & Codes",
            "Communication Clarity",
        ],
        [
            "IS 456 Under-Reinforced Beam Design",
            "Terzaghi Effective Stress & Liquefaction",
            "Water-Cement Ratio & Admixtures",
            "Euler Column Buckling Factors",
            "Stopping Sight Distance & Grades",
            "CPM Critical Path & Total Float",
        ],
    ),
    "Product & Business Analyst": (
        [
            "Metrics & Product Sense",
            "Root-Cause Diagnosis",
            "SQL & Data Fluency",
            "Prioritization & Strategy",
            "Stakeholder Communication",
        ],
        [
            "North Star & Guardrail Metrics",
            "Structured Metric-Drop Diagnosis",
            "SQL Cohort Retention Queries",
            "RICE Prioritization Framework",
            "A/B Test Trade-offs (CR vs AOV)",
            "PRD Scoping & Stakeholder Alignment",
        ],
    ),
    "UI/UX & Product Design": (
        [
            "User Research & Framing",
            "IA & Interaction Flows",
            "Design Systems & Tokens",
            "Accessibility (WCAG 2.2)",
            "Critique & Communication",
        ],
        [
            "Problem Framing Before Figma",
            "Progressive Disclosure Onboarding",
            "Primitive vs Semantic Design Tokens",
            "WCAG Contrast & Keyboard Focus",
            "Unbiased Task-Based Usability Tests",
            "Design Critique & Scope Trade-offs",
        ],
    ),
}

DEFAULT_PROFILE = (
    [
        "Data Structures & Algorithms",
        "Core CS Fundamentals",
        "Code Quality & Edge Cases",
        "Backend / System Design",
        "Communication Clarity",
    ],
    [
        "Composite B+ Tree & Covering Indexes",
        "LRU Cache (Hash Map + DLL)",
        "PostgreSQL MVCC & Isolation Levels",
        "Token Bucket Rate Limiting",
        "Cache Stampede Prevention",
        "Idempotency Keys & Dead Letter Queues",
    ],
)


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
        if 32 <= len(stripped) <= 220 and not stripped.lower().startswith(
            ("email", "phone", "linkedin", "github", "education", "skills")
        ):
            candidates.append(stripped)
        if len(candidates) >= 5:
            break
    if not candidates:
        candidates = [
            "Led a domain project applying core engineering principles and validation tests.",
            "Analyzed bottlenecks and documented measurable improvements with team stakeholders.",
            "Collaborated across peers to deliver milestones ahead of schedule.",
            "Presented technical findings, trade-offs, and final verification results.",
        ]
    return candidates


def analyze_resume_demo(
    raw_text: str,
    job_description: str,
    target_track: str,
) -> tuple[ParsedResume, list[float], list[float], GapAnalysisResult]:
    """Perform deterministic multi-domain gap analysis with real cosine similarity math."""
    resume_emb = generate_local_embedding(raw_text)
    jd_emb = generate_local_embedding(job_description)
    raw_sim = cosine_similarity(resume_emb, jd_emb)

    resume_skills = _extract_skills(raw_text)
    jd_skills = _extract_skills(job_description)

    resume_lower_set = {s.lower() for s in resume_skills}
    missing = [s for s in jd_skills if s.lower() not in resume_lower_set]
    if not missing:
        _, fallback_topics = DOMAIN_SCORECARD_PROFILES.get(target_track, DEFAULT_PROFILE)
        missing = [kw for kw in fallback_topics[:4] if kw.lower() not in resume_lower_set]

    overlap_ratio = (
        (len(jd_skills) - len(missing)) / max(1, len(jd_skills))
        if jd_skills
        else 0.55
    )
    normalized_sim = max(0.0, min(1.0, (raw_sim - 0.12) / 0.55))
    match_score = round(
        max(34.0, min(94.0, (0.55 * overlap_ratio + 0.45 * normalized_sim) * 100.0)), 1
    )

    bullets_raw = _extract_bullet_candidates(raw_text)
    focus_kw = missing[:4] if missing else ["impact metrics", "validation", "quality", "reliability"]
    rewritten: list[BulletRewrite] = []
    for idx, orig in enumerate(bullets_raw[:4]):
        kw = focus_kw[idx % len(focus_kw)]
        cleaned_orig = orig.rstrip(".")
        rewritten.append(
            BulletRewrite(
                original=orig,
                improved=(
                    f"{cleaned_orig}, leveraging {kw} to improve efficiency/accuracy by [X%] "
                    f"and meet target {target_track} quality benchmarks."
                ),
                reason=(
                    f"Reframes the bullet using the XYZ formula and integrates '{kw}', a key "
                    f"signal for {target_track} hiring teams."
                ),
            )
        )

    parsed = ParsedResume(
        skills=resume_skills or ["Problem Solving", "Analysis", "Communication"],
        projects=[
            {
                "name": f"{target_track} Highlight Project",
                "tech_stack": resume_skills[:4] or [target_track],
                "summary": "Extracted locally in Demo mode from your uploaded PDF.",
                "highlights": bullets_raw[:2],
            }
        ],
        experience=[],
        education=[
            {
                "institution": "Extracted from uploaded PDF",
                "degree": "Bachelor of Engineering / Technology",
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
        embedding_source="local-hash-1536d",
        target_track=target_track,
        parsed_resume=parsed,
    )
    return parsed, resume_emb, jd_emb, result


def _get_bank(target_track: str) -> list[dict[str, Any]]:
    if target_track in DEMO_QUESTION_BANKS:
        return DEMO_QUESTION_BANKS[target_track]
    lower = target_track.lower()
    if any(k in lower for k in ("barc", "isro")):
        return DEMO_QUESTION_BANKS["BARC/ISRO CS"]
    if any(k in lower for k in ("data", "ml", "ai")):
        return DEMO_QUESTION_BANKS["Data Science & ML"]
    if any(k in lower for k in ("cloud", "devops", "sre")):
        return DEMO_QUESTION_BANKS["Cloud & DevOps"]
    if any(k in lower for k in ("ece", "electron", "embed", "vlsi", "electrical")):
        return DEMO_QUESTION_BANKS["Electronics & Embedded (ECE)"]
    if any(k in lower for k in ("mech", "aero", "auto", "cad")):
        return DEMO_QUESTION_BANKS["Mechanical & Aerospace"]
    if any(k in lower for k in ("civil", "struct", "geo", "bim")):
        return DEMO_QUESTION_BANKS["Civil & Structural"]
    if any(k in lower for k in ("product", "business", "analyst", "consult")):
        return DEMO_QUESTION_BANKS["Product & Business Analyst"]
    if any(k in lower for k in ("ux", "ui", "design", "figma")):
        return DEMO_QUESTION_BANKS["UI/UX & Product Design"]
    if "backend" in lower:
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
        depth = "Strong domain mastery with crisp terminology and trade-off awareness."
        adjustment = 1
    elif score >= 5:
        depth = "Solid foundation; sharpen quantitative precision, edge cases, and details."
        adjustment = 0
    else:
        depth = "Brief or surface-level response; revisit the core mechanism before scaling up."
        adjustment = -1

    def _clamp10(val: float) -> int:
        return max(1, min(10, int(round(val))))

    has_complexity = any(t in combined for t in ("o(", "complexity", "time", "space", "ns", "efficiency"))
    rubric = TurnRubricBreakdown(
        technical_accuracy=_clamp10(score + (0.5 if coverage >= 0.5 else -0.5)),
        explanation_quality=_clamp10(score + (0.6 if word_count >= 25 else -0.8)),
        complexity_analysis=_clamp10(score + (0.8 if has_complexity else -1.4)),
        communication=_clamp10(score + (0.7 if word_count >= 20 else -0.7)),
        problem_solving=_clamp10(score + (0.6 if code_bonus > 0 else 0.0)),
    )

    next_idx = min(len(bank) - 1, idx + 1)
    return TurnEvaluation(
        score=score,
        technical_depth=depth,
        missing_concepts=missing,
        difficulty_adjustment=adjustment,
        next_topic_hint=str(bank[next_idx]["topic"]),
        model_answer=str(item["model_answer"]),
        rubric=rubric,
    )


async def stream_next_question_demo(
    target_track: str,
    next_turn_number: int,
    evaluation: TurnEvaluation,
) -> AsyncIterator[str]:
    bank = _get_bank(target_track)
    idx = max(0, min(len(bank) - 1, next_turn_number - 1))
    if evaluation.score >= 8:
        ack = "Nice — you hit the key principles cleanly. Let's push deeper. "
    elif evaluation.score >= 5:
        ack = "Good baseline answer. Let's sharpen a few specifics later — moving on. "
    else:
        ack = "No worries, let's solidify the core fundamentals on the next one. "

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

    cat_names, study_topics = DOMAIN_SCORECARD_PROFILES.get(target_track, DEFAULT_PROFILE)
    deltas = [4, -2, -3, 2, 5]
    categories = {name: clamp_cat(deltas[i % len(deltas)]) for i, name in enumerate(cat_names)}

    strengths = [
        f"Communicated {target_track} concepts clearly with logical structure.",
        "Maintained composure and adaptability across progressively deeper follow-ups.",
        "Connected theoretical fundamentals with practical real-world scenarios.",
    ]
    weaknesses = [
        (
            f"Missed specific technical terms during evaluation: {', '.join(missing_pool[:4])}."
            if missing_pool
            else "Include tighter quantitative reasoning, formulas, and boundary cases."
        ),
        "Quantify trade-offs, failure modes, and design constraints explicitly.",
        "Use the workspace sandbox to jot down structured math, queries, or code cleanly.",
    ]

    return FinalScorecard(
        overall_score=overall,
        category_scores=categories,
        strengths=strengths,
        weaknesses=weaknesses,
        study_topics=study_topics,
    )
