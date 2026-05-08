import { API_URL } from "../config";

export interface CreateSessionResponse {
  room_code: string;
  host_token: string;
  host_id: string;
}

export interface JoinSessionResponse {
  participant_id: string;
  participant_token: string;
  room_code: string;
  started: boolean;
  title?: string | null;
}

export interface AttentionSample {
  t: number;
  score: number;
  state: "engaged" | "distracted" | "away";
}

export interface ParticipantReport {
  participant_id: string;
  name: string;
  avg_score: number;
  attentive_pct: number;
  distraction_events: number;
  samples: AttentionSample[];
}

export interface SessionReport {
  room_code: string;
  title: string | null;
  started_at: number;
  ended_at: number;
  duration_sec: number;
  participant_count: number;
  overall_avg: number;
  overall_label: string;
  aggregate_timeline: AttentionSample[];
  participants: ParticipantReport[];
  insights: { kind: string; message: string; t?: number | null }[];
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

export const api = {
  createSession: (host_name: string, title?: string) =>
    jsonFetch<CreateSessionResponse>(`${API_URL}/api/sessions`, {
      method: "POST",
      body: JSON.stringify({ host_name, title }),
    }),
  getSession: (room: string) =>
    jsonFetch<{
      room_code: string;
      title: string | null;
      started: boolean;
      ended: boolean;
      host_name: string;
      participant_count: number;
    }>(`${API_URL}/api/sessions/${room}`),
  joinSession: (room: string, name: string) =>
    jsonFetch<JoinSessionResponse>(`${API_URL}/api/sessions/${room}/join`, {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  startSession: (room: string, host_token: string) =>
    jsonFetch<{ started_at: number }>(`${API_URL}/api/sessions/${room}/start`, {
      method: "POST",
      body: JSON.stringify({ host_token }),
    }),
  endSession: (room: string, host_token: string) =>
    jsonFetch<{ ended_at: number }>(`${API_URL}/api/sessions/${room}/end`, {
      method: "POST",
      body: JSON.stringify({ host_token }),
    }),
  getReport: (room: string, host_token: string) =>
    jsonFetch<SessionReport>(`${API_URL}/api/sessions/${room}/report`, {
      headers: { "X-Host-Token": host_token },
    }),
  reportCsvUrl: (room: string) =>
    `${API_URL}/api/sessions/${room}/report.csv`,
  downloadCsv: async (room: string, host_token: string) => {
    const res = await fetch(`${API_URL}/api/sessions/${room}/report.csv`, {
      headers: { "X-Host-Token": host_token },
    });
    if (!res.ok) throw new Error(await res.text());
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `session-${room}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
