"""ampliar notificaciones y alertas de licencias

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-08
"""

from alembic import op
import sqlalchemy as sa


revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("notifications", "cliente_id", existing_type=sa.Integer(), nullable=True)
    op.alter_column("notifications", "servicio_id", existing_type=sa.Integer(), nullable=True)

    op.add_column("notifications", sa.Column("licencia_id", sa.Integer(), nullable=True))
    op.add_column("notifications", sa.Column("usuario_id", sa.Integer(), nullable=True))
    op.add_column("notifications", sa.Column("titulo", sa.String(length=150), nullable=True))
    op.add_column(
        "notifications",
        sa.Column("leido", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column("notifications", sa.Column("leido_en", sa.DateTime(timezone=True), nullable=True))

    op.create_foreign_key(
        "fk_notifications_licencia_id",
        "notifications",
        "licenses",
        ["licencia_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_notifications_usuario_id",
        "notifications",
        "users",
        ["usuario_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_notifications_licencia_id", "notifications", ["licencia_id"])
    op.create_index("ix_notifications_usuario_id", "notifications", ["usuario_id"])
    op.create_index("ix_notifications_tipo", "notifications", ["tipo"])
    op.create_index("ix_notifications_empresa_leido", "notifications", ["empresa_id", "leido"])


def downgrade():
    op.drop_index("ix_notifications_empresa_leido", table_name="notifications")
    op.drop_index("ix_notifications_tipo", table_name="notifications")
    op.drop_index("ix_notifications_usuario_id", table_name="notifications")
    op.drop_index("ix_notifications_licencia_id", table_name="notifications")

    op.drop_constraint("fk_notifications_usuario_id", "notifications", type_="foreignkey")
    op.drop_constraint("fk_notifications_licencia_id", "notifications", type_="foreignkey")

    op.drop_column("notifications", "leido_en")
    op.drop_column("notifications", "leido")
    op.drop_column("notifications", "titulo")
    op.drop_column("notifications", "usuario_id")
    op.drop_column("notifications", "licencia_id")

    op.alter_column("notifications", "servicio_id", existing_type=sa.Integer(), nullable=False)
    op.alter_column("notifications", "cliente_id", existing_type=sa.Integer(), nullable=False)
