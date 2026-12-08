from datetime import datetime
from typing import Any, Dict, Optional
from pydantic import BaseModel, EmailStr


class Token(BaseModel):
    access_token: str
    token_type: str
    user_id: int
    nombre: str
    email: str
    rol: str
    empresa_id: Optional[int] = None
    empresa_nombre: Optional[str] = None
    permisos: Optional[Dict[str, Any]] = None
    expires_at: Optional[datetime] = None
    expires_in_minutes: Optional[int] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = True


class SessionStatusResponse(BaseModel):
    valid: bool
    user_id: int
    rol: str
    expires_at: Optional[datetime] = None
    remaining_seconds: Optional[int] = None
