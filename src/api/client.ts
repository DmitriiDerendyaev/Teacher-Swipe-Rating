export type Teacher = {
  id: number;
  fullName: string;
  department: string;
  photoUrl: string;
};

export type NextTeacherResponse = {
  sessionId: string;
  teacher: Teacher;
};

export type SwipeValue = "LIKE" | "DISLIKE";

const STORAGE_KEY = "tsr.sessionId";
let inMemorySessionId: string | null = null;

function getStoredSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredSessionId(id: string) {
  inMemorySessionId = id;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // fallback: in-memory only
  }
}

export function getSessionId(): string | null {
  return getStoredSessionId() ?? inMemorySessionId;
}

function apiBaseUrl(): string {
  const env = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
  const trimmed = env.trim();
  return trimmed.length > 0 ? trimmed : "http://localhost:8080";
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const url = `${apiBaseUrl()}${path}`;
  const headers = new Headers(init?.headers ?? {});

  const sid = getSessionId();
  if (sid) headers.set("X-Session-Id", sid);

  return fetch(url, {
    ...init,
    headers
  });
}

export async function fetchNextTeacher(): Promise<Teacher> {
  const res = await apiFetch("/api/teachers/next", { method: "GET" });
  if (!res.ok) throw new Error(`GET /api/teachers/next failed: ${res.status}`);
  const json = (await res.json()) as NextTeacherResponse;
  if (json?.sessionId) setStoredSessionId(json.sessionId);
  return json.teacher;
}

export function postSwipe(teacherId: number, value: SwipeValue): void {
  // Fire-and-forget. UI must NOT wait for this response.
  void apiFetch("/api/swipes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ teacherId, value })
  }).catch(() => {
    // silent
  });
}


