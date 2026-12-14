from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel

from app.deps import bearer_token, current_user, get_auth_service
from app.services.auth_service import AuthService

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
def login(body: LoginIn, auth: AuthService = Depends(get_auth_service)):
    return {"access_token": auth.login(body.email, body.password), "token_type": "bearer"}


@router.post("/logout", status_code=204)
def logout(
    token: str = Depends(bearer_token), auth: AuthService = Depends(get_auth_service), _user=Depends(current_user)
):
    auth.logout(token)
    return Response(status_code=204)


@router.get("/me")
def me(user=Depends(current_user)):
    return user_out(user)
