export type TargetTrack =
  | "Off-Campus SDE-1"
  | "BARC/ISRO CS"
  | "Backend Engineer";

export const TARGET_TRACKS: {
  value: TargetTrack;
  label: string;
  subtitle: string;
}[] = [
  {
    value: "Off-Campus SDE-1",
    label: "Off-Campus SDE-1",
    subtitle: "DSA, APIs, project ownership & clean coding",
  },
  {
    value: "BARC/ISRO CS",
    label: "BARC/ISRO CS",
    subtitle: "OS, DBMS, CN, COA, compilers & algorithms",
  },
  {
    value: "Backend Engineer",
    label: "Backend Engineer",
    subtitle: "PostgreSQL, async systems, caching & scale",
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
