export const API_URL =
  (import.meta as any).env?.VITE_API_URL || "http://localhost:8000";

export const WS_URL = API_URL.replace(/^http/, "ws");
