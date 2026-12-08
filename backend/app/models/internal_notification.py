
from datetime import datetime, timezone

from sqlalchemy import (
    Integer,
    String,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class InternalNotification(Base):
    __tablename__ = "internal_notifications"

    __table_args__ = (
        Index(
            "ix_internal_notifications_usuario_leida",
            "usuario_id",
            "leida",
        ),
        Index(
            "ix_internal_notifications_empresa_usuario",
            "empresa_id",
            "usuario_id",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    usuario_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    empresa_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    titulo: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    mensaje: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
    )

    tipo: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="INFO",
    )

    leida: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )

    fecha: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
