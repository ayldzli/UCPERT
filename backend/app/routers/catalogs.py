"""Department curricula students can choose from (beyond the SRS). Admins manage them under /admin/catalogs."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import current_user
from app.services import catalog_service
from app.services.catalog_service import CatalogService

router = APIRouter(prefix="/catalogs", tags=["catalogs"])


@router.get("")
def list_catalogs(db: Session = Depends(get_db), _user=Depends(current_user)):
    """Every department curriculum, sorted by university, department and newest term first."""
    return [catalog_service.summary(c) for c in CatalogService(db).list()]
