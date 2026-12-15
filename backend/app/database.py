from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import DATABASE_URL, DB_MAX_OVERFLOW, DB_POOL_SIZE, DB_POOL_TIMEOUT


class Base(DeclarativeBase):
    pass


def make_engine(url: str, **kwargs):
    if url.startswith("sqlite"):
        kwargs.setdefault("connect_args", {"check_same_thread": False})
    else:
        kwargs.setdefault("pool_size", DB_POOL_SIZE)
        kwargs.setdefault("max_overflow", DB_MAX_OVERFLOW)
        kwargs.setdefault("pool_timeout", DB_POOL_TIMEOUT)
        kwargs.setdefault("pool_pre_ping", True)
    return create_engine(url, **kwargs)


engine = make_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


async def get_db():
    """One session per request.

    BUG-27: this is an *async* dependency on purpose. FastAPI runs sync dependencies and sync endpoints on a thread
    pool, one hop at a time. A sync teardown here would need a free thread to give the connection back – and under
    load every thread can be busy waiting for a connection, so nobody moves until the pool's timeout (a deadlock that
    froze requests for ~30 s at 100 users). Opening and closing the session on the event loop needs no thread.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def release_connection(db: Session) -> None:
    """End the current read transaction so its connection goes back to the pool, keeping loaded objects usable.

    Used before a request waits for something else (the next thread-pool hop, or slow password hashing), so it never
    holds a connection while waiting (BUG-27)."""
    if not db.in_transaction():
        return
    previous = db.expire_on_commit
    db.expire_on_commit = False
    try:
        db.commit()
    finally:
        db.expire_on_commit = previous
