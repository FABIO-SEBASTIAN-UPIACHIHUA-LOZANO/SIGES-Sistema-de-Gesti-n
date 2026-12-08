from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload
from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.client import Client
from app.models.license import License
from app.models.notification import Notification
from app.models.service import Service
from app.models.user import User
from app.schemas.notification import (
    NotificationResponse,
    NotificationSendRequest,
    NotificationUnreadCountResponse,
)
from app.services.notification_service import NotificationService

router = APIRouter()


def _scoped_notifications_query(db: Session, current_user: User):
    query = db.query(Notification)
    if current_user.rol.nombre != "SUPERADMIN":
        query = query.filter(Notification.empresa_id == current_user.empresa_id)
    return query


@router.get("/", response_model=List[NotificationResponse])
def list_notifications(
    solo_no_leidas: bool = False,
    tipo: Optional[str] = None,
    limit: int = Query(default=100, ge=1, le=300),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    empresa_scope = None if current_user.rol.nombre == "SUPERADMIN" else current_user.empresa_id
    NotificationService.sync_license_expiration_alerts(db, empresa_id=empresa_scope)

    query = _scoped_notifications_query(db, current_user).options(
        joinedload(Notification.cliente),
        joinedload(Notification.licencia),
    )

    if solo_no_leidas:
        query = query.filter(Notification.leido == False)

    if tipo:
        query = query.filter(Notification.tipo == tipo.upper())

    notifications = query.order_by(Notification.fecha.desc(), Notification.id.desc()).limit(limit).all()
    return [NotificationService.serialize(n) for n in notifications]


@router.get("/unread-count", response_model=NotificationUnreadCountResponse)
def get_unread_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    empresa_scope = None if current_user.rol.nombre == "SUPERADMIN" else current_user.empresa_id
    NotificationService.sync_license_expiration_alerts(db, empresa_id=empresa_scope)

    count = (
        _scoped_notifications_query(db, current_user)
        .filter(Notification.leido == False)
        .count()
    )
    return {"unread_count": count}


@router.post("/send", response_model=NotificationResponse)
def send_notification(
    req: NotificationSendRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    empresa_id = current_user.empresa_id or 1
    cliente_id = req.cliente_id
    servicio_id = req.servicio_id
    licencia_id = req.licencia_id

    if servicio_id is not None:
        srv_query = db.query(Service).filter(Service.id == servicio_id)
        if current_user.rol.nombre != "SUPERADMIN":
            srv_query = srv_query.filter(Service.empresa_id == current_user.empresa_id)
        service = srv_query.first()
        if not service:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Servicio no encontrado")
        empresa_id = service.empresa_id
        cliente_id = service.cliente_id

    elif licencia_id is not None:
        lic_query = db.query(License).filter(License.id == licencia_id)
        if current_user.rol.nombre != "SUPERADMIN":
            lic_query = lic_query.filter(License.empresa_id == current_user.empresa_id)
        lic = lic_query.first()
        if not lic:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Licencia no encontrada")
        empresa_id = lic.empresa_id
        cliente_id = cliente_id or lic.cliente_id

    if cliente_id is not None:
        cli_query = db.query(Client).filter(Client.id == cliente_id)
        if servicio_id is not None or licencia_id is not None or current_user.rol.nombre != "SUPERADMIN":
            cli_query = cli_query.filter(Client.empresa_id == empresa_id)
        client = cli_query.first()
        if not client:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cliente no encontrado")
        empresa_id = client.empresa_id

    notif = NotificationService.send_internal_notification(
        db=db,
        empresa_id=empresa_id,
        usuario_id=current_user.id,
        cliente_id=cliente_id,
        servicio_id=servicio_id,
        licencia_id=licencia_id,
        titulo=req.titulo,
        tipo=req.tipo or "INTERNA",
        mensaje=req.mensaje,
    )
    return NotificationService.serialize(notif)


@router.patch("/read-all")
def mark_all_as_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    updated = (
        _scoped_notifications_query(db, current_user)
        .filter(Notification.leido == False)
        .update({"leido": True, "leido_en": now}, synchronize_session=False)
    )
    db.commit()
    return {"updated": updated}


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
def mark_as_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = (
        _scoped_notifications_query(db, current_user)
        .options(joinedload(Notification.cliente), joinedload(Notification.licencia))
        .filter(Notification.id == notification_id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notificación no encontrada")

    if not notif.leido:
        notif.leido = True
        notif.leido_en = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notif)

    return NotificationService.serialize(notif)


@router.delete("/{notification_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_notification(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = _scoped_notifications_query(db, current_user).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notificación no encontrada")

    db.delete(notif)
    db.commit()
    return None
