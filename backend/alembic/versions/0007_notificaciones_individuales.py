
"""crear notificaciones individuales"""

from alembic import op
import sqlalchemy as sa


revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "internal_notifications",

        sa.Column("id", sa.Integer(), primary_key=True, nullable=False),

        sa.Column(
            "usuario_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),

        sa.Column(
            "empresa_id",
            sa.Integer(),
            sa.ForeignKey("companies.id", ondelete="CASCADE"),
            nullable=False,
        ),

        sa.Column("titulo", sa.String(length=150), nullable=False),
        sa.Column("mensaje", sa.String(length=500), nullable=False),
        sa.Column(
            "tipo",
            sa.String(length=20),
            nullable=False,
            server_default="INFO",
        ),
        sa.Column(
            "leida",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
        sa.Column(
            "fecha",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.create_index(
        "ix_internal_notifications_id",
        "internal_notifications",
        ["id"],
    )

    op.create_index(
        "ix_internal_notifications_usuario_id",
        "internal_notifications",
        ["usuario_id"],
    )

    op.create_index(
        "ix_internal_notifications_empresa_id",
        "internal_notifications",
        ["empresa_id"],
    )

    op.create_index(
        "ix_internal_notifications_usuario_leida",
        "internal_notifications",
        ["usuario_id", "leida"],
    )

    op.create_index(
        "ix_internal_notifications_empresa_usuario",
        "internal_notifications",
        ["empresa_id", "usuario_id"],
    )


def downgrade():
    op.drop_index(
        "ix_internal_notifications_empresa_usuario",
        table_name="internal_notifications",
    )

    op.drop_index(
        "ix_internal_notifications_usuario_leida",
        table_name="internal_notifications",
    )

    op.drop_index(
        "ix_internal_notifications_empresa_id",
        table_name="internal_notifications",
    )

    op.drop_index(
        "ix_internal_notifications_usuario_id",
        table_name="internal_notifications",
    )

    op.drop_index(
        "ix_internal_notifications_id",
        table_name="internal_notifications",
    )

    op.drop_table("internal_notifications")
