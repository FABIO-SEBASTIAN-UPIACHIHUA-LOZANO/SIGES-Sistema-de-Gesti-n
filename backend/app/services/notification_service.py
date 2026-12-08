from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy.orm import Session, joinedload
from app.models.license import License
from app.models.notification import Notification
from app.schemas.notification import NotificationResponse
from app.services.audit_service import log_audit


STATUS_MESSAGES = {
    "DIAGNOSTICO": "se encuentra en etapa de diagnóstico.",
    "EN_PROCESO": "está actualmente en proceso de atención.",
    "ESPERA": "está en espera de confirmación o repuesto.",
    "TERMINADO": "ha sido terminado y está listo para ser recogido.",
    "ENTREGADO": "ha sido entregado al cliente.",
    "CANCELADO": "ha sido cancelado.",
}


class NotificationService:
    @staticmethod
    def serialize(notif: Notification) -> NotificationResponse:
        cliente_nombre = None
        if notif.cliente:
            cliente_nombre = f"{notif.cliente.nombres} {notif.cliente.apellidos}".strip()

        licencia_nombre = notif.licencia.nombre_producto if notif.licencia else None

        return NotificationResponse(
            id=notif.id,
            empresa_id=notif.empresa_id,
            cliente_id=notif.cliente_id,
            servicio_id=notif.servicio_id,
            licencia_id=notif.licencia_id,
            usuario_id=notif.usuario_id,
            titulo=notif.titulo,
            tipo=notif.tipo,
            mensaje=notif.mensaje,
            estado=notif.estado,
            leido=bool(notif.leido),
            leido_en=notif.leido_en,
            fecha=notif.fecha,
            cliente_nombre=cliente_nombre,
            licencia_nombre=licencia_nombre,
        )

    @staticmethod
    def send_internal_notification(
        db: Session,
        mensaje: str,
        empresa_id: int,
        usuario_id: Optional[int] = None,
        cliente_id: Optional[int] = None,
        servicio_id: Optional[int] = None,
        licencia_id: Optional[int] = None,
        titulo: Optional[str] = None,
        tipo: str = "INTERNA",
        record_audit: bool = True,
    ) -> Notification:
        clean_tipo = (tipo or "INTERNA").upper()
        default_title = (
            titulo
            or (f"Notificación de servicio #{servicio_id}" if servicio_id else "Notificación del sistema")
        )

        notif = Notification(
            empresa_id=empresa_id,
            cliente_id=cliente_id,
            servicio_id=servicio_id,
            licencia_id=licencia_id,
            usuario_id=usuario_id,
            titulo=default_title,
            tipo=clean_tipo,
            mensaje=mensaje,
            estado="ENVIADO",
            leido=False,
        )
        db.add(notif)
        db.flush()

        if record_audit:
            target_entity_id = servicio_id or licencia_id or cliente_id or notif.id
            log_audit(
                db,
                usuario_id=usuario_id,
                empresa_id=empresa_id,
                accion="NOTIFICACION",
                entidad="Notification",
                entidad_id=target_entity_id,
                descripcion=f"[{clean_tipo}] {default_title}: {mensaje[:180]}",
            )

        loaded = (
            db.query(Notification)
            .options(joinedload(Notification.cliente), joinedload(Notification.licencia))
            .filter(Notification.id == notif.id)
            .first()
        )
        return loaded or notif

    @staticmethod
    def notify_service_status_change(
        db: Session,
        service,
        old_status: str,
        new_status: str,
        usuario_id: int,
    ) -> Optional[Notification]:
        old_val = old_status.value if hasattr(old_status, "value") else str(old_status)
        new_val = new_status.value if hasattr(new_status, "value") else str(new_status)
        if old_val == new_val:
            return None

        detail_msg = STATUS_MESSAGES.get(new_val, f"cambió a estado {new_val}.")
        titulo = f"Servicio #{service.id}: {new_val.replace('_', ' ').title()}"
        mensaje = f"El servicio #{service.id} ({service.tipo_servicio}) {detail_msg}"

        return NotificationService.send_internal_notification(
            db=db,
            empresa_id=service.empresa_id,
            cliente_id=service.cliente_id,
            servicio_id=service.id,
            usuario_id=usuario_id,
            titulo=titulo,
            tipo="SERVICIO",
            mensaje=mensaje,
            record_audit=False,
        )

    @staticmethod
    def sync_license_expiration_alerts(
        db: Session,
        empresa_id: Optional[int] = None,
        days_threshold: int = 30,
    ) -> int:
        """Genera alertas automáticas en notifications para licencias por vencer o vencidas sin duplicar."""
        today = datetime.now(timezone.utc).date()
        start_of_today = datetime(today.year, today.month, today.day, tzinfo=timezone.utc)

        lic_query = (
            db.query(License)
            .options(joinedload(License.cliente))
            .filter(
                License.es_permanente.is_(False),
                License.fecha_fin <= today + timedelta(days=days_threshold),
            )
        )
        if empresa_id is not None:
            lic_query = lic_query.filter(License.empresa_id == empresa_id)

        # Bloquear en orden antes de consultar los avisos para serializar las sincronizaciones.
        licenses = lic_query.order_by(License.id).with_for_update(of=License).all()
        if not licenses:
            return 0

        lic_ids = [lic.id for lic in licenses]
        existing_notifs = (
            db.query(Notification.licencia_id, Notification.tipo, Notification.leido, Notification.fecha)
            .filter(
                Notification.licencia_id.in_(lic_ids),
                Notification.tipo.in_(["LICENCIA_POR_VENCER", "LICENCIA_VENCIDA"]),
            )
            .all()
        )

        # Evitar duplicados si ya existe una alerta no leída o emitida hoy para (licencia_id, tipo)
        skip_keys = set()
        for lic_id, notif_tipo, leido, fecha in existing_notifs:
            if not leido:
                skip_keys.add((lic_id, notif_tipo))
            elif fecha is not None:
                fecha_utc = fecha if fecha.tzinfo else fecha.replace(tzinfo=timezone.utc)
                if fecha_utc >= start_of_today:
                    skip_keys.add((lic_id, notif_tipo))

        created_count = 0
        for lic in licenses:
            delta = (lic.fecha_fin - today).days
            if delta < 0:
                alert_tipo = "LICENCIA_VENCIDA"
                dias_abs = abs(delta)
                titulo = f"Licencia vencida: {lic.nombre_producto}"
                mensaje = (
                    f"La licencia {lic.nombre_producto} ({lic.categoria}) venció hace "
                    f"{dias_abs} {'día' if dias_abs == 1 else 'días'} (el {lic.fecha_fin.isoformat()})."
                )
            elif delta <= days_threshold:
                alert_tipo = "LICENCIA_POR_VENCER"
                titulo = f"Licencia por vencer: {lic.nombre_producto}"
                cuando = "vence hoy" if delta == 0 else f"vence en {delta} {'día' if delta == 1 else 'días'}"
                mensaje = (
                    f"La licencia {lic.nombre_producto} ({lic.categoria}) {cuando} "
                    f"(fecha fin: {lic.fecha_fin.isoformat()})."
                )
            else:
                continue

            if lic.cliente:
                cliente_full = f"{lic.cliente.nombres} {lic.cliente.apellidos}".strip()
                mensaje = f"{mensaje} Cliente: {cliente_full}."

            if (lic.id, alert_tipo) in skip_keys:
                continue

            db.add(
                Notification(
                    empresa_id=lic.empresa_id,
                    cliente_id=lic.cliente_id,
                    servicio_id=None,
                    licencia_id=lic.id,
                    usuario_id=None,
                    titulo=titulo,
                    tipo=alert_tipo,
                    mensaje=mensaje,
                    estado="ENVIADO",
                    leido=False,
                )
            )
            skip_keys.add((lic.id, alert_tipo))
            created_count += 1

        db.commit()

        return created_count
