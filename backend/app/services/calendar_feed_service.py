"""Calendar subscription links (beyond the SRS).

A student makes a secret link for a plan and adds it once in Google Calendar ("From URL"), Apple Calendar or Outlook.
The calendar app then fetches GET /calendar/{token}.ics on its own schedule (Google: about every 12–24 hours), so
plan changes appear without exporting again. Anyone with the link can see the plan's class times – nothing else – so
it can be replaced (the old link stops working) or removed at any time.
"""

import logging
import secrets
from datetime import date, timedelta
from urllib.parse import quote, urlsplit

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models
from app.config import PUBLIC_API_URL
from app.models import utcnow
from app.services import conflict_engine as ce
from app.services import plan_service as ps
from app.services.auth_service import token_digest
from app.services.calendar_export import build_ics
from app.services.errors import NotFound, ServiceUnavailable

log = logging.getLogger("ucpert.calendar")

DEFAULT_WEEKS = 14
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "0.0.0.0"}  # noqa: S104 – names, not a bind address


def next_monday(today: date | None = None) -> date:
    today = today or date.today()
    return today + timedelta(days=(7 - today.weekday()) % 7 or 7)


def links(token: str) -> dict:
    """The feed address in the forms calendar apps want, and whether Google Calendar can reach it."""
    url = f"{PUBLIC_API_URL}/calendar/{token}.ics"
    parts = urlsplit(url)
    webcal = "webcal://" + url.split("://", 1)[1]
    return {
        "url": url,
        "webcal_url": webcal,
        "google_url": "https://www.google.com/calendar/render?cid=" + quote(webcal, safe=":/"),
        # Google fetches the feed from its own servers: it needs https and an address on the internet.
        "reachable_by_google": parts.scheme == "https" and (parts.hostname or "") not in LOCAL_HOSTS,
    }


def status(feed: models.CalendarFeed | None) -> dict:
    if feed is None:
        return {"exists": False, "start": None, "weeks": None, "created_at": None, "last_fetched_at": None}
    return {
        "exists": True,
        "start": feed.start_date.isoformat(),
        "weeks": feed.weeks,
        "created_at": feed.created_at.isoformat() + "Z",
        "last_fetched_at": feed.last_fetched_at.isoformat() + "Z" if feed.last_fetched_at else None,
    }


def get_status(db: Session, user: models.User, plan_id: int) -> dict:
    plan = ps.get_plan(db, plan_id, user)
    return status(db.get(models.CalendarFeed, plan.id))


def create(db: Session, user: models.User, plan_id: int, start: date | None, weeks: int) -> dict:
    """Make a new link for the plan. An existing link is replaced and stops working."""
    plan = ps.get_plan(db, plan_id, user)
    token = secrets.token_urlsafe(32)
    feed = db.get(models.CalendarFeed, plan.id)
    try:
        if feed is None:
            feed = models.CalendarFeed(plan_id=plan.id)
            db.add(feed)
        feed.token_digest = token_digest(token)
        feed.start_date = start or next_monday()
        feed.weeks = weeks
        feed.created_at = utcnow()
        feed.last_fetched_at = None
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise ServiceUnavailable("The subscription link could not be made. Please try again.") from exc
    log.info("Calendar feed created user=%s plan=%s", user.id, plan.id)
    return {**status(feed), **links(token)}


def delete(db: Session, user: models.User, plan_id: int) -> None:
    plan = ps.get_plan(db, plan_id, user)
    feed = db.get(models.CalendarFeed, plan.id)
    if feed is None:
        raise NotFound("This plan has no subscription link.")
    db.delete(feed)
    db.commit()
    log.info("Calendar feed removed user=%s plan=%s", user.id, plan.id)


def feed_body(db: Session, token: str) -> tuple[str, str]:
    """The iCalendar text and plan name for a subscription token. Unknown or removed tokens are 404."""
    feed = db.query(models.CalendarFeed).filter_by(token_digest=token_digest(token)).first()
    if feed is None:
        raise NotFound("This calendar link does not exist or was replaced.")
    plan = feed.plan
    result = ce.detect_conflicts(ps.plan_sections(plan))
    clashing = {c.section_a.section_id for c in result.conflicts} | {c.section_b.section_id for c in result.conflicts}
    body = build_ics(plan, feed.start_date, feed.weeks, clashing)
    try:
        feed.last_fetched_at = utcnow()
        db.commit()
    except SQLAlchemyError:
        db.rollback()  # the calendar still gets its file; only the "last read" time is not updated
    return body, plan.semester
