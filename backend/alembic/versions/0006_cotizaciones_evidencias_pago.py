
"""Crear cotizaciones y evidencias de pago

Revision ID: 0006
Revises: 0005
"""

from alembic import op
import sqlalchemy as sa


revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    # ==================================================
    # COTIZACIONES
    # ==================================================

    op.create_table(
        "quotations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("empresa_id", sa.Integer(), nullable=False),
        sa.Column("cliente_id", sa.Integer(), nullable=False),
        sa.Column("servicio_id", sa.Integer(), nullable=True),
        sa.Column("usuario_id", sa.Integer(), nullable=False),
        sa.Column("cliente_nombre", sa.String(200), nullable=False),
        sa.Column("cliente_documento", sa.String(30), nullable=True),
        sa.Column("cliente_direccion", sa.String(255), nullable=True),
        sa.Column("descripcion", sa.Text(), nullable=True),
        sa.Column("subtotal", sa.Numeric(10, 2), nullable=False),
        sa.Column("total", sa.Numeric(10, 2), nullable=False),
        sa.Column("observaciones", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["empresa_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(["cliente_id"], ["clients.id"]),
        sa.ForeignKeyConstraint(["servicio_id"], ["services.id"]),
        sa.ForeignKeyConstraint(["usuario_id"], ["users.id"]),
    )

    op.create_index("ix_quotations_id", "quotations", ["id"])
    op.create_index("ix_quotations_empresa_id", "quotations", ["empresa_id"])
    op.create_index("ix_quotations_cliente_id", "quotations", ["cliente_id"])
    op.create_index("ix_quotations_servicio_id", "quotations", ["servicio_id"])

    # ==================================================
    # DETALLE DE COTIZACIONES
    # ==================================================

    op.create_table(
        "quotation_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("cotizacion_id", sa.Integer(), nullable=False),
        sa.Column("producto_id", sa.Integer(), nullable=True),
        sa.Column("concepto", sa.String(255), nullable=False),
        sa.Column("cantidad", sa.Numeric(10, 2), nullable=False),
        sa.Column("precio_unitario", sa.Numeric(10, 2), nullable=False),
        sa.Column("subtotal", sa.Numeric(10, 2), nullable=False),
        sa.ForeignKeyConstraint(
            ["cotizacion_id"],
            ["quotations.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["producto_id"], ["products.id"]),
    )

    op.create_index(
        "ix_quotation_items_id",
        "quotation_items",
        ["id"],
    )
    op.create_index(
        "ix_quotation_items_cotizacion_id",
        "quotation_items",
        ["cotizacion_id"],
    )

    # ==================================================
    # EVIDENCIAS DE PAGOS
    # ==================================================

    op.create_table(
        "payment_evidences",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("empresa_id", sa.Integer(), nullable=False),
        sa.Column("pago_id", sa.Integer(), nullable=False),
        sa.Column("usuario_id", sa.Integer(), nullable=False),
        sa.Column("nombre_original", sa.String(255), nullable=False),
        sa.Column("nombre_guardado", sa.String(255), nullable=False),
        sa.Column("content_type", sa.String(100), nullable=False),
        sa.Column("ruta_archivo", sa.String(512), nullable=False),
        sa.Column("tamano_bytes", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["empresa_id"], ["companies.id"]),
        sa.ForeignKeyConstraint(
            ["pago_id"],
            ["payments.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["usuario_id"], ["users.id"]),
    )

    op.create_index(
        "ix_payment_evidences_id",
        "payment_evidences",
        ["id"],
    )
    op.create_index(
        "ix_payment_evidences_empresa_id",
        "payment_evidences",
        ["empresa_id"],
    )
    op.create_index(
        "ix_payment_evidences_pago_id",
        "payment_evidences",
        ["pago_id"],
    )


def downgrade():
    op.drop_table("payment_evidences")
    op.drop_table("quotation_items")
    op.drop_table("quotations")
