from __future__ import annotations

from fastapi import FastAPI, HTTPException, Header, Response
from fastapi.middleware.cors import CORSMiddleware

from .models import (
    CreateSessionRequest,
    CreateSessionResponse,
    EndSessionRequest,
    JoinSessionRequest,
    JoinSessionResponse,
    SessionReport,
    StartSessionRequest,
)
from .reports import build_report, report_to_csv
from .sessions import manager
from .ws import notify_session_ended, notify_session_started, router as ws_router

app = FastAPI(title="Attention Tracker", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ws_router)


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/sessions", response_model=CreateSessionResponse)
async def create_session(req: CreateSessionRequest) -> CreateSessionResponse:
    s = await manager.create_session(req.host_name, req.title)
    return CreateSessionResponse(
        room_code=s.room_code, host_token=s.host_token, host_id=s.host_id
    )


@app.get("/api/sessions/{room}")
async def get_session(room: str) -> dict:
    s = manager.get(room)
    if not s:
        raise HTTPException(404, "Session not found")
    return {
        "room_code": s.room_code,
        "title": s.title,
        "started": s.started,
        "ended": s.ended,
        "host_name": s.host_name,
        "participant_count": len(s.participants),
    }


@app.post("/api/sessions/{room}/join", response_model=JoinSessionResponse)
async def join_session(room: str, req: JoinSessionRequest) -> JoinSessionResponse:
    s = manager.get(room)
    if not s:
        raise HTTPException(404, "Session not found")
    if s.ended:
        raise HTTPException(410, "Session has ended")
    p = await manager.add_participant(room, req.name)
    return JoinSessionResponse(
        participant_id=p.id,
        participant_token=p.token,
        room_code=s.room_code,
        started=s.started,
        title=s.title,
    )


@app.post("/api/sessions/{room}/start")
async def start_session(room: str, req: StartSessionRequest) -> dict:
    try:
        s = await manager.start(room, req.host_token)
    except KeyError:
        raise HTTPException(404, "Session not found")
    except PermissionError:
        raise HTTPException(403, "Bad host token")
    await notify_session_started(s)
    return {"started_at": s.started_at}


@app.post("/api/sessions/{room}/end")
async def end_session(room: str, req: EndSessionRequest) -> dict:
    try:
        s = await manager.end(room, req.host_token)
    except KeyError:
        raise HTTPException(404, "Session not found")
    except PermissionError:
        raise HTTPException(403, "Bad host token")
    await notify_session_ended(s)
    return {"ended_at": s.ended_at}


def _check_host(room: str, token: str | None):
    s = manager.get(room)
    if not s:
        raise HTTPException(404, "Session not found")
    if not token or token != s.host_token:
        raise HTTPException(403, "Host token required")
    return s


@app.get("/api/sessions/{room}/report", response_model=SessionReport)
async def get_report(
    room: str, x_host_token: str | None = Header(default=None, alias="X-Host-Token")
) -> SessionReport:
    s = _check_host(room, x_host_token)
    if not s.ended:
        raise HTTPException(409, "Session not ended yet")
    return build_report(s)


@app.get("/api/sessions/{room}/report.csv")
async def get_report_csv(
    room: str, x_host_token: str | None = Header(default=None, alias="X-Host-Token")
) -> Response:
    s = _check_host(room, x_host_token)
    if not s.ended:
        raise HTTPException(409, "Session not ended yet")
    csv_text = report_to_csv(build_report(s))
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename=session-{s.room_code}.csv"
        },
    )
