from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field


class CreateSessionRequest(BaseModel):
    host_name: str = Field(default="Host", max_length=60)
    title: Optional[str] = Field(default=None, max_length=120)


class CreateSessionResponse(BaseModel):
    room_code: str
    host_token: str
    host_id: str


class JoinSessionRequest(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class JoinSessionResponse(BaseModel):
    participant_id: str
    participant_token: str
    room_code: str
    started: bool
    title: Optional[str] = None


class StartSessionRequest(BaseModel):
    host_token: str


class EndSessionRequest(BaseModel):
    host_token: str


class AttentionSample(BaseModel):
    t: float  # seconds since session start
    score: float  # 0..100
    state: Literal["engaged", "distracted", "away"] = "engaged"


class ParticipantReport(BaseModel):
    participant_id: str
    name: str
    avg_score: float
    attentive_pct: float  # % of samples with score >= 60
    distraction_events: int
    samples: list[AttentionSample]


class Insight(BaseModel):
    kind: Literal["dip", "peak", "summary"]
    message: str
    t: Optional[float] = None


class SessionReport(BaseModel):
    room_code: str
    title: Optional[str]
    started_at: float
    ended_at: float
    duration_sec: float
    participant_count: int
    overall_avg: float
    overall_label: str
    aggregate_timeline: list[AttentionSample]
    participants: list[ParticipantReport]
    insights: list[Insight]
