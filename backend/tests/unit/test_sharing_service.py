"""Unit tests – SharingService (SDD UC-2, CD-1 SharePermission.verifyAccess, SM-1 Shared/Reviewed).

The SQLAlchemy session is a MagicMock, so these tests never touch a database.
"""

from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from sqlalchemy.exc import OperationalError

from app import models
from app.services.errors import Forbidden, NotFound, ServiceUnavailable, ValidationFailed
from app.services.sharing_service import SharingService

pytestmark = pytest.mark.unit

ADVISOR = SimpleNamespace(id=7, email="hoca@yildiz.edu.tr", role="advisor")


def db_returning(first, existing_share=None):
    """A mock session whose query(...).filter_by(...).first() returns `first` (the advisor lookup) and whose
    "already shared with this advisor?" lookup (…filter_by(...).order_by(...).first()) returns `existing_share`."""
    db = MagicMock()
    db.query.return_value.filter_by.return_value.first.return_value = first
    db.query.return_value.filter_by.return_value.order_by.return_value.first.return_value = existing_share
    return db


def draft_plan(status="valid_draft"):
    return SimpleNamespace(id=1, status=status, owner_id=3, advisor_comment=None, semester="Fall 2026")


def permission(advisor_id=7, revoked=False, plan=None):
    return SimpleNamespace(plan_id=1, advisor_id=advisor_id, is_revoked=revoked, plan=plan or draft_plan("shared"))


# ---------- share ----------


def test_share_creates_permission_and_marks_plan_shared():
    # Arrange
    db = db_returning(ADVISOR)
    plan = draft_plan()
    # Act
    result = SharingService(db).share(plan, "hoca@yildiz.edu.tr")
    # Assert
    added = db.add.call_args.args[0]
    assert isinstance(added, models.SharePermission)
    assert (added.plan_id, added.advisor_id) == (1, 7)
    assert len(added.share_token) >= 32
    assert plan.status == "shared"
    db.commit.assert_called_once()
    assert result == {
        "share_token": added.share_token,
        "advisor": "hoca@yildiz.edu.tr",
        "status": "shared",
        "already_shared": False,
    }


def test_share_again_with_the_same_advisor_reuses_the_link():
    existing = SimpleNamespace(share_token="t" * 43)
    db = db_returning(ADVISOR, existing_share=existing)
    plan = draft_plan("valid_draft")  # edited after the first share
    result = SharingService(db).share(plan, "hoca@yildiz.edu.tr")
    db.add.assert_not_called()
    assert result["share_token"] == existing.share_token and result["already_shared"] is True
    assert plan.status == "shared"  # the advisor is asked to look again


def test_share_normalises_advisor_email():
    db = db_returning(ADVISOR)
    SharingService(db).share(draft_plan(), "  Hoca@Yildiz.EDU.tr ")
    assert db.query.return_value.filter_by.call_args_list[0].kwargs == {
        "email": "hoca@yildiz.edu.tr",
        "role": "advisor",
    }


def test_share_empty_plan_is_rejected():
    db = db_returning(ADVISOR)
    with pytest.raises(ValidationFailed, match="Add at least one course"):
        SharingService(db).share(draft_plan("empty"), "hoca@yildiz.edu.tr")
    db.add.assert_not_called()


def test_share_with_unknown_advisor_is_not_found():
    db = db_returning(None)
    with pytest.raises(NotFound, match="No academic advisor"):
        SharingService(db).share(draft_plan(), "nobody@yildiz.edu.tr")
    db.commit.assert_not_called()


def test_share_database_error_rolls_back():
    # Arrange – commit fails
    db = db_returning(ADVISOR)
    db.commit.side_effect = OperationalError("COMMIT", {}, Exception("connection lost"))
    # Act / Assert
    with pytest.raises(ServiceUnavailable, match="could not be shared"):
        SharingService(db).share(draft_plan(), "hoca@yildiz.edu.tr")
    db.rollback.assert_called_once()


# ---------- revoke ----------


def test_revoke_marks_permission_revoked():
    perm = permission()
    db = db_returning(perm)
    SharingService(db).revoke(draft_plan("shared"), "tok")
    assert perm.is_revoked is True
    db.commit.assert_called_once()


def test_revoke_unknown_token_is_not_found():
    with pytest.raises(NotFound, match="Share link not found"):
        SharingService(db_returning(None)).revoke(draft_plan("shared"), "nope")


# ---------- verified (access check) ----------


@pytest.mark.parametrize(
    "perm, error",
    [(None, NotFound), (permission(revoked=True), NotFound), (permission(advisor_id=99), Forbidden)],
    ids=["unknown-token", "revoked", "other-advisor"],
)
def test_verified_rejects_invalid_access(perm, error):
    with pytest.raises(error):
        SharingService(db_returning(perm)).verified("tok", ADVISOR)


def test_verified_returns_permission_for_named_advisor():
    perm = permission()
    assert SharingService(db_returning(perm)).verified("tok", ADVISOR) is perm


# ---------- review ----------


def test_submit_review_marks_plan_reviewed_with_comment():
    perm = permission()
    db = db_returning(perm)
    result = SharingService(db).submit_review("tok", ADVISOR, "Take CS201 first.")
    assert perm.plan.status == "reviewed"
    assert perm.plan.advisor_comment == "Take CS201 first."
    assert result == {"plan_id": 1, "status": "reviewed"}
    db.commit.assert_called_once()


def test_submit_review_by_other_advisor_changes_nothing():
    perm = permission(advisor_id=99)
    db = db_returning(perm)
    with pytest.raises(Forbidden):
        SharingService(db).submit_review("tok", ADVISOR, "hi")
    assert perm.plan.status == "shared"
    db.commit.assert_not_called()


# ---------- listing (BUG-19) ----------


def test_shares_of_lists_active_links_with_advisor_names():
    db = MagicMock()
    perm = SimpleNamespace(share_token="tok", advisor_id=7, created_at=None)
    db.query.return_value.filter_by.return_value.order_by.return_value.all.return_value = [perm]
    db.query.return_value.filter.return_value = [SimpleNamespace(id=7, email="hoca@yildiz.edu.tr", full_name="Dr. A")]
    out = SharingService(db).shares_of(draft_plan())
    assert out == [{"share_token": "tok", "advisor": "hoca@yildiz.edu.tr", "advisor_name": "Dr. A", "shared_at": None}]
    db.query.return_value.filter_by.assert_called_once_with(plan_id=1, is_revoked=False)


def test_shared_with_lists_the_advisors_plans():
    db = MagicMock()
    perm = SimpleNamespace(share_token="tok", plan_id=1, plan=draft_plan("shared"), created_at=None)
    db.query.return_value.filter_by.return_value.order_by.return_value.all.return_value = [perm]
    db.get.return_value = SimpleNamespace(full_name="Ece", student_number="21011001")
    out = SharingService(db).shared_with(ADVISOR)
    assert out[0]["student"] == {"name": "Ece", "student_number": "21011001"} and out[0]["status"] == "shared"
    db.query.return_value.filter_by.assert_called_once_with(advisor_id=7, is_revoked=False)
