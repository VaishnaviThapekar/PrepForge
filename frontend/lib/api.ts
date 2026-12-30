import type {
  AnalyticsSummary,
  ApplicationStage,
  AuthResponse,
  BackendHealth,
  CodeRunResponse,
  CompanyPack,
  GapAnalysisResult,
  InterviewSessionDetail,
  InterviewSessionSummary,
  InterviewStartResponse,
  JobApplication,
  PracticeQuestion,
  ResumeAnalysisSummary,
  ResumeBuilderPayload,
  ScorecardDetailResponse,
  SSEEventCallbacks,
  StarEvalResponse,
  UserProfile,
} from "./types";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

async function parseErrorResponse(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { detail?: string; message?: string };
    return payload.detail || payload.message || `Request failed (${response.status})`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}

export async function analyzeResume(params: {
  file: File;
  jobDescription: string;
  targetTrack: string;
  jobTitle?: string;
  company?: string;
}): Promise<GapAnalysisResult> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("job_description", params.jobDescription);
  formData.append("target_track", params.targetTrack);
  if (params.jobTitle?.trim()) formData.append("job_title", params.jobTitle.trim());
  if (params.company?.trim()) formData.append("company", params.company.trim());

  const response = await fetch(`${API_BASE_URL}/api/resume/analyze`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }
  return (await response.json()) as GapAnalysisResult;
}

export async function analyzeSampleResume(params: {
  targetTrack: string;
  jobDescription?: string;
}): Promise<GapAnalysisResult> {
  const formData = new FormData();
  formData.append("target_track", params.targetTrack);
  if (params.jobDescription?.trim()) {
    formData.append("job_description", params.jobDescription.trim());
  }

  const response = await fetch(`${API_BASE_URL}/api/resume/analyze-demo`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }
  return (await response.json()) as GapAnalysisResult;
}

export async function listResumeAnalyses(
  limit = 15
): Promise<ResumeAnalysisSummary[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/resume/analyses?limit=${limit}`,
    { cache: "no-store" }
  );
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as ResumeAnalysisSummary[];
}

export async function getResumeAnalysis(
  analysisId: string
): Promise<ResumeAnalysisSummary> {
  const response = await fetch(
    `${API_BASE_URL}/api/resume/analyses/${analysisId}`,
    { cache: "no-store" }
  );
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as ResumeAnalysisSummary;
}

export async function exportResumePdf(
  payload: ResumeBuilderPayload
): Promise<Blob> {
  const response = await fetch(`${API_BASE_URL}/api/resume/export-pdf`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return await response.blob();
}

export async function updateAcceptedBullets(
  analysisId: string,
  acceptedBulletIndices: number[]
): Promise<ResumeAnalysisSummary> {
  const response = await fetch(
    `${API_BASE_URL}/api/resume/analyses/${analysisId}/bullets`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accepted_bullet_indices: acceptedBulletIndices }),
    }
  );
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as ResumeAnalysisSummary;
}

export async function startInterview(params: {
  resumeId: string;
  jobTargetId: string;
  initialDifficulty?: number;
}): Promise<InterviewStartResponse> {
  const response = await fetch(`${API_BASE_URL}/api/interview/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      resume_id: params.resumeId,
      job_target_id: params.jobTargetId,
      initial_difficulty: params.initialDifficulty,
    }),
  });
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as InterviewStartResponse;
}

export async function listInterviewSessions(
  limit = 15
): Promise<InterviewSessionSummary[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/interview/sessions?limit=${limit}`,
    { cache: "no-store" }
  );
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as InterviewSessionSummary[];
}

export async function getInterviewSession(
  sessionId: string
): Promise<InterviewSessionDetail> {
  const response = await fetch(`${API_BASE_URL}/api/interview/${sessionId}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as InterviewSessionDetail;
}

export async function getScorecard(
  sessionId: string
): Promise<ScorecardDetailResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/interview/${sessionId}/scorecard`,
    { cache: "no-store" }
  );
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as ScorecardDetailResponse;
}

/**
 * Consume FastAPI text/event-stream endpoint using fetch + ReadableStream.
 * Dispatches structured SSE frames (evaluation, meta, token, scorecard, done, error).
 */
export async function streamInterviewTurn(
  sessionId: string,
  payload: {
    answer: string;
    codeSnippet?: string;
    codeLanguage?: string;
  },
  callbacks: SSEEventCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/interview/${sessionId}/turn`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        answer: payload.answer,
        code_snippet: payload.codeSnippet?.trim() ? payload.codeSnippet : null,
        code_language: payload.codeLanguage || "python",
      }),
      signal,
    }
  );

  if (!response.ok || !response.body) {
    throw new Error(await parseErrorResponse(response));
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const dispatchFrame = (rawFrame: string) => {
    const trimmed = rawFrame.trim();
    if (!trimmed) return;

    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    switch (eventName) {
      case "evaluation":
        callbacks.onEvaluation?.(parsed as never);
        break;
      case "meta":
        callbacks.onMeta?.(parsed as never);
        break;
      case "token":
        if (typeof parsed.token === "string") {
          callbacks.onToken?.(parsed.token);
        }
        break;
      case "scorecard":
        callbacks.onScorecard?.(parsed as never);
        break;
      case "done":
        callbacks.onDone?.(parsed as never);
        break;
      case "error":
        callbacks.onError?.(
          typeof parsed.message === "string"
            ? parsed.message
            : "Stream encountered an error."
        );
        break;
      default:
        break;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    // SSE frames are separated by double newline
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      dispatchFrame(frame);
    }
  }

  if (buffer.trim()) {
    dispatchFrame(buffer);
  }
}

export async function runSandboxCode(params: {
  language:
    | "python"
    | "javascript"
    | "cpp"
    | "c"
    | "java"
    | "sql"
    | "bash"
    | "r"
    | "plaintext";
  code: string;
}): Promise<CodeRunResponse> {
  const response = await fetch(`${API_BASE_URL}/api/code/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as CodeRunResponse;
}

export async function getPracticeQuestions(params?: {
  category?: string;
  track?: string;
  subject?: string;
}): Promise<PracticeQuestion[]> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== "All") {
    qs.set("category", params.category);
  }
  if (params?.track && params.track !== "All") qs.set("track", params.track);
  if (params?.subject && params.subject !== "All") {
    qs.set("subject", params.subject);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const response = await fetch(`${API_BASE_URL}/api/practice/questions${suffix}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as PracticeQuestion[];
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const response = await fetch(`${API_BASE_URL}/api/analytics/summary`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return (await response.json()) as AnalyticsSummary;
}

export async function listJobApplications(): Promise<JobApplication[]> {
  const res = await fetch(`${API_BASE_URL}/api/tracker/applications`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as JobApplication[];
}

export async function createJobApplication(payload: {
  company: string;
  role: string;
  track: string;
  stage?: ApplicationStage;
  compensation?: string;
  location?: string;
  job_url?: string;
  deadline?: string;
  notes?: string;
}): Promise<JobApplication> {
  const res = await fetch(`${API_BASE_URL}/api/tracker/applications`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as JobApplication;
}

export async function updateJobApplication(
  id: string,
  payload: Partial<JobApplication>
): Promise<JobApplication> {
  const res = await fetch(`${API_BASE_URL}/api/tracker/applications/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as JobApplication;
}

export async function deleteJobApplication(id: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/tracker/applications/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
}

export async function listCompanyPacks(): Promise<CompanyPack[]> {
  const res = await fetch(`${API_BASE_URL}/api/practice-extras/packs`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as CompanyPack[];
}

export async function listAptitudeQuestions(category?: string): Promise<PracticeQuestion[]> {
  const qs = category && category !== "All" ? `?category=${encodeURIComponent(category)}` : "";
  const res = await fetch(`${API_BASE_URL}/api/practice-extras/aptitude${qs}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as PracticeQuestion[];
}

export async function generateCustomQuiz(payload: {
  topic: string;
  source_text: string;
  count?: number;
}): Promise<PracticeQuestion[]> {
  const res = await fetch(`${API_BASE_URL}/api/practice-extras/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as PracticeQuestion[];
}

export async function evaluateStarAnswer(payload: {
  prompt: string;
  answer: string;
  target_role?: string;
}): Promise<StarEvalResponse> {
  const res = await fetch(`${API_BASE_URL}/api/star/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as StarEvalResponse;
}

export async function registerUser(payload: {
  full_name: string;
  email: string;
  password: string;
  target_track: string;
}): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as AuthResponse;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as AuthResponse;
}

export async function fetchCurrentUser(token: string): Promise<UserProfile> {
  const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return (await res.json()) as UserProfile;
}

export async function checkBackendHealth(): Promise<BackendHealth | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/health`, { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as BackendHealth;
  } catch {
    return null;
  }
}
