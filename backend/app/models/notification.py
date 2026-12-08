from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import String, DateTime, ForeignKey, Integer, Boolean, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.session import Base

class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_empresa_id_id", "empresa_id", "id"),
        Index("ix_notifications_empresa_leido", "empresa_id", "leido"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    empresa_id: Mapped[int] = mapped_column(Integer, ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, default=1, index=True)
    cliente_id: Mapped[Optional[int]] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=True, index=True)
    servicio_id: Mapped[Optional[int]] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), nullable=True, index=True)
    licencia_id: Mapped[Optional[int]] = mapped_column(ForeignKey("licenses.id", ondelete="CASCADE"), nullable=True, index=True)
    usuario_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    titulo: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    tipo: Mapped[str] = mapped_column(String(50), default="INTERNA", nullable=False, index=True)
    mensaje: Mapped[str] = mapped_column(String(500), nullable=False)
    estado: Mapped[str] = mapped_column(String(20), default="ENVIADO", nullable=False)
    leido: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    leido_en: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    fecha: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    cliente: Mapped[Optional["Client"]] = relationship("Client", back_populates="notificaciones")
    servicio: Mapped[Optional["Service"]] = relationship("Service", back_populates="notificaciones")
    licencia: Mapped[Optional["License"]] = relationship("License")