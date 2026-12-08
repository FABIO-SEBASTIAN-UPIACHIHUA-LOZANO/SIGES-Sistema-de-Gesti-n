
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.notification import (
    NotificationSendRequest,
    NotificationResponse,
    InternalNotificationResponse,
    InternalNotificationCreate,
)
from app.models.user import User
from app.models.service import Service
from app.models.internal_notification import InternalNotification
from app.api.deps import get_current_user
from app.services.notification_service import NotificationService

router = APIRouter()


# Notificaciones dirigidas a clientes
@router.post("/send", response_model=NotificationResponse)
def send_notification(
    req: NotificationSendRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Service).filter(Service.id == req.servicio_id)

    if current_user.rol.nombre != "SUPERADMIN":
        query = query.filter(Service.empresa_id == current_user.empresa_id)

    service = query.first()

    if not service:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Servicio no encontrado"
        )

    notif = NotificationService.send_internal_notification(
        db=db,
        cliente_id=service.cliente_id,
        servicio_id=service.id,
        mensaje=req.mensaje,
        usuario_id=current_user.id,
        empresa_id=service.empresa_id
    )

    return notif


# Crear notificación para el usuario autenticado
@router.post("/mine", response_model=InternalNotificationResponse)
def create_my_notification(
    req: InternalNotificationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.empresa_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El usuario no tiene una empresa asignada"
        )

    if req.tipo not in ["SUCCESS", "ERROR", "WARNING", "INFO"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tipo de notificación inválido"
        )

    notification = InternalNotification(
        usuario_id=current_user.id,
        empresa_id=current_user.empresa_id,
        titulo=req.titulo,
        mensaje=req.mensaje,
        tipo=req.tipo
    )

    db.add(notification)
    db.commit()
    db.refresh(notification)

    return notification


# Listar notificaciones del usuario autenticado
@router.get("/mine", response_model=list[InternalNotificationResponse])
def get_my_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(InternalNotification).filter(
        InternalNotification.usuario_id == current_user.id
    )

    if current_user.empresa_id is not None:
        query = query.filter(
            InternalNotification.empresa_id == current_user.empresa_id
        )

    return query.order_by(InternalNotification.fecha.desc()).all()


# Contar notificaciones no leídas
@router.get("/unread-count")
def get_unread_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(InternalNotification).filter(
        InternalNotification.usuario_id == current_user.id,
        InternalNotification.leida.is_(False)
    )

    if current_user.empresa_id is not None:
        query = query.filter(
            InternalNotification.empresa_id == current_user.empresa_id
        )

    return {"count": query.count()}


# Marcar una notificación como leída
@router.patch("/{notification_id}/read", response_model=InternalNotificationResponse)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(InternalNotification).filter(
        InternalNotification.id == notification_id,
        InternalNotification.usuario_id == current_user.id
    )

    if current_user.empresa_id is not None:
        query = query.filter(
            InternalNotification.empresa_id == current_user.empresa_id
        )

    notification = query.first()

    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notificación no encontrada"
        )

    notification.leida = True
    db.commit()
    db.refresh(notification)

    return notification


# Marcar todas las notificaciones como leídas
@router.patch("/mine/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(InternalNotification).filter(
        InternalNotification.usuario_id == current_user.id,
        InternalNotification.leida.is_(False)
    )

    if current_user.empresa_id is not None:
        query = query.filter(
            InternalNotification.empresa_id == current_user.empresa_id
        )

    updated = query.update(
        {InternalNotification.leida: True},
        synchronize_session=False
    )

    db.commit()

    return {
        "message": "Notificaciones marcadas como leídas",
        "updated": updated
    }
