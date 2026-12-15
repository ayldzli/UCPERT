from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel

from app.deps import bearer_token, current_user, get_auth_service
from app.services.auth_service import AuthService
from app.services.errors import TooManyRequests, Unauthorized
from app.services.rate_limiter import login_key, login_limiter

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: str
    password: str
    full_name: str
    role: str = "student"
    student_number: str | None = None
    department: str | None = None


class LoginIn(BaseModel):
    email: str
    password: str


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
