from datetime import datetime, timedelta, timezone
from hashlib import sha256
from typing import Optional, Any
from uuid import uuid4
from jose import JWTError, jwt
from passlib.context import CryptContext
from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(
    subject: str | Any,
    role: str,
    empresa_id: Optional[int] = None,
    expires_delta: Optional[timedelta] = None,
) -> str:
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    to_encode = {
        "exp": expire,
        "iat": now,
        "jti": uuid4().hex,
        "sub": str(subject),
        "role": role,
        "empresa_id": empresa_id,
    }
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
            options={"require_exp": True, "require_sub": True},
        )
    except (TypeError, OverflowError) as exc:
        raise JWTError("Token inv?lido") from exc

    expires_at = payload["exp"]
    if type(expires_at) is not int or expires_at <= datetime.now(timezone.utc).timestamp():
        raise JWTError("Token expirado o fecha de expiraci?n inv?lida")
    if expires_at > datetime.max.replace(tzinfo=timezone.utc).timestamp() - 1:
        raise JWTError("Fecha de expiraci?n inv?lida")

    # Los tokens anteriores a la revocaci?n se identifican por su contenido firmado.
    if "jti" not in payload:
        signed_content = token.rsplit(".", 1)[0]
        payload["jti"] = sha256(signed_content.encode("ascii")).hexdigest()
    elif not payload["jti"] or len(payload["jti"]) > 64:
        raise JWTError("Identificador de sesi?n inv?lido")

    return payload
