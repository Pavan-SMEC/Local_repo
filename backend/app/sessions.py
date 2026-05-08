from __future__ import annotations

import asyncio
import secrets
import string
import time
from dataclasses import dataclass, field
from typing import Optional

from .models import AttentionSample


def _gen_room_code() -> str:
    # 6 chars, no ambiguous (0/O/1/I)
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(6))


def _gen_token() -> str:
    return secrets.token_urlsafe(24)


@dataclass
class Participant:
    id: str
    name: str
    token: str
    joined_at: float
    samples: list[AttentionSample] = field(default_factory=list)
    last_score: float = 0.0
    last_state: str = "away"
    connected: bool = False
    last_seen: float = 0.0


@dataclass
class Session:
    room_code: str
    host_id: str
    host_token: str
    host_name: str
    title: Optional[str]
    created_at: float
    started_at: Optional[float] = None
    ended_at: Optional[float] = None
    participants: dict[str, Participant] = field(default_factory=dict)
    # WebSocket connections (host + participants)
    host_sockets: set = field(default_factory=set)
    participant_sockets: dict[str, set] = field(default_factory=dict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def started(self) -> bool:
        return self.started_at is not None and self.ended_at is None

    @property
    def ended(self) -> bool:
        return self.ended_at is not None


class SessionManager:
    def __init__(self) -> None:
        self._sessions: dict[str, Session] = {}
        self._lock = asyncio.Lock()

    async def create_session(self, host_name: str, title: Optional[str]) -> Session:
        async with self._lock:
            for _ in range(10):
                code = _gen_room_code()
                if code not in self._sessions:
                    break
            else:
                raise RuntimeError("Could not generate unique room code")
            host_id = secrets.token_urlsafe(8)
            session = Session(
                room_code=code,
                host_id=host_id,
                host_token=_gen_token(),
                host_name=host_name,
                title=title,
                created_at=time.time(),
            )
            self._sessions[code] = session
            return session

    def get(self, room_code: str) -> Optional[Session]:
        return self._sessions.get(room_code.upper())

    def require(self, room_code: str) -> Session:
        s = self.get(room_code)
        if s is None:
            raise KeyError(room_code)
        return s

    async def add_participant(self, room_code: str, name: str) -> Participant:
        s = self.require(room_code)
        async with s.lock:
            if s.ended:
                raise RuntimeError("Session has ended")
            pid = secrets.token_urlsafe(8)
            p = Participant(
                id=pid,
                name=name.strip()[:60] or "Guest",
                token=_gen_token(),
                joined_at=time.time(),
            )
            s.participants[pid] = p
            return p

    async def start(self, room_code: str, host_token: str) -> Session:
        s = self.require(room_code)
        if s.host_token != host_token:
            raise PermissionError("Bad host token")
        async with s.lock:
            if s.started_at is None:
                s.started_at = time.time()
        return s

    async def end(self, room_code: str, host_token: str) -> Session:
        s = self.require(room_code)
        if s.host_token != host_token:
            raise PermissionError("Bad host token")
        async with s.lock:
            if s.ended_at is None:
                s.ended_at = time.time()
                if s.started_at is None:
                    s.started_at = s.ended_at
        return s


manager = SessionManager()
