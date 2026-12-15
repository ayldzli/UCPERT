"""SQLAlchemy ORM models (SDD class diagrams CD-1, CD-2, CD-3)."""

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="student")  # student | advisor | admin
    student_number = Column(String(30))
    department = Column(String(120))
    created_at = Column(DateTime, default=utcnow)

    completed_courses = relationship("CompletedCourse", cascade="all, delete-orphan")


class SessionToken(Base):
    __tablename__ = "sessions"

    token = Column(String(64), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    revoked = Column(Boolean, default=False, nullable=False)

    user = relationship("User")


class CurriculumUpload(Base):
    __tablename__ = "curriculum_uploads"

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    file_format = Column(String(10), nullable=False)  # JSON | PDF | XLSX
    status = Column(String(20), nullable=False)  # active | failed | superseded
    program = Column(String(120))
    error_detail = Column(Text)
    created_at = Column(DateTime, default=utcnow)

    courses = relationship("Course", back_populates="upload", cascade="all, delete-orphan")


class Course(Base):
    __tablename__ = "courses"
    __table_args__ = (UniqueConstraint("upload_id", "code"),)

    id = Column(Integer, primary_key=True)
    upload_id = Column(Integer, ForeignKey("curriculum_uploads.id", ondelete="CASCADE"), nullable=False, index=True)
    code = Column(String(20), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    credits = Column(Integer)
    is_elective = Column(Boolean, default=False, nullable=False)
    category = Column(String(60))

    upload = relationship("CurriculumUpload", back_populates="courses")
    sections = relationship("CourseSection", back_populates="course", cascade="all, delete-orphan")
    prerequisites = relationship("PrerequisiteRule", cascade="all, delete-orphan")


class PrerequisiteRule(Base):
    __tablename__ = "prerequisite_rules"

    id = Column(Integer, primary_key=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    required_code = Column(String(20), nullable=False)
    min_grade = Column(String(2), default="DD", nullable=False)


class CourseSection(Base):
    __tablename__ = "course_sections"

    id = Column(Integer, primary_key=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    section_code = Column(String(10), nullable=False)
    instructor = Column(String(120))
    available_seats = Column(Integer)

    course = relationship("Course", back_populates="sections")
    meetings = relationship("TimeSlot", back_populates="section", cascade="all, delete-orphan")


class TimeSlot(Base):
    __tablename__ = "time_slots"

    id = Column(Integer, primary_key=True)
    section_id = Column(Integer, ForeignKey("course_sections.id", ondelete="CASCADE"), nullable=False, index=True)
    day_of_week = Column(String(3), nullable=False)  # MON..SUN
    start_time = Column(String(5), nullable=False)  # HH:MM
    end_time = Column(String(5), nullable=False)
    location = Column(String(60))

    section = relationship("CourseSection", back_populates="meetings")


class CompletedCourse(Base):
    __tablename__ = "completed_courses"
    __table_args__ = (UniqueConstraint("user_id", "course_code"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_code = Column(String(20), nullable=False)
    grade = Column(String(2), nullable=False)


class DraftPlan(Base):
    __tablename__ = "draft_plans"

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    semester = Column(String(30), nullable=False)
    status = Column(String(20), nullable=False, default="empty")
    # empty | valid_draft | has_conflicts | shared | reviewed   (SDD SM-1)
    advisor_comment = Column(Text)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    entries = relationship("PlannedSection", back_populates="plan", cascade="all, delete-orphan")


class PlannedSection(Base):
    __tablename__ = "planned_sections"
    __table_args__ = (UniqueConstraint("plan_id", "section_id"),)

    id = Column(Integer, primary_key=True)
    plan_id = Column(Integer, ForeignKey("draft_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    section_id = Column(Integer, ForeignKey("course_sections.id", ondelete="CASCADE"), nullable=False)

    plan = relationship("DraftPlan", back_populates="entries")
    section = relationship("CourseSection")


class SharePermission(Base):
    __tablename__ = "share_permissions"

    id = Column(Integer, primary_key=True)
    share_token = Column(String(64), unique=True, index=True, nullable=False)
    plan_id = Column(Integer, ForeignKey("draft_plans.id", ondelete="CASCADE"), nullable=False)
    advisor_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    is_revoked = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow)

    plan = relationship("DraftPlan")


class AdminAction(Base):
    """Audit log: one row per change an admin makes (who, what, to whom, when). Kept when accounts are deleted."""

    __tablename__ = "admin_actions"

    id = Column(Integer, primary_key=True)
    admin_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True)
    admin_email = Column(String(255), nullable=False)
    action = Column(String(40), nullable=False)  # create_user | delete_user | logout_user
    target_email = Column(String(255))
    details = Column(Text)
    created_at = Column(DateTime, default=utcnow)


class CatalogCurriculum(Base):
    """A department's curriculum shared with every student (beyond the SRS). An admin uploads it once in the
    normal curriculum format; a student who selects it gets their own copy (`CatalogSelection`), so the
    planner, conflict checks and prerequisite checks work exactly as for an uploaded file."""

    __tablename__ = "catalog_curricula"
    __table_args__ = (UniqueConstraint("university", "department", "term"),)

    id = Column(Integer, primary_key=True)
    university = Column(String(120), nullable=False)
    department = Column(String(120), nullable=False)
    term = Column(String(30), nullable=False)  # e.g. "2026-2027 Fall"
    program = Column(String(120))
    source = Column(String(300))  # where the course facts come from (URL or note) and when
    content = Column(Text, nullable=False)  # the validated curriculum as JSON (no instructors, no grades)
    course_count = Column(Integer, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow)  # changes when the admin replaces the file = the version


class CatalogSelection(Base):
    """Links a student's curriculum copy to the catalog curriculum (and version) it was copied from.
    A separate table, so existing databases need no new columns (the app has no migrations)."""

    __tablename__ = "catalog_selections"

    upload_id = Column(Integer, ForeignKey("curriculum_uploads.id", ondelete="CASCADE"), primary_key=True)
    catalog_id = Column(Integer, ForeignKey("catalog_curricula.id", ondelete="SET NULL"), index=True)
    catalog_version = Column(DateTime, nullable=False)

    catalog = relationship("CatalogCurriculum")
