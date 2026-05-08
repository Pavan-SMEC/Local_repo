import { WS_URL } from "../config";

type Handler = (msg: any) => void;

export class WSClient {
  private ws: WebSocket | null = null;
  private url: string;
  private handlers = new Set<Handler>();
  private closed = false;
  private retry = 0;

  constructor(path: string) {
    this.url = `${WS_URL}${path}`;
  }

  connect() {
    if (this.closed) return;
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        this.handlers.forEach((h) => h(data));
      } catch {
        // ignore
      }
    };
    ws.onopen = () => {
      this.retry = 0;
    };
    ws.onclose = () => {
      this.ws = null;
      if (!this.closed) {
        const delay = Math.min(8000, 500 * Math.pow(2, this.retry++));
        setTimeout(() => this.connect(), delay);
      }
    };
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  }

  on(h: Handler) {
    this.handlers.add(h);
    return () => this.handlers.delete(h);
  }

  send(payload: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  close() {
    this.closed = true;
    this.ws?.close();
  }
}
