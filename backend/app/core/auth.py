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
    is_admin: bool = False


def _is_admin_email(email: str) -> bool:
    settings = get_settings()
    return bool(email) and email.strip().lower() in settings.admin_email_list


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> CurrentUser:
    settings = get_settings()

    if creds is None:
        if settings.dev_allow_anonymous:
            return CurrentUser(
                uid="dev-user",
                email="dev@polifact.local",
                name="Utente Dev",
                is_admin=True,
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="AUTH_REQUIRED: Effettua l'accesso per utilizzare questa funzione.",
        )

    try:
        init_firebase()
        decoded = firebase_auth.verify_id_token(creds.credentials)
        email = decoded.get("email", "") or ""
        return CurrentUser(
            uid=decoded["uid"],
            email=email,
            name=decoded.get("name", "") or email.split("@")[0],
            is_admin=_is_admin_email(email),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token Firebase non valido: {exc}",
        )


def get_optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> CurrentUser | None:
    if creds is None:
        return None
    try:
        init_firebase()
        decoded = firebase_auth.verify_id_token(creds.credentials)
        email = decoded.get("email", "") or ""
        return CurrentUser(
            uid=decoded["uid"],
            email=email,
            name=decoded.get("name", "") or email.split("@")[0],
            is_admin=_is_admin_email(email),
        )
    except Exception:
        return None
