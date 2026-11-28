"""POST /v1/actions - UI-only actions become pending drafts.

The mobile app uses this for typed/tap actions. Nothing is written to domain
tables until the user taps Confirm via /v1/pending/{id}/confirm.
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.auth import AuthContext, get_current_user
from app.db.session import get_db
from app.schemas.pending import PendingCreateRequest, PendingOut
from app.services.pending import create_pending

router = APIRouter()


@router.post("", response_model=PendingOut, status_code=status.HTTP_201_CREATED)
def ui_action(
    body: PendingCreateRequest,
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PendingOut:
    row = create_pending(
        db,
        auth.business_id,
        body.payload.model_dump(mode="json"),
        mode=body.mode,
        transcript_id=body.transcript_id,
        auto_confirm_eligible=body.auto_confirm_eligible,
    )
    db.commit()
    return PendingOut.model_validate(row)
