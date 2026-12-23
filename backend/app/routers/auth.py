import logging

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response
from pydantic import Field
from sqlalchemy.orm import Session

from app import config
from app.database import get_db
from app.deps import bearer_token, current_user, get_auth_service
from app.logging_config import account_ref
from app.params import InputModel
from app.services import account_recovery_service as recovery
from app.services.auth_service import AuthService
from app.services.errors import Forbidden, TooManyRequests, Unauthorized
from app.services.mailer import MailError
from app.services.rate_limiter import login_key, login_limiter

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("ucpert.auth")


class RegisterIn(InputModel):
    # max lengths match the database columns (app/models.py), so long input is a 400, not a DB error
    email: str = Field(max_length=255)
    password: str = Field(max_length=256)
    full_name: str = Field(max_length=120)
    role: str = Field(default="student", max_length=20)
    student_number: str | None = Field(default=None, max_length=30)
    department: str | None = Field(default=None, max_length=120)
    advisor_code: str | None = Field(default=None, max_length=200)  # only for role "advisor"


class LoginIn(InputModel):
    email: str = Field(max_length=255)
    password: str = Field(max_length=256)


def user_out(u, email_verified: bool | None = None) -> dict:
    body = {
        "id": u.id,
        "email": u.email,
        "full_name": u.full_name,
        "role": u.role,
        "student_number": u.student_number,
        "department": u.department,
    }
    if email_verified is not None:
        body["email_verified"] = email_verified  # beyond the SRS
    return body


@router.post("/register", status_code=201)
def register(body: RegisterIn, auth: AuthService = Depends(get_auth_service), db: Session = Depends(get_db)):
    user = auth.register(**body.model_dump())
    log.info("Account created user=%s role=%s", user.id, user.role)
    try:
        recovery.send_verification(db, user)
    except MailError:
        # The account exists; the reminder in the app offers "Send again".
        log.warning("Verification email not sent at registration user=%s", user.id)
    return user_out(user, email_verified=False)


@router.post("/login")
def login(body: LoginIn, request: Request, auth: AuthService = Depends(get_auth_service)):
    key = login_key(request.client.host if request.client else None, body.email)
    ip = request.client.host if request.client else "-"
    if login_limiter.is_blocked(key):
        # Refused before the (deliberately slow) password check runs.
        log.warning("Login blocked (rate limit) %s ip=%s", account_ref(body.email), ip)
        raise TooManyRequests("Too many failed login attempts. Try again in a minute.", login_limiter.retry_after(key))
    try:
        token = auth.login(body.email, body.password)
    except Unauthorized:
        login_limiter.hit(key)
        log.warning("Login failed %s ip=%s", account_ref(body.email), ip)
        raise
    login_limiter.reset(key)
    log.info("Login ok %s ip=%s", account_ref(body.email), ip)
    return {"access_token": token, "token_type": "bearer"}


@router.post("/logout", status_code=204)
def logout(
    token: str = Depends(bearer_token), auth: AuthService = Depends(get_auth_service), _user=Depends(current_user)
):
    auth.logout(token)
    log.info("Logout user=%s", _user.id)
    return Response(status_code=204)


@router.get("/me")
def me(user=Depends(current_user), db: Session = Depends(get_db)):
    return user_out(user, email_verified=recovery.is_verified(db, user))


# ---------- forgot password and email verification (beyond the SRS) ----------


class ResetRequestIn(InputModel):
    email: str = Field(max_length=255)


class ResetConfirmIn(InputModel):
    token: str = Field(max_length=200)
    new_password: str = Field(max_length=256)


class VerifyIn(InputModel):
    token: str = Field(max_length=200)


RESET_SENT = "If an account exists for this email address, we sent a link to reset the password."


@router.post("/password-reset/request", status_code=202)
def request_password_reset(body: ResetRequestIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    """Always the same answer, as fast for unknown emails as for real accounts: the email is sent after the
    response (a mail failure is only logged), so neither the text nor the timing tells whether an account exists."""
    deliver = recovery.request_reset(db, body.email)
    if deliver is not None:
        background.add_task(deliver)
    # The link lifetime is the same for every address, so it reveals nothing about whether an account exists.
    return {"message": RESET_SENT, "expires_minutes": config.PASSWORD_RESET_MINUTES}


@router.post("/password-reset/confirm")
def confirm_password_reset(body: ResetConfirmIn, db: Session = Depends(get_db)):
    recovery.confirm_reset(db, body.token, body.new_password)
    return {"message": "Password changed. Log in with your new password."}


@router.post("/verify-email")
def verify_email(body: VerifyIn, db: Session = Depends(get_db)):
    recovery.verify(db, body.token)
    return {"message": "Email address confirmed."}


@router.post("/verify-email/resend")
def resend_verification(user=Depends(current_user), db: Session = Depends(get_db)):
    if recovery.is_verified(db, user):
        return {"message": "Your email address is already confirmed."}
    recovery.send_verification(db, user)
    return {"message": "Verification email sent."}


class ChangePasswordIn(InputModel):
    current_password: str = Field(max_length=256)
    new_password: str = Field(max_length=256)


@router.post("/password")
def change_password(
    body: ChangePasswordIn,
    request: Request,
    token: str = Depends(bearer_token),
    user=Depends(current_user),
    auth: AuthService = Depends(get_auth_service),
):
    """Change the password (beyond the SRS). Ends all *other* sessions; this one stays logged in.
    Wrong current passwords count towards the login rate limit."""
    key = login_key(request.client.host if request.client else None, user.email)
    if login_limiter.is_blocked(key):
        log.warning("Password change blocked (rate limit) user=%s", user.id)
        raise TooManyRequests("Too many wrong passwords. Try again in a minute.", login_limiter.retry_after(key))
    try:
        ended = auth.change_password(user, body.current_password, body.new_password, token)
    except Forbidden:
        login_limiter.hit(key)
        log.warning("Password change refused (wrong current password) user=%s", user.id)
        raise
    login_limiter.reset(key)
    log.info("Password changed user=%s other_sessions_ended=%s", user.id, ended)
    return {"message": "Password changed.", "other_sessions_ended": ended}


class DeleteAccountIn(InputModel):
    password: str = Field(max_length=256)


@router.delete("/me", status_code=204)
def delete_account(
    body: DeleteAccountIn, request: Request, user=Depends(current_user), auth: AuthService = Depends(get_auth_service)
):
    """Permanently delete the logged-in account with all its curricula, plans, share links and sessions.
    The current password is required. Wrong passwords count towards the login rate limit."""
    key = login_key(request.client.host if request.client else None, user.email)
    user_id = user.id  # read before the row is deleted
    if login_limiter.is_blocked(key):
        log.warning("Account deletion blocked (rate limit) user=%s", user.id)
        raise TooManyRequests("Too many wrong passwords. Try again in a minute.", login_limiter.retry_after(key))
    try:
        auth.delete_account(user, body.password)
    except Forbidden:
        login_limiter.hit(key)
        log.warning("Account deletion refused (wrong password) user=%s", user.id)
        raise
    login_limiter.reset(key)
    log.info("Account deleted by its owner user=%s", user_id)
    return Response(status_code=204)
