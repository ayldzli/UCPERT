"""Calendar subscription links (beyond the SRS): a plan's secret iCalendar feed for calendar apps."""

import re
from datetime import date

from fastapi import APIRouter, Depends, Response
from pydantic import Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_student
from app.params import InputModel, PathId
from app.services import calendar_feed_service as feeds

# Owner endpoints live under the plan; the feed itself is public and keyed by its token only.
router = APIRouter(tags=["calendar"])


class FeedIn(InputModel):
    start: date | None = None  # first day of classes; default: next Monday
    weeks: int = Field(default=feeds.DEFAULT_WEEKS, ge=1, le=30)


@router.get("/plans/{plan_id}/calendar-feed")
def feed_status(plan_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    """Whether the plan has a subscription link. The link itself is only shown when it is made."""
    return feeds.get_status(db, user, plan_id)


@router.post("/plans/{plan_id}/calendar-feed", status_code=201)
def make_feed(
    plan_id: PathId, body: FeedIn | None = None, db: Session = Depends(get_db), user=Depends(current_student)
):
    """Make (or replace) the plan's subscription link; the old link stops working."""
    body = body or FeedIn()
    return feeds.create(db, user, plan_id, body.start, body.weeks)


@router.delete("/plans/{plan_id}/calendar-feed", status_code=204)
def remove_feed(plan_id: PathId, db: Session = Depends(get_db), user=Depends(current_student)):
    feeds.delete(db, user, plan_id)
    return Response(status_code=204)


TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{20,100}$")


@router.get("/calendar/{token}.ics", include_in_schema=False)
def feed(token: str, db: Session = Depends(get_db)):
    """The feed calendar apps fetch, without logging in. 404 for unknown, replaced or removed links."""
    if not TOKEN_RE.match(token):
        return Response(status_code=404)
    body, semester = feeds.feed_body(db, token)
    slug = re.sub(r"[^A-Za-z0-9]+", "-", semester).strip("-").lower() or "plan"
    return Response(
        content=body,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": f'inline; filename="ucpert-{slug}.ics"',
            "Cache-Control": "private, max-age=300",
            "X-Robots-Tag": "noindex",
        },
    )
