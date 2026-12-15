from fastapi import APIRouter, Depends, Request, Response
from pydantic import Field

from app.deps import bearer_token, current_user, get_auth_service
from app.params import InputModel
from app.services.auth_service import AuthService
from app.services.errors import Forbidden, TooManyRequests, Unauthorized
from app.services.rate_limiter import login_key, login_limiter

router = APIRouter(prefix="/auth", tags=["auth"])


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


def user_out(u) -> dict:
    return {
        "id": u.id,
        "email": u.email,
        "full_name": u.full_name,
        "role": u.role,
        "student_number": u.student_number,
        "department": u.department,
    }


@router.post("/register", status_code=201)
def register(body: RegisterIn, auth: AuthService = Depends(get_auth_service)):
    return user_out(auth.register(**body.model_dump()))


@router.post("/login")
def login(body: LoginIn, request: Request, auth: AuthService = Depends(get_auth_service)):
    key = login_key(request.client.host if request.client else None, body.email)
    if login_limiter.is_blocked(key):
        # Refused before the (deliberately slow) password check runs.
        raise TooManyRequests("Too many failed login attempts. Try again in a minute.", login_limiter.retry_after(key))
    try:
        token = auth.login(body.email, body.password)
    except Unauthorized:
        login_limiter.hit(key)
        raise
    login_limiter.reset(key)
    return {"access_token": token, "token_type": "bearer"}


@router.post("/logout", status_code=204)
def logout(
    token: str = Depends(bearer_token), auth: AuthService = Depends(get_auth_service), _user=Depends(current_user)
):
    auth.logout(token)
    return Response(status_code=204)


@router.get("/me")
def me(user=Depends(current_user)):
    return user_out(user)


class DeleteAccountIn(InputModel):
    password: str = Field(max_length=256)


@router.delete("/me", status_code=204)
def delete_account(
    body: DeleteAccountIn, request: Request, user=Depends(current_user), auth: AuthService = Depends(get_auth_service)
):
    """Permanently delete the logged-in account with all its curricula, plans, share links and sessions.
    The current password is required. Wrong passwords count towards the login rate limit."""
    key = login_key(request.client.host if request.client else None, user.email)
    if login_limiter.is_blocked(key):
        raise TooManyRequests("Too many wrong passwords. Try again in a minute.", login_limiter.retry_after(key))
    try:
        auth.delete_account(user, body.password)
    except Forbidden:
        login_limiter.hit(key)
        raise
    login_limiter.reset(key)
    return Response(status_code=204)
