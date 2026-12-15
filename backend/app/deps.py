from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.auth_service import AuthService, SessionRepository, UserRepository
from app.services.errors import Forbidden, Unauthorized


def get_auth_service(db: Session = Depends(get_db)) -> AuthService:
    return AuthService(UserRepository(db), SessionRepository(db))


def bearer_token(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise Unauthorized("Authentication required.")
    return authorization.split(" ", 1)[1].strip()


def current_user(token: str = Depends(bearer_token), auth: AuthService = Depends(get_auth_service)):
    return auth.resolve(token)


def current_student(user=Depends(current_user)):
    if user.role != "student":
        raise Forbidden("This action is only available to students.")
    return user


def current_advisor(user=Depends(current_user)):
    if user.role != "advisor":
        raise Forbidden("This action is only available to academic advisors.")
    return user


def current_admin(user=Depends(current_user)):
    if user.role != "admin":
        raise Forbidden("This action is only available to administrators.")
    return user
