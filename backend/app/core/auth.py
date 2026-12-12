from dataclasses import dataclass
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth as firebase_auth

from app.core.config import get_settings
from app.core.firestore_client import init_firebase

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    uid: str
    email: str = ""
    name: str = ""


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> CurrentUser:
    settings = get_settings()

    if creds is None:
        if settings.dev_allow_anonymous:
            return CurrentUser(uid="dev-user", email="dev@polifact.local", name="Utente Dev")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token di autenticazione mancante",
        )

    try:
        init_firebase()
        decoded = firebase_auth.verify_id_token(creds.credentials)
        return CurrentUser(
            uid=decoded["uid"],
            email=decoded.get("email", ""),
            name=decoded.get("name", ""),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token Firebase non valido: {exc}",
        )
