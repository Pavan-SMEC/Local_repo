from __future__ import annotations

import asyncio
import json
import time
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .models import AttentionSample
from .sessions import Session, manager

router = APIRouter()


async def _safe_send(ws: WebSocket, payload: dict[str, Any]) -> bool:
    try:
        await ws.send_text(json.dumps(payload))
        return True
    except Exception:
        return False


async def broadcast_to_host(session: Session, payload: dict[str, Any]) -> None:
    dead = []
    for ws in list(session.host_sockets):
        ok = await _safe_send(ws, payload)
        if not ok:
            dead.append(ws)
    for ws in dead:
        session.host_sockets.discard(ws)


async def broadcast_to_participants(session: Session, payload: dict[str, Any]) -> None:
    for sockets in list(session.participant_sockets.values()):
        dead = []
        for ws in list(sockets):
            ok = await _safe_send(ws, payload)
            if not ok:
                dead.append(ws)
        for ws in dead:
            sockets.discard(ws)


def _participants_snapshot(session: Session) -> list[dict[str, Any]]:
    return [
        {
            "id": p.id,
            "name": p.name,
            "score": round(p.last_score, 1),
            "state": p.last_state,
            "connected": p.connected,
            "samples": [s.model_dump() for s in p.samples[-30:]],
        }
        for p in session.participants.values()
    ]


def _aggregate(session: Session) -> dict[str, Any]:
    scores = [
        p.last_score for p in session.participants.values() if p.connected
    ]
    avg = sum(scores) / len(scores) if scores else 0.0
    return {
        "avg": round(avg, 1),
        "connected": sum(1 for p in session.participants.values() if p.connected),
        "total": len(session.participants),
    }


@router.websocket("/ws/host/{room}")
async def host_ws(websocket: WebSocket, room: str, token: str = ""):
    await websocket.accept()
    session = manager.get(room)
    if session is None or session.host_token != token:
        await websocket.send_text(json.dumps({"type": "error", "message": "unauthorized"}))
        await websocket.close()
        return
    session.host_sockets.add(websocket)
    # Initial snapshot
    await _safe_send(
        websocket,
        {
            "type": "snapshot",
            "started": session.started,
            "ended": session.ended,
            "started_at": session.started_at,
            "title": session.title,
            "participants": _participants_snapshot(session),
            "aggregate": _aggregate(session),
        },
    )
    try:
        while True:
            # Host doesn't need to send anything, but keep socket open
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        session.host_sockets.discard(websocket)


@router.websocket("/ws/participant/{room}/{participant_id}")
async def participant_ws(
    websocket: WebSocket, room: str, participant_id: str, token: str = ""
):
    await websocket.accept()
    session = manager.get(room)
    if session is None:
        await _safe_send(websocket, {"type": "error", "message": "no_session"})
        await websocket.close()
        return
    p = session.participants.get(participant_id)
    if p is None or p.token != token:
        await _safe_send(websocket, {"type": "error", "message": "unauthorized"})
        await websocket.close()
        return
    if session.ended:
        await _safe_send(websocket, {"type": "ended"})
        await websocket.close()
        return

    sockets = session.participant_sockets.setdefault(participant_id, set())
    sockets.add(websocket)
    p.connected = True
    p.last_seen = time.time()

    await _safe_send(
        websocket,
        {
            "type": "hello",
            "started": session.started,
            "title": session.title,
            "participant_id": p.id,
            "name": p.name,
        },
    )
    # Notify host of join
    await broadcast_to_host(
        session,
        {
            "type": "participant_joined",
            "participant": {"id": p.id, "name": p.name, "connected": True},
            "aggregate": _aggregate(session),
        },
    )

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            mtype = msg.get("type")
            if mtype == "sample":
                if not session.started or session.ended:
                    continue
                t = float(msg.get("t", 0.0))
                score = float(msg.get("score", 0.0))
                score = max(0.0, min(100.0, score))
                state = msg.get("state", "engaged")
                if state not in ("engaged", "distracted", "away"):
                    state = "engaged"
                sample = AttentionSample(t=t, score=score, state=state)
                p.samples.append(sample)
                p.last_score = score
                p.last_state = state
                p.last_seen = time.time()
                # Stream to host (compact)
                await broadcast_to_host(
                    session,
                    {
                        "type": "sample",
                        "participant_id": p.id,
                        "name": p.name,
                        "t": t,
                        "score": round(score, 1),
                        "state": state,
                        "aggregate": _aggregate(session),
                    },
                )
            elif mtype == "ping":
                await _safe_send(websocket, {"type": "pong"})
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        sockets.discard(websocket)
        if not sockets:
            p.connected = False
            await broadcast_to_host(
                session,
                {
                    "type": "participant_left",
                    "participant_id": p.id,
                    "aggregate": _aggregate(session),
                },
            )


async def notify_session_started(session: Session) -> None:
    payload = {"type": "started", "started_at": session.started_at}
    await broadcast_to_participants(session, payload)
    await broadcast_to_host(session, payload)


async def notify_session_ended(session: Session) -> None:
    payload = {"type": "ended", "ended_at": session.ended_at}
    await broadcast_to_participants(session, payload)
    await broadcast_to_host(session, payload)
