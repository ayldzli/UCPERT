from fastapi import Depends, Header, Request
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


def current_user(request: Request, token: str = Depends(bearer_token), auth: AuthService = Depends(get_auth_service)):
    user = auth.resolve(token)
    request.state.user_id = user.id  # the request log line names the user by id (never by email)
    return user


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
