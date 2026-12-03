import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import User

bearer_scheme = HTTPBearer(auto_error=False)
_jwks_client: PyJWKClient | None = None


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, salt, expected_hex = stored_hash.split("$", 2)
        if algo != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return hmac.compare_digest(digest.hex(), expected_hex)
    except ValueError:
        return False


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": str(user.id),
        "username": user.username,
        "email": user.email,
        "provider": user.auth_provider,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.access_token_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def _get_keycloak_jwks_client() -> PyJWKClient | None:
    global _jwks_client
    if not settings.keycloak_issuer_url:
        return None
    if _jwks_client is None:
        jwks_url = f"{settings.keycloak_issuer_url.rstrip('/')}/protocol/openid-connect/certs"
        _jwks_client = PyJWKClient(jwks_url)
    return _jwks_client


def decode_token_or_keycloak(token: str, db: Session) -> User:
    # 1. Essayer le JWT interne HS256
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        user_id = int(payload["sub"])
        user = db.get(User, user_id)
        if user:
            return user
    except (jwt.PyJWTError, KeyError, ValueError):
        pass

    # 2. Essayer la validation OIDC Keycloak (RS256 via JWKS) si configurée
    jwks_client = _get_keycloak_jwks_client()
    if jwks_client is not None:
        try:
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            kc_payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256"],
                audience=settings.keycloak_client_id,
                issuer=settings.keycloak_issuer_url,
            )
            kc_sub = str(kc_payload["sub"])
            user = db.query(User).filter(User.external_sub == kc_sub).first()
            if not user:
                username = str(kc_payload.get("preferred_username") or f"kc_{kc_sub[:8]}")
                email = str(kc_payload.get("email") or f"{username}@keycloak.local")
                user = User(
                    username=username,
                    email=email,
                    hashed_password=hash_password(secrets.token_urlsafe(24)),
                    auth_provider="keycloak",
                    external_sub=kc_sub,
                )
                db.add(user)
                db.commit()
                db.refresh(user)
            return user
        except jwt.PyJWTError:
            pass

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Jeton JWT / Keycloak invalide ou expiré.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentification requise (Bearer JWT).",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return decode_token_or_keycloak(credentials.credentials, db)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if not credentials or not credentials.credentials:
        return None
    try:
        return decode_token_or_keycloak(credentials.credentials, db)
    except HTTPException:
        return None
