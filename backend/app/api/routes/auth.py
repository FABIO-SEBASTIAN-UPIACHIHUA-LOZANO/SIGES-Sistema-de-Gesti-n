from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_session_claims
from app.core.config import settings
from app.core.security import create_access_token, verify_password
from app.db.session import get_db
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.schemas.auth import LoginRequest, SessionStatusResponse, Token
from app.schemas.user import UserResponse
from app.services.audit_service import log_audit

router = APIRouter()


@router.post("/login", response_model=Token)
def login(login_req: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == login_req.email).first()
    if not user or not verify_password(login_req.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales de acceso incorrectas",
        )
    if not user.activo:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Usuario inactivo")

    # Si pertenece a una empresa, verificar estado activo de la empresa
    if user.empresa_id and user.empresa and not user.empresa.activo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="La empresa se encuentra suspendida o inactiva",
        )

    expire_minutes = (
        settings.ACCESS_TOKEN_EXPIRE_MINUTES
        if login_req.remember_me
        else min(settings.ACCESS_TOKEN_EXPIRE_MINUTES, 60)
    )
    expires_delta = timedelta(minutes=expire_minutes)
    expires_at = datetime.now(timezone.utc) + expires_delta

    access_token = create_access_token(
        subject=user.id,
        role=user.rol.nombre,
        empresa_id=user.empresa_id,
        expires_delta=expires_delta,
    )
    log_audit(
        db,
        usuario_id=user.id,
        empresa_id=user.empresa_id,
        accion="LOGIN",
        entidad="User",
        entidad_id=user.id,
        descripcion=f"Inicio de sesión exitoso ({user.email})",
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": user.id,
        "nombre": user.nombre,
        "email": user.email,
        "rol": user.rol.nombre,
        "empresa_id": user.empresa_id,
        "empresa_nombre": user.empresa.nombre if user.empresa else "SaaS Global",
        "permisos": user.permisos,
        "expires_at": expires_at,
        "expires_in_minutes": expire_minutes,
    }


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/session", response_model=SessionStatusResponse)
def get_session_status(
    current_user: User = Depends(get_current_user),
    claims: dict = Depends(get_session_claims),
):
    expires_at = datetime.fromtimestamp(claims["exp"], tz=timezone.utc)
    remaining_seconds = max(0, int((expires_at - datetime.now(timezone.utc)).total_seconds()))
    return SessionStatusResponse(
        valid=True,
        user_id=current_user.id,
        rol=current_user.rol.nombre,
        expires_at=expires_at,
        remaining_seconds=remaining_seconds,
    )


@router.post("/logout")
def logout(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    claims: dict = Depends(get_session_claims),
):
    revoke_token = insert(RevokedToken).values(
        jti=claims["jti"],
        usuario_id=current_user.id,
        expires_at=datetime.fromtimestamp(claims["exp"], tz=timezone.utc),
    ).on_conflict_do_nothing(index_elements=[RevokedToken.jti])
    db.execute(revoke_token)
    db.commit()

    log_audit(
        db,
        usuario_id=current_user.id,
        empresa_id=current_user.empresa_id,
        accion="LOGOUT",
        entidad="User",
        entidad_id=current_user.id,
        descripcion=f"Cierre de sesión ({current_user.email})",
    )
    return {"detail": "Sesión cerrada correctamente"}
