// Simple typed localStorage helpers for host/participant tokens.
const KEY_HOST = "focal.host";
const KEY_PART = "focal.part";

export interface HostCreds {
  room: string;
  host_token: string;
  host_id: string;
  host_name: string;
  title?: string | null;
}

export interface ParticipantCreds {
  room: string;
  participant_id: string;
  participant_token: string;
  name: string;
}

export const hostStore = {
  save(c: HostCreds) {
    const all = hostStore.all();
    all[c.room] = c;
    localStorage.setItem(KEY_HOST, JSON.stringify(all));
  },
  get(room: string): HostCreds | null {
    return hostStore.all()[room] || null;
  },
  all(): Record<string, HostCreds> {
    try {
      return JSON.parse(localStorage.getItem(KEY_HOST) || "{}");
    } catch {
      return {};
    }
  },
};

export const partStore = {
  save(c: ParticipantCreds) {
    const all = partStore.all();
    all[c.room] = c;
    localStorage.setItem(KEY_PART, JSON.stringify(all));
  },
  get(room: string): ParticipantCreds | null {
    return partStore.all()[room] || null;
  },
  all(): Record<string, ParticipantCreds> {
    try {
      return JSON.parse(localStorage.getItem(KEY_PART) || "{}");
    } catch {
      return {};
    }
  },
};
