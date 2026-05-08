from __future__ import annotations

import csv
import io
from typing import Iterable

from .models import (
    AttentionSample,
    Insight,
    ParticipantReport,
    SessionReport,
)
from .sessions import Session


def _label(score: float) -> str:
    if score >= 80:
        return "Highly engaged session"
    if score >= 65:
        return "Engaged session"
    if score >= 45:
        return "Mixed engagement"
    return "Low engagement"


def _state_for(score: float) -> str:
    if score >= 60:
        return "engaged"
    if score >= 30:
        return "distracted"
    return "away"


def build_aggregate_timeline(
    session: Session, bin_seconds: float = 5.0
) -> list[AttentionSample]:
    if not session.started_at or not session.ended_at:
        return []
    duration = max(0.0, session.ended_at - session.started_at)
    if duration <= 0:
        return []
    n_bins = max(1, int(duration // bin_seconds) + 1)
    sums = [0.0] * n_bins
    counts = [0] * n_bins
    for p in session.participants.values():
        for s in p.samples:
            if s.t < 0 or s.t > duration + bin_seconds:
                continue
            b = min(n_bins - 1, int(s.t // bin_seconds))
            sums[b] += s.score
            counts[b] += 1
    out: list[AttentionSample] = []
    for i in range(n_bins):
        avg = sums[i] / counts[i] if counts[i] else 0.0
        out.append(
            AttentionSample(
                t=i * bin_seconds,
                score=round(avg, 2),
                state=_state_for(avg),  # type: ignore[arg-type]
            )
        )
    return out


def _participant_report(p, duration: float) -> ParticipantReport:
    samples = p.samples
    if samples:
        avg = sum(s.score for s in samples) / len(samples)
        attentive = sum(1 for s in samples if s.score >= 60) / len(samples) * 100.0
    else:
        avg = 0.0
        attentive = 0.0
    # Count distraction events: transitions into low (<40) score lasting >=2 samples
    events = 0
    streak_low = 0
    for s in samples:
        if s.score < 40:
            streak_low += 1
            if streak_low == 2:
                events += 1
        else:
            streak_low = 0
    return ParticipantReport(
        participant_id=p.id,
        name=p.name,
        avg_score=round(avg, 2),
        attentive_pct=round(attentive, 2),
        distraction_events=events,
        samples=samples,
    )


def _insights(
    overall: float, timeline: list[AttentionSample], duration: float
) -> list[Insight]:
    out: list[Insight] = []
    out.append(Insight(kind="summary", message=_label(overall)))
    if not timeline:
        return out
    # Find biggest dip vs running mean
    avg = sum(s.score for s in timeline) / len(timeline)
    worst = min(timeline, key=lambda s: s.score)
    if avg - worst.score > 15:
        mins = int(worst.t // 60)
        secs = int(worst.t % 60)
        out.append(
            Insight(
                kind="dip",
                t=worst.t,
                message=(
                    f"Engagement dipped to {worst.score:.0f}% around "
                    f"{mins:02d}:{secs:02d} — consider revisiting that segment."
                ),
            )
        )
    best = max(timeline, key=lambda s: s.score)
    if best.score - avg > 10:
        mins = int(best.t // 60)
        secs = int(best.t % 60)
        out.append(
            Insight(
                kind="peak",
                t=best.t,
                message=(
                    f"Peak attention {best.score:.0f}% at {mins:02d}:{secs:02d} — "
                    f"this part resonated."
                ),
            )
        )
    return out


def build_report(session: Session) -> SessionReport:
    started = session.started_at or session.created_at
    ended = session.ended_at or started
    duration = max(0.0, ended - started)
    timeline = build_aggregate_timeline(session)
    participants = [
        _participant_report(p, duration) for p in session.participants.values()
    ]
    if participants:
        overall = sum(p.avg_score for p in participants) / len(participants)
    else:
        overall = 0.0
    return SessionReport(
        room_code=session.room_code,
        title=session.title,
        started_at=started,
        ended_at=ended,
        duration_sec=duration,
        participant_count=len(participants),
        overall_avg=round(overall, 2),
        overall_label=_label(overall),
        aggregate_timeline=timeline,
        participants=participants,
        insights=_insights(overall, timeline, duration),
    )


def report_to_csv(report: SessionReport) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["# Session", report.room_code, report.title or ""])
    w.writerow(["# Duration (s)", f"{report.duration_sec:.1f}"])
    w.writerow(["# Overall avg", report.overall_avg, report.overall_label])
    w.writerow([])
    w.writerow(
        ["participant_id", "name", "avg_score", "attentive_pct", "distraction_events"]
    )
    for p in report.participants:
        w.writerow(
            [p.participant_id, p.name, p.avg_score, p.attentive_pct, p.distraction_events]
        )
    w.writerow([])
    w.writerow(["# Aggregate timeline (t_seconds, score)"])
    for s in report.aggregate_timeline:
        w.writerow([f"{s.t:.1f}", s.score])
    w.writerow([])
    w.writerow(["# Per-participant samples"])
    w.writerow(["participant_id", "name", "t_seconds", "score", "state"])
    for p in report.participants:
        for s in p.samples:
            w.writerow([p.participant_id, p.name, f"{s.t:.2f}", s.score, s.state])
    return buf.getvalue()
