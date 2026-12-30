export type TrackCategory =
  | "All"
  | "Software & CS"
  | "Data & Cloud"
  | "Core Engineering"
  | "Product & Design";

export const TRACK_CATEGORIES: TrackCategory[] = [
  "All",
  "Software & CS",
  "Data & Cloud",
  "Core Engineering",
  "Product & Design",
];

export type TargetTrack =
  | "Off-Campus SDE-1"
  | "BARC/ISRO CS"
  | "Backend Engineer"
  | "Data Science & ML"
  | "Cloud & DevOps"
  | "Electronics & Embedded (ECE)"
  | "Mechanical & Aerospace"
  | "Civil & Structural"
  | "Product & Business Analyst"
  | "UI/UX & Product Design";

export interface TrackMeta {
  value: TargetTrack;
  label: string;
  category: Exclude<TrackCategory, "All">;
  subtitle: string;
  sampleJd: string;
  topics: string[];
  samplePrompt: string;
}

export const TARGET_TRACKS: TrackMeta[] = [
  {
    value: "Off-Campus SDE-1",
    label: "Off-Campus SDE-1",
    category: "Software & CS",
    subtitle: "DSA, APIs, project ownership & clean coding",
    sampleJd:
      "Seeking an SDE-1 to design scalable APIs and backend services. Strong Data Structures & Algorithms, OOP, SQL/PostgreSQL, REST APIs, Redis caching, Git, unit testing, and Docker/AWS experience required.",
    topics: ["Arrays & Hashing", "Graphs & DP", "SQL Indexing", "LRU Cache", "Rate Limiting"],
    samplePrompt:
      "Design an LRU Cache supporting get(key) and put(key, value) in O(1) time. Code it in Python, C++, or Java inside the sandbox.",
  },
  {
    value: "BARC/ISRO CS",
    label: "BARC/ISRO CS",
    category: "Software & CS",
    subtitle: "OS, DBMS, CN, COA, compilers & algorithms",
    sampleJd:
      "Scientific Officer CS role testing core CS fundamentals: Operating Systems (virtual memory, paging, scheduling, deadlocks), DBMS (BCNF, ACID, indexing), Computer Networks (TCP congestion control, routing, HTTP/TLS), COA (pipelining, caching), and C/C++.",
    topics: ["Virtual Memory & TLB", "BCNF / 3NF Proofs", "TCP Reno", "RISC Pipelining", "Banker's Algorithm"],
    samplePrompt:
      "With a 2-level page table, 100 ns memory, 10 ns TLB lookup, and 90% hit rate, derive the EMAT and explain thrashing.",
  },
  {
    value: "Backend Engineer",
    label: "Backend Engineer",
    category: "Software & CS",
    subtitle: "PostgreSQL, async systems, caching & scale",
    sampleJd:
      "Backend Engineer designing high-throughput APIs backed by PostgreSQL + pgvector. Requires async I/O, B+ tree indexing, MVCC isolation levels, message queues (Kafka/RabbitMQ), Redis rate limiting, OpenTelemetry, Docker, and p99 latency optimization.",
    topics: ["PostgreSQL MVCC", "Covering Indexes", "Cache Stampedes", "Idempotency & DLQs", "p99 Tracing"],
    samplePrompt:
      "Your average API latency is 45 ms, yet p99 spiked to 2.4 s. Which metrics, traces, and DB locks do you inspect first?",
  },
  {
    value: "Data Science & ML",
    label: "Data Science & ML",
    category: "Data & Cloud",
    subtitle: "ML theory, stats, A/B tests, NLP & MLOps",
    sampleJd:
      "Data Scientist / ML Engineer skilled in Python, Pandas, PyTorch, scikit-learn, XGBoost, Feature Engineering, Statistics & Probability, A/B Testing, Transformers/NLP, LLMs, SQL, and MLOps drift monitoring.",
    topics: ["Bias-Variance", "PR-AUC & Imbalance", "Data Leakage", "A/B Peeking Bias", "Drift Monitoring"],
    samplePrompt:
      "Your fraud dataset has 0.2% positives. Why is accuracy misleading, and how do you choose between PR-AUC and ROC-AUC?",
  },
  {
    value: "Cloud & DevOps",
    label: "Cloud & DevOps",
    category: "Data & Cloud",
    subtitle: "Linux, Docker, Kubernetes, Terraform & SRE",
    sampleJd:
      "Cloud / DevOps Engineer experienced in Linux internals, Docker, Kubernetes, Terraform IaC, CI/CD (GitHub Actions), AWS/GCP, Prometheus, Grafana, OpenTelemetry, Helm, and SRE SLO error budgets.",
    topics: ["Namespaces & Cgroups", "CrashLoopBackOff", "TLS 1.3 & Ingress", "Terraform State", "SLOs & Error Budgets"],
    samplePrompt:
      "A Kubernetes Deployment enters CrashLoopBackOff in production. Walk through your exact kubectl triage sequence.",
  },
  {
    value: "Electronics & Embedded (ECE)",
    label: "Electronics & Embedded (ECE)",
    category: "Core Engineering",
    subtitle: "VLSI, Verilog, STM32, RTOS, SPI/I2C & DSP",
    sampleJd:
      "Electronics & Embedded Engineer with VLSI/Verilog, FPGA, FreeRTOS, Embedded C, STM32 microcontrollers, UART/SPI/I2C/CAN Bus, PCB Design (KiCad), MATLAB/Simulink, DSP, Control Systems, Op-Amps, and Oscilloscope debugging.",
    topics: ["Setup & Hold Timing", "UART vs SPI vs I2C", "volatile & ISRs", "Nyquist Aliasing", "RTOS Priority Inversion"],
    samplePrompt:
      "A 1.8 kHz analog signal is sampled at 2.4 kHz without an anti-aliasing filter. What alias frequency appears?",
  },
  {
    value: "Mechanical & Aerospace",
    label: "Mechanical & Aerospace",
    category: "Core Engineering",
    subtitle: "Thermo, SOM, SolidWorks, ANSYS FEA & GD&T",
    sampleJd:
      "Mechanical Design Engineer proficient in SolidWorks, CATIA, ANSYS, FEA, CFD, GD&T, Thermodynamics, Heat Transfer, Fluid Mechanics, Strength of Materials, CNC Machining, and Six Sigma Lean manufacturing.",
    topics: ["Carnot Efficiency", "Von Mises vs Tresca", "Boundary Layers", "Biot Number", "FEA Singularities"],
    samplePrompt:
      "In ANSYS FEA, refining the mesh around a sharp 90° corner keeps driving peak stress higher. Diagnose why and how to fix it.",
  },
  {
    value: "Civil & Structural",
    label: "Civil & Structural",
    category: "Core Engineering",
    subtitle: "RCC, IS 456, STAAD.Pro, geotech, BIM & CPM",
    sampleJd:
      "Civil / Structural Engineer skilled in ETABS, STAAD.Pro, AutoCAD, Revit BIM, RCC Design, IS 456 Codes, Geotechnical Engineering, Concrete Technology, Surveying, Transportation Engineering, and Primavera P6.",
    topics: ["Under-Reinforced RCC", "Liquefaction", "Water-Cement Ratio", "Euler Buckling", "CPM Critical Path"],
    samplePrompt:
      "Why do IS 456 codes prefer under-reinforced beams over over-reinforced beams? Compare both failure mechanisms.",
  },
  {
    value: "Product & Business Analyst",
    label: "Product & Business Analyst",
    category: "Product & Design",
    subtitle: "KPIs, SQL cohorts, A/B testing, PRDs & RICE",
    sampleJd:
      "Product / Business Analyst with PRD Writing, Roadmapping, KPIs & Metrics, SQL, Excel, Power BI / Tableau, A/B Testing, Cohort Analysis, Funnel Optimization, Agile/Scrum, and Stakeholder Management.",
    topics: ["North Star Metrics", "Metric-Drop Diagnosis", "SQL Cohorts", "RICE Scoring", "A/B Trade-offs"],
    samplePrompt:
      "Daily active orders dropped 18% yesterday. Walk through your structured hypothesis tree before proposing fixes.",
  },
  {
    value: "UI/UX & Product Design",
    label: "UI/UX & Product Design",
    category: "Product & Design",
    subtitle: "Figma, design systems, research & WCAG",
    sampleJd:
      "UI/UX Product Designer experienced in Figma, Design Systems, Wireframing, Prototyping, User Research, Usability Testing, Accessibility (WCAG 2.2), Information Architecture, and User Journey Mapping.",
    topics: ["Problem Framing", "Onboarding IA", "Design Tokens", "WCAG 2.2 AA", "Usability Testing"],
    samplePrompt:
      "Users abandon a 5-step onboarding form at Step 3. Diagnose friction points and propose a progressive disclosure fix.",
  },
];

export interface ParsedResume {
  skills: string[];
  projects: Array<{
    name?: string;
    tech_stack?: string[];
    summary?: string;
    highlights?: string[];
  }>;
  experience: Array<{
    role?: string;
    company?: string;
    duration?: string;
    highlights?: string[];
  }>;
  education: Array<{
    institution?: string;
    degree?: string;
    graduation_year?: string;
    grade?: string;
  }>;
}

export interface BulletRewrite {
  original: string;
  improved: string;
  reason: string;
}

export interface GapAnalysisResult {
  match_score: number;
  missing_keywords: string[];
  rewritten_bullets: BulletRewrite[];
  analysis_id?: string | null;
  resume_id?: string | null;
  job_target_id?: string | null;
  cosine_similarity?: number | null;
  target_track?: string | null;
  parsed_resume?: ParsedResume | null;
  accepted_bullet_indices?: number[];
  created_at?: string | null;
}

export interface ResumeAnalysisSummary {
  analysis_id: string;
  resume_id: string;
  job_target_id: string;
  filename: string;
  job_title: string;
  company?: string | null;
  target_track: string;
  match_score: number;
  cosine_similarity: number;
  missing_keywords: string[];
  rewritten_bullets: BulletRewrite[];
  accepted_bullet_indices: number[];
  parsed_resume?: ParsedResume | null;
  created_at: string;
}

export interface TurnEvaluation {
  score: number;
  technical_depth: string;
  missing_concepts: string[];
  difficulty_adjustment: -1 | 0 | 1;
  next_topic_hint: string;
  model_answer?: string;
}

export interface FinalScorecard {
  overall_score: number;
  category_scores: Record<string, number>;
  strengths: string[];
  weaknesses: string[];
  study_topics: string[];
}

export interface RetrievedChunkPreview {
  id: string;
  subject: string;
  topic: string;
  difficulty: number;
  distance?: number | null;
}

export interface InterviewStartResponse {
  session_id: string;
  resume_id: string;
  job_target_id: string;
  target_track: string;
  current_difficulty: number;
  current_turn: number;
  max_turns: number;
  status: string;
  opening_question: string;
  opening_message_id: string;
  retrieved_chunks: RetrievedChunkPreview[];
  created_at: string;
}

export interface InterviewMessage {
  id: string;
  role: "system" | "assistant" | "user";
  content: string;
  code_snippet?: string | null;
  code_language?: string | null;
  turn_number: number;
  difficulty_level: number;
  topic?: string | null;
  evaluation?: TurnEvaluation | null;
  model_answer?: string | null;
  created_at: string;
}

export interface InterviewSessionDetail {
  session_id: string;
  resume_id: string;
  job_target_id: string;
  job_title: string;
  target_track: string;
  status: "active" | "completed";
  current_difficulty: number;
  current_turn: number;
  max_turns: number;
  messages: InterviewMessage[];
  final_scorecard?: FinalScorecard | null;
  created_at: string;
  completed_at?: string | null;
}

export interface InterviewSessionSummary {
  session_id: string;
  resume_id: string;
  job_target_id: string;
  job_title: string;
  target_track: string;
  status: "active" | "completed";
  current_difficulty: number;
  current_turn: number;
  max_turns: number;
  overall_score?: number | null;
  created_at: string;
  completed_at?: string | null;
}

export interface QuestionReviewItem {
  turn_number: number;
  difficulty_level: number;
  topic?: string | null;
  question: string;
  user_answer: string;
  code_snippet?: string | null;
  code_language?: string | null;
  evaluation?: TurnEvaluation | null;
  model_answer: string;
}

export interface ScorecardDetailResponse {
  session_id: string;
  target_track: string;
  job_title: string;
  status: string;
  total_turns: number;
  final_scorecard: FinalScorecard;
  reviews: QuestionReviewItem[];
  created_at: string;
  completed_at?: string | null;
}

export type ResumeTemplate = "classic" | "modern" | "compact";

export interface ResumeBuilderPayload {
  full_name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  github: string;
  linkedin: string;
  portfolio: string;
  summary: string;
  skills: string[];
  experience: Array<{
    role: string;
    company: string;
    duration: string;
    highlights: string[];
  }>;
  projects: Array<{
    name: string;
    tech_stack: string[];
    summary: string;
    highlights: string[];
  }>;
  education: Array<{
    institution: string;
    degree: string;
    graduation_year: string;
    grade: string;
  }>;
  certifications: string[];
  template: ResumeTemplate;
}

export interface CodeRunResponse {
  supported: boolean;
  language: string;
  stdout: string;
  stderr: string;
  exit_code: number;
  timed_out: boolean;
  duration_ms: number;
}

export interface PracticeQuestion {
  id: string;
  category?: string;
  subject: string;
  track: string;
  difficulty: number;
  prompt: string;
  answer_summary: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface DailyActivityPoint {
  date: string;
  count: number;
  analyses: number;
  interviews: number;
}

export interface ScoreTrendPoint {
  date: string;
  label: string;
  kind: "interview" | "resume";
  score: number;
  track: string;
}

export interface TrackBreakdownItem {
  track: string;
  analyses: number;
  interviews: number;
  avg_match_score?: number | null;
  avg_interview_score?: number | null;
}

export interface AnalyticsSummary {
  total_analyses: number;
  total_sessions: number;
  completed_sessions: number;
  avg_match_score?: number | null;
  avg_interview_score?: number | null;
  best_interview_score?: number | null;
  current_streak_days: number;
  longest_streak_days: number;
  active_days_last_30: number;
  daily_activity: DailyActivityPoint[];
  score_trend: ScoreTrendPoint[];
  track_breakdown: TrackBreakdownItem[];
  category_averages: Record<string, number>;
}

export type ApplicationStage =
  | "Saved"
  | "Applied"
  | "OA"
  | "Technical"
  | "HR"
  | "Offer";

export const APPLICATION_STAGES: ApplicationStage[] = [
  "Saved",
  "Applied",
  "OA",
  "Technical",
  "HR",
  "Offer",
];

export interface JobApplication {
  id: string;
  company: string;
  role: string;
  track: string;
  stage: ApplicationStage;
  compensation?: string | null;
  location?: string | null;
  job_url?: string | null;
  deadline?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyPack {
  id: string;
  name: string;
  kind: string;
  track: string;
  rounds: string[];
  focus_topics: string[];
  duration_minutes: number;
  difficulty_label: string;
  tip: string;
}

export interface StarEvalResponse {
  overall_score: number;
  situation_score: number;
  task_score: number;
  action_score: number;
  result_score: number;
  strengths: string[];
  gaps: string[];
  improved_answer: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  target_track: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
}

export interface BackendHealth {
  status: string;
  database_connected: boolean;
  openai_configured: boolean;
  metadata?: {
    database_backend?: string;
    ai_provider?: "demo" | "openai" | "gemini" | "groq";
    demo_mode?: boolean;
    chat_model?: string;
    embedding_model?: string;
    max_turns?: number;
  };
}

export type SSEEventCallbacks = {
  onEvaluation?: (data: {
    turn_number: number;
    evaluation: TurnEvaluation;
    previous_difficulty: number;
    current_difficulty: number;
    current_turn: number;
    max_turns: number;
    is_final_turn: boolean;
  }) => void;
  onMeta?: (data: {
    turn_number: number;
    difficulty_level: number;
    topic: string;
  }) => void;
  onToken?: (token: string) => void;
  onScorecard?: (data: {
    session_id: string;
    scorecard: FinalScorecard;
  }) => void;
  onDone?: (data: {
    status: "active" | "completed";
    message_id?: string;
    current_difficulty: number;
    current_turn: number;
    max_turns: number;
    topic?: string;
  }) => void;
  onError?: (message: string) => void;
};
