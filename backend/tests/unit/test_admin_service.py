"""Unit tests – AdminService safety rules (beyond the SRS). The database session is a MagicMock."""

from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from sqlalchemy.exc import OperationalError

from app.services.admin_service import AdminService
from app.services.errors import Forbidden, NotFound, ServiceUnavailable, ValidationFailed

pytestmark = pytest.mark.unit

ADMIN = SimpleNamespace(id=1, email="admin@yildiz.edu.tr", role="admin")


def service_with(target):
    db = MagicMock()
    db.get.return_value = target
    svc = AdminService(db)
    svc.users = MagicMock()
    return svc, db


@pytest.mark.parametrize(
    "target, message",
    [
        (SimpleNamespace(id=1, email="admin@yildiz.edu.tr", role="admin"), "your own account"),
        (SimpleNamespace(id=2, email="admin2@yildiz.edu.tr", role="admin"), "other admins"),
    ],
    ids=["self", "other-admin"],
)
def test_admin_cannot_delete_or_log_out_self_or_other_admins(target, message):
    svc, db = service_with(target)
    with pytest.raises(Forbidden, match=message):
        svc.delete_user(ADMIN, target.id)
    with pytest.raises(Forbidden, match=message):
        svc.logout_user(ADMIN, target.id)
    svc.users.delete_with_data.assert_not_called()
    db.add.assert_not_called()  # no audit row for refused actions


def test_delete_unknown_user_is_not_found():
    svc, _ = service_with(None)
    with pytest.raises(NotFound):
        svc.delete_user(ADMIN, 99)


def test_delete_student_writes_audit_row_then_deletes():
    student = SimpleNamespace(id=5, email="ece@std.yildiz.edu.tr", role="student")
    svc, db = service_with(student)
    svc.delete_user(ADMIN, 5)
    audit = db.add.call_args.args[0]
    assert (audit.admin_email, audit.action, audit.target_email) == (
        "admin@yildiz.edu.tr",
        "delete_user",
        student.email,
    )
    svc.users.delete_with_data.assert_called_once_with(student)


def test_delete_database_error_becomes_service_unavailable():
    svc, _ = service_with(SimpleNamespace(id=5, email="e@x.io", role="student"))
    svc.users.delete_with_data.side_effect = OperationalError("DELETE", {}, Exception("db down"))
    with pytest.raises(ServiceUnavailable, match="Nothing was changed"):
        svc.delete_user(ADMIN, 5)


def test_admins_cannot_be_created_through_the_service():
    svc, db = service_with(None)
    with pytest.raises(ValidationFailed):
        svc.create_user(ADMIN, {"email": "a@b.cc", "password": "Secret123!", "full_name": "A", "role": "admin"})
    db.add.assert_not_called()
