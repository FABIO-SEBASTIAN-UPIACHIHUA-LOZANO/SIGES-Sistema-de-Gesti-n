from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, model_validator


class NotificationSendRequest(BaseModel):
    servicio_id: Optional[int] = None
    cliente_id: Optional[int] = None
    licencia_id: Optional[int] = None
    titulo: Optional[str] = None
    tipo: str = "INTERNA"
    mensaje: str

    @model_validator(mode="after")
    def validate_message(self):
        if self.servicio_id is not None and self.licencia_id is not None:
            raise ValueError("Selecciona un servicio o una licencia para la notificaci?n.")
        self.mensaje = self.mensaje.strip()
        if not self.mensaje:
            raise ValueError("El mensaje de la notificación no puede estar vacío.")
        return self


class NotificationResponse(BaseModel):
    id: int
    empresa_id: int
    cliente_id: Optional[int] = None
    servicio_id: Optional[int] = None
    licencia_id: Optional[int] = None
    usuario_id: Optional[int] = None
    titulo: Optional[str] = None
    tipo: str
    mensaje: str
    estado: str
    leido: bool = False
    leido_en: Optional[datetime] = None
    fecha: datetime
    cliente_nombre: Optional[str] = None
    licencia_nombre: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class NotificationUnreadCountResponse(BaseModel):
    unread_count: int
