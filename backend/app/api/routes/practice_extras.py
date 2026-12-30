"""Company/Exam Packs, Aptitude Drills & Custom Quiz/Flashcard Generator routes."""

from __future__ import annotations

import re
import uuid
from typing import Literal, Optional

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.api.routes.practice import PracticeQuestion
from app.services.openai_client import get_active_chat_model, get_active_provider, get_openai_client

router = APIRouter(prefix="/api/practice-extras", tags=["Practice Extras"])


class CompanyPack(BaseModel):
    id: str
    name: str
    kind: Literal["Exam", "Product Tech", "Service / Digital", "Core PSU / Eng"]
    track: str
    rounds: list[str]
    focus_topics: list[str]
    duration_minutes: int
    difficulty_label: str
    tip: str


COMPANY_PACKS: list[CompanyPack] = [
    CompanyPack(
        id="barc-ocse",
        name="BARC OCES / DGFS",
        kind="Exam",
        track="BARC/ISRO CS",
        rounds=["CBT Technical (100 Qs)", "Technical Panel Interview (45–60 min)"],
        focus_topics=["OS", "DBMS", "Computer Networks", "COA", "Algorithms", "Compilers"],
        duration_minutes=60,
        difficulty_label="Hard · Deep Theory",
        tip="Pick 4–5 favorite core subjects confidently and derive formulas on the whiteboard.",
    ),
    CompanyPack(
        id="isro-icrb",
        name="ISRO Scientist/Engineer",
        kind="Exam",
        track="BARC/ISRO CS",
        rounds=["Written Screening", "Technical & HR Panel Interview"],
        focus_topics=["Operating Systems", "DBMS", "CN", "Digital Logic", "C/C++", "Data Structures"],
        duration_minutes=45,
        difficulty_label="Hard · Fundamentals",
        tip="Know your final-year project end-to-end plus standard GATE numericals.",
    ),
    CompanyPack(
        id="gate-cs",
        name="GATE CS / Core",
        kind="Exam",
        track="BARC/ISRO CS",
        rounds=["65-Question Timed Test", "PSU / M.Tech Interviews"],
        focus_topics=["TOC", "COA", "Algorithms", "Discrete Math", "OS", "DBMS"],
        duration_minutes=180,
        difficulty_label="Hard · Numerical",
        tip="Accuracy beats speed — avoid negative marking on tricky MSQ/MCQ traps.",
    ),
    CompanyPack(
        id="amazon-sde",
        name="Amazon SDE-1",
        kind="Product Tech",
        track="Off-Campus SDE-1",
        rounds=["Online Assessment", "2–3 DSA + LLD Rounds", "Bar Raiser (LPs)"],
        focus_topics=["Graphs & Trees", "DP", "Hashing", "OOD/LLD", "Leadership Principles"],
        duration_minutes=60,
        difficulty_label="Med–Hard · STAR + DSA",
        tip="Prepare 8 crisp STAR stories mapped directly to Amazon Leadership Principles.",
    ),
    CompanyPack(
        id="google-swe",
        name="Google SWE (New Grad)",
        kind="Product Tech",
        track="Off-Campus SDE-1",
        rounds=["Phone Screen", "3× Coding Interviews", "Googleyness & Leadership"],
        focus_topics=["Optimal DSA", "Complexity Proofs", "Edge Cases", "Clean Code"],
        duration_minutes=45,
        difficulty_label="Hard · Algorithmic",
        tip="Think aloud clearly, clarify constraints first, and dry-run every edge case.",
    ),
    CompanyPack(
        id="tcs-prime",
        name="TCS Digital / Prime",
        kind="Service / Digital",
        track="Off-Campus SDE-1",
        rounds=["NQT Foundation + Advanced Coding", "TR + MR + HR Panel"],
        focus_topics=["Aptitude", "Arrays/Strings", "SQL", "OOP", "DBMS", "Project Defense"],
        duration_minutes=45,
        difficulty_label="Easy–Med · Balanced",
        tip="Strong aptitude + 2 clean coding questions + confident SQL/OOP basics shine.",
    ),
    CompanyPack(
        id="infosys-sp",
        name="Infosys Specialist Programmer",
        kind="Service / Digital",
        track="Backend Engineer",
        rounds=["HackWithInfy / Coding Test (3 Qs)", "Technical & HR Interview"],
        focus_topics=["DP & Greedy", "Graphs", "System Basics", "SQL", "REST APIs"],
        duration_minutes=60,
        difficulty_label="Medium–Hard · Coding",
        tip="Focus on passing hidden test cases with O(n log n) or O(n) approaches.",
    ),
    CompanyPack(
        id="lt-core",
        name="L&T Core Engineering",
        kind="Core PSU / Eng",
        track="Civil & Structural",
        rounds=["Aptitude + Domain Test", "Technical Interview", "HR Round"],
        focus_topics=["RCC Design", "IS 456", "Strength of Materials", "Geotech", "Surveying"],
        duration_minutes=45,
        difficulty_label="Medium · Applied Core",
        tip="Highlight site internships, CAD/STAAD tools, and practical safety standards.",
    ),
    CompanyPack(
        id="tata-motors",
        name="Tata Motors GET",
        kind="Core PSU / Eng",
        track="Mechanical & Aerospace",
        rounds=["Aptitude + Core Technical", "Group Discussion / Case", "Technical + HR"],
        focus_topics=["Thermodynamics", "SOM", "Manufacturing", "GD&T", "EV/Powertrain", "ANSYS"],
        duration_minutes=45,
        difficulty_label="Medium · Industry Core",
        tip="Connect textbook principles to EV thermal management, weight reduction, and quality.",
    ),
]


APTITUDE_BANK: list[PracticeQuestion] = [
    PracticeQuestion(
        id="apt-q-1",
        category="Quantitative",
        subject="Time & Work",
        track="Aptitude",
        difficulty=2,
        prompt="A can finish a task in 12 days and B in 18 days. Working together for 4 days, what fraction of the task remains?",
        answer_summary="4/9 remains (combined rate = 5/36 per day × 4 = 20/36 = 5/9 done).",
        options=["1/3", "4/9", "5/9", "2/3"],
        correct_index=1,
        explanation="Rate(A)+Rate(B) = 1/12 + 1/18 = 5/36 per day. In 4 days they complete 20/36 = 5/9, leaving 4/9.",
    ),
    PracticeQuestion(
        id="apt-q-2",
        category="Quantitative",
        subject="Speed & Distance",
        track="Aptitude",
        difficulty=2,
        prompt="A 150 m train crosses a pole in 9 seconds. What is its speed in km/h?",
        answer_summary="60 km/h (150/9 m/s × 18/5 = 60 km/h).",
        options=["48 km/h", "54 km/h", "60 km/h", "64 km/h"],
        correct_index=2,
        explanation="Speed = 150/9 m/s. Multiply by 18/5 to convert to km/h: (150/9)×(18/5) = 30×2 = 60 km/h.",
    ),
    PracticeQuestion(
        id="apt-q-3",
        category="Quantitative",
        subject="Probability",
        track="Aptitude",
        difficulty=3,
        prompt="Two fair dice are rolled. What is the probability that the sum is a prime number?",
        answer_summary="15/36 = 5/12 (prime sums: 2, 3, 5, 7, 11).",
        options=["1/3", "5/12", "1/2", "7/18"],
        correct_index=1,
        explanation="Counts: sum 2(1), 3(2), 5(4), 7(6), 11(2) -> 15 favorable out of 36 = 5/12.",
    ),
    PracticeQuestion(
        id="apt-q-4",
        category="Quantitative",
        subject="Percentages",
        track="Aptitude",
        difficulty=2,
        prompt="A price increases by 25% and then decreases by 20%. What is the net percentage change?",
        answer_summary="0% (1.25 × 0.80 = 1.00).",
        options=["-5%", "0%", "+5%", "+2.5%"],
        correct_index=1,
        explanation="Starting from 100: +25% → 125; −20% of 125 (= 25) → 100. Net change = 0%.",
    ),
    PracticeQuestion(
        id="apt-l-1",
        category="Logical",
        subject="Number Series",
        track="Aptitude",
        difficulty=2,
        prompt="Find the next term in the series: 2, 6, 12, 20, 30, ?",
        answer_summary="42 (n×(n+1) pattern: +4, +6, +8, +10, +12).",
        options=["38", "40", "42", "44"],
        correct_index=2,
        explanation="Differences increase by 2 each step (+4, +6, +8, +10, +12), so 30 + 12 = 42.",
    ),
    PracticeQuestion(
        id="apt-l-2",
        category="Logical",
        subject="Syllogisms",
        track="Aptitude",
        difficulty=3,
        prompt="Statements: All routers are switches. Some switches are hubs. Which conclusion ALWAYS follows?",
        answer_summary="Neither 'all hubs are routers' nor 'some routers are hubs' must follow.",
        options=[
            "All hubs are routers",
            "Some routers are definitely hubs",
            "No router is a hub",
            "None of the above necessarily follows",
        ],
        correct_index=3,
        explanation="The hubs overlapping switches might lie completely outside the routers subset.",
    ),
    PracticeQuestion(
        id="apt-l-3",
        category="Logical",
        subject="Seating / Ordering",
        track="Aptitude",
        difficulty=3,
        prompt="Five engineers A–E finish a sprint review. B finishes before A but after C. D finishes before C. E is last. Who finished second?",
        answer_summary="C (Order: D → C → B → A → E).",
        options=["A", "B", "C", "D"],
        correct_index=2,
        explanation="D > C > B > A and E is 5th, uniquely fixing the order as D, C, B, A, E. Second is C.",
    ),
    PracticeQuestion(
        id="apt-v-1",
        category="Verbal",
        subject="Grammar & Clarity",
        track="Aptitude",
        difficulty=2,
        prompt="Choose the grammatically correct sentence:",
        answer_summary="Use singular verb 'was' with 'Neither... nor' matching the nearer singular subject 'API'.",
        options=[
            "Neither the database nor the API were reachable.",
            "Neither the database nor the API was reachable.",
            "Neither the database or the API was reachable.",
            "Neither the database nor the API are reachable.",
        ],
        correct_index=1,
        explanation="Pair 'neither' with 'nor' and match verb number to the closer noun ('API' is singular → 'was').",
    ),
    PracticeQuestion(
        id="apt-v-2",
        category="Verbal",
        subject="Reading Logic",
        track="Aptitude",
        difficulty=2,
        prompt="Which word is closest in meaning to 'PRAGMATIC' in an engineering design review?",
        answer_summary="Practical (focused on realistic, workable trade-offs rather than ideal theory).",
        options=["Dogmatic", "Practical", "Ambiguous", "Extravagant"],
        correct_index=1,
        explanation="Pragmatic means solving problems sensibly based on real-world constraints and trade-offs.",
    ),
]


class CustomQuizRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=120)
    source_text: str = Field(..., min_length=20, max_length=12000)
    count: int = Field(default=5, ge=2, le=10)


class _StrictGeneratedQuestion(BaseModel):
    prompt: str
    answer_summary: str
    options: list[str]
    correct_index: int = Field(..., ge=0, le=3)
    explanation: str


class _StrictGeneratedDeck(BaseModel):
    questions: list[_StrictGeneratedQuestion]


def _generate_quiz_offline(topic: str, source_text: str, count: int) -> list[PracticeQuestion]:
    """Deterministic local flashcard + MCQ generator working cleanly without API keys."""
    raw_sentences = [
        re.sub(r"\s+", " ", s).strip()
        for s in re.split(r"(?<=[.!?;\n])\s+", source_text)
        if len(s.strip()) >= 28
    ]
    if not raw_sentences:
        raw_sentences = [source_text.strip()[:220]]

    words_pool = list(
        dict.fromkeys(
            w for w in re.findall(r"\b[A-Za-z][A-Za-z0-9\+\-]{3,18}\b", source_text)
            if w.lower() not in {"that", "this", "with", "from", "have", "will", "into", "when", "they", "their", "about", "which", "would", "there", "these"}
        )
    )
    if len(words_pool) < 6:
        words_pool.extend(["latency", "throughput", "efficiency", "reliability", "scalability", "accuracy"])

    generated: list[PracticeQuestion] = []
    for i in range(min(count, max(2, len(raw_sentences)))):
        sent = raw_sentences[i % len(raw_sentences)]
        candidates = [
            w for w in re.findall(r"\b[A-Za-z][A-Za-z0-9\+\-]{3,18}\b", sent)
            if w in words_pool
        ]
        target_word = candidates[len(candidates) // 2] if candidates else words_pool[i % len(words_pool)]
        blanked = re.sub(rf"\b{re.escape(target_word)}\b", "______", sent, count=1)
        if blanked == sent:
            blanked = f"In the context of {topic}, which concept best completes: {sent[:110]}...?"

        distractors = [w for w in words_pool if w.lower() != target_word.lower()][:3]
        while len(distractors) < 3:
            distractors.append(f"Option {len(distractors) + 1}")

        options = [distractors[0], target_word, distractors[1], distractors[2]]
        correct_idx = (i + 1) % 4
        # Swap target into deterministic varied position
        options[1], options[correct_idx] = options[correct_idx], options[1]

        generated.append(
            PracticeQuestion(
                id=f"custom-{uuid.uuid4().hex[:8]}",
                category="Custom Deck",
                subject=topic.strip()[:40],
                track=topic.strip(),
                difficulty=3,
                prompt=blanked,
                answer_summary=f"{target_word} — {sent}",
                options=options,
                correct_index=correct_idx,
                explanation=f"From your notes on {topic}: \"{sent}\"",
            )
        )
    return generated


@router.get("/packs", response_model=list[CompanyPack])
async def list_company_packs() -> list[CompanyPack]:
    return COMPANY_PACKS


@router.get("/aptitude", response_model=list[PracticeQuestion])
async def list_aptitude_questions(category: Optional[str] = None) -> list[PracticeQuestion]:
    if category and category != "All":
        return [q for q in APTITUDE_BANK if q.category == category]
    return APTITUDE_BANK


@router.post("/generate", response_model=list[PracticeQuestion])
async def generate_custom_quiz(payload: CustomQuizRequest) -> list[PracticeQuestion]:
    if get_active_provider() == "demo":
        return _generate_quiz_offline(payload.topic, payload.source_text, payload.count)

    try:
        client = get_openai_client()
        completion = await client.beta.chat.completions.parse(
            model=get_active_chat_model(),
            temperature=0.35,
            messages=[
                {
                    "role": "system",
                    "content": (
                        f"Create exactly {payload.count} crisp multiple-choice technical flashcards "
                        f"on '{payload.topic}' strictly grounded in the user's notes. Each question must "
                        "have exactly 4 distinct options, a valid correct_index (0-3), a concise "
                        "answer_summary, and a clear explanation."
                    ),
                },
                {"role": "user", "content": payload.source_text[:10000]},
            ],
            response_format=_StrictGeneratedDeck,
        )
        parsed = completion.choices[0].message.parsed
        if parsed and parsed.questions:
            return [
                PracticeQuestion(
                    id=f"custom-{uuid.uuid4().hex[:8]}",
                    category="Custom Deck",
                    subject=payload.topic.strip()[:40],
                    track=payload.topic.strip(),
                    difficulty=3,
                    prompt=q.prompt,
                    answer_summary=q.answer_summary,
                    options=q.options[:4],
                    correct_index=max(0, min(3, q.correct_index)),
                    explanation=q.explanation,
                )
                for q in parsed.questions
            ]
    except Exception:
        pass
    return _generate_quiz_offline(payload.topic, payload.source_text, payload.count)
