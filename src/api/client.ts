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
export type SwipeStatus = "RECORDED" | "IGNORED";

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

export function clearSessionId() {
  inMemorySessionId = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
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
  if (res.status === 204 || res.status === 404 || res.status === 410) {
    throw new NoMoreTeachersError();
  }
  if (!res.ok) throw new Error(`GET /api/teachers/next failed: ${res.status}`);
  const json = (await res.json()) as NextTeacherResponse;
  if (json?.sessionId) setStoredSessionId(json.sessionId);
  if (!json?.teacher || typeof json.teacher.id !== "number") {
    throw new NoMoreTeachersError();
  }
  return json.teacher;
}

class NoMoreTeachersError extends Error {
  code = "NO_MORE_TEACHERS" as const;
  constructor() {
    super("NO_MORE_TEACHERS");
  }
}

export function isNoMoreTeachersError(err: unknown): boolean {
  return (
    err instanceof NoMoreTeachersError ||
    (typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === "NO_MORE_TEACHERS")
  );
}

export async function postSwipe(teacherId: number, value: SwipeValue): Promise<SwipeStatus | null> {
  // Fire-and-forget. UI must NOT wait for this response.
  try {
    const res = await apiFetch("/api/swipes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ teacherId, value })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { status?: SwipeStatus };
    return json?.status === "RECORDED" || json?.status === "IGNORED" ? json.status : null;
  } catch {
    return null;
  }
}


