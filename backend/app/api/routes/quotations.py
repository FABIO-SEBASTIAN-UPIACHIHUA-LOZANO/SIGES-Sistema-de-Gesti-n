
from decimal import Decimal, ROUND_HALF_UP
from io import BytesIO
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from app.db.session import get_db
from app.api.deps import check_permission
from app.models.user import User
from app.models.client import Client
from app.models.product import Product
from app.models.service import Service
from app.models.service_item import ServiceItem
from app.models.quotation import Quotation, QuotationItem
from app.schemas.quotation import (
    QuotationCreate,
    QuotationResponse,
    QuotationListResponse,
)
from app.services.audit_service import log_audit


router = APIRouter()


def money(value):
    return Decimal(str(value or 0)).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP,
    )


def safe_text(value):
    return escape(str(value or ""))


def money_text(value):
    return f"S/ {money(value):.2f}"


def apply_company_filter(query, model, current_user):
    if current_user.rol.nombre != "SUPERADMIN":
        query = query.filter(
            model.empresa_id == current_user.empresa_id
        )
    return query


# ============================================================
# CREAR COTIZACIÓN
# ============================================================

@router.post(
    "/",
    response_model=QuotationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_quotation(
    quotation_in: QuotationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        check_permission("cotizaciones", "crear")
    ),
):
    empresa_id = current_user.empresa_id

    if not empresa_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El usuario debe pertenecer a una empresa para crear cotizaciones",
        )

    client_query = db.query(Client).filter(
        Client.id == quotation_in.cliente_id
    )

    if current_user.rol.nombre != "SUPERADMIN":
        client_query = client_query.filter(
            Client.empresa_id == empresa_id
        )

    client = client_query.first()

    if not client:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cliente no encontrado",
        )

    service = None

    if quotation_in.servicio_id is not None:
        service_query = (
    db.query(Service)
    .options(
        joinedload(Service.items).joinedload(ServiceItem.producto)
    )
    .filter(Service.id == quotation_in.servicio_id)
)

        if current_user.rol.nombre != "SUPERADMIN":
            service_query = service_query.filter(
                Service.empresa_id == empresa_id
            )

        service = service_query.first()

        if not service:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Servicio no encontrado",
            )

        if service.cliente_id != client.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El servicio no pertenece al cliente seleccionado",
            )

    if not quotation_in.items and not service:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La cotización debe incluir productos o estar asociada a un servicio",
        )

    subtotal = Decimal("0.00")
    quotation_items = []

    for item in quotation_in.items:
        product = None

        if item.producto_id is not None:
            product_query = db.query(Product).filter(
                Product.id == item.producto_id
            )

            if current_user.rol.nombre != "SUPERADMIN":
                product_query = product_query.filter(
                    Product.empresa_id == empresa_id
                )

            product = product_query.first()

            if not product:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Producto #{item.producto_id} no encontrado",
                )

            if not product.activo:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"El producto {product.nombre} está inactivo",
                )

        cantidad = money(item.cantidad)
        precio = money(item.precio_unitario)
        importe = money(cantidad * precio)

        subtotal += importe

        quotation_items.append(
            {
                "producto_id": item.producto_id,
                "concepto": item.concepto.strip(),
                "cantidad": cantidad,
                "precio_unitario": precio,
                "subtotal": importe,
            }
        )


    # Agregar productos utilizados en el servicio
    if service:
        for service_item in service.items:
            cantidad = money(service_item.cantidad)
            precio = money(service_item.precio_unitario)
            importe = money(service_item.subtotal)

            producto_nombre = (
                service_item.producto.nombre
                if service_item.producto
                else f"Producto #{service_item.producto_id}"
            )

            subtotal += importe

            quotation_items.append(
                {
                    "producto_id": service_item.producto_id,
                    "concepto": producto_nombre,
                    "cantidad": cantidad,
                    "precio_unitario": precio,
                    "subtotal": importe,
                }
            )
   
    # Agregar mano de obra del servicio, si corresponde
    if service and money(service.monto) > 0:
        mano_obra = money(service.monto)
        subtotal += mano_obra

        quotation_items.append(
            {
                "producto_id": None,
                "concepto": f"Servicio - {service.tipo_servicio}",
                "cantidad": Decimal("1.00"),
                "precio_unitario": mano_obra,
                "subtotal": mano_obra,
            }
        )

    subtotal = money(subtotal)

    quotation = Quotation(
        empresa_id=empresa_id,
        cliente_id=client.id,
        servicio_id=service.id if service else None,
        usuario_id=current_user.id,
        cliente_nombre=(
            f"{client.nombres} {client.apellidos}"
        ).strip(),
        cliente_documento=client.documento,
        cliente_direccion=client.direccion,
        descripcion=quotation_in.descripcion,
        subtotal=subtotal,
        total=subtotal,
        observaciones=quotation_in.observaciones,
    )

    db.add(quotation)
    db.flush()

    for item_data in quotation_items:
        db.add(
            QuotationItem(
                cotizacion_id=quotation.id,
                **item_data,
            )
        )

    log_audit(
        db,
        usuario_id=current_user.id,
        empresa_id=empresa_id,
        accion="CREAR_COTIZACION",
        entidad="Quotation",
        entidad_id=quotation.id,
        descripcion=(
            f"Cotización #{quotation.id} creada para "
            f"{quotation.cliente_nombre} por {money_text(subtotal)}"
        ),
    )

    db.commit()

    return (
        db.query(Quotation)
        .options(joinedload(Quotation.items))
        .filter(Quotation.id == quotation.id)
        .first()
    )

# ============================================================
# LISTAR COTIZACIONES
# ============================================================

@router.get(
    "/",
    response_model=list[QuotationListResponse],
)
def list_quotations(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        check_permission("cotizaciones", "ver")
    ),
):
    query = db.query(Quotation)
    query = apply_company_filter(query, Quotation, current_user)

    return query.order_by(
        Quotation.created_at.desc()
    ).all()


# ============================================================
# CONSULTAR COTIZACIÓN
# ============================================================

@router.get(
    "/{quotation_id}",
    response_model=QuotationResponse,
)
def get_quotation(
    quotation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        check_permission("cotizaciones", "ver")
    ),
):
    query = (
        db.query(Quotation)
        .options(joinedload(Quotation.items))
        .filter(Quotation.id == quotation_id)
    )

    query = apply_company_filter(
        query,
        Quotation,
        current_user,
    )

    quotation = query.first()

    if not quotation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cotización no encontrada",
        )

    return quotation


# ============================================================
# GENERAR PDF
# ============================================================

@router.get("/{quotation_id}/pdf")
def generate_quotation_pdf(
    quotation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        check_permission("cotizaciones", "ver")
    ),
):
    query = (
        db.query(Quotation)
        .options(joinedload(Quotation.items))
        .filter(Quotation.id == quotation_id)
    )

    query = apply_company_filter(
        query,
        Quotation,
        current_user,
    )

    quotation = query.first()

    if not quotation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cotización no encontrada",
        )

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"Cotizacion_{quotation.id}",
        author="SIGES",
    )

    styles = getSampleStyleSheet()

    primary = colors.HexColor("#4338CA")
    light = colors.HexColor("#EEF2FF")
    slate = colors.HexColor("#334155")

    title_style = ParagraphStyle(
        "QuotationTitle",
        parent=styles["Title"],
        textColor=primary,
        fontSize=22,
        alignment=0,
    )

    section_style = ParagraphStyle(
        "QuotationSection",
        parent=styles["Heading2"],
        textColor=primary,
        fontSize=10,
    )

    cell_style = ParagraphStyle(
        "QuotationCell",
        parent=styles["Normal"],
        fontSize=8,
        textColor=slate,
    )

    right_style = ParagraphStyle(
        "QuotationRight",
        parent=cell_style,
        alignment=TA_RIGHT,
    )

    story = []

    story.append(Paragraph("SIGES", title_style))
    story.append(
        Paragraph(
            "Sistema de Gestión Empresarial",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 8 * mm))

    story.append(
        Paragraph(
            f"COTIZACIÓN N.º {quotation.id:06d}",
            section_style,
        )
    )

    story.append(
        Paragraph(
            f"Fecha: {quotation.created_at.strftime('%d/%m/%Y %H:%M')}",
            cell_style,
        )
    )

    story.append(Spacer(1, 6 * mm))

    story.append(
        Paragraph("DATOS DEL CLIENTE", section_style)
    )

    client_data = [
        [
            Paragraph("<b>Cliente</b>", cell_style),
            Paragraph(
                safe_text(quotation.cliente_nombre),
                cell_style,
            ),
        ],
        [
            Paragraph("<b>Documento</b>", cell_style),
            Paragraph(
                safe_text(quotation.cliente_documento or "No registrado"),
                cell_style,
            ),
        ],
        [
            Paragraph("<b>Dirección</b>", cell_style),
            Paragraph(
                safe_text(quotation.cliente_direccion or "No registrada"),
                cell_style,
            ),
        ],
    ]

    client_table = Table(
        client_data,
        colWidths=[35 * mm, 140 * mm],
    )

    client_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("BACKGROUND", (0, 0), (0, -1), light),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )

    story.append(client_table)
    story.append(Spacer(1, 7 * mm))

    if quotation.descripcion:
        story.append(
            Paragraph("DESCRIPCIÓN", section_style)
        )
        story.append(
            Paragraph(
                safe_text(quotation.descripcion),
                cell_style,
            )
        )
        story.append(Spacer(1, 5 * mm))

    story.append(
        Paragraph("DETALLE DE LA COTIZACIÓN", section_style)
    )

    table_data = [
        [
            Paragraph("<b>CONCEPTO</b>", cell_style),
            Paragraph("<b>CANT.</b>", right_style),
            Paragraph("<b>P. UNITARIO</b>", right_style),
            Paragraph("<b>IMPORTE</b>", right_style),
        ]
    ]

    for item in quotation.items:
        table_data.append(
            [
                Paragraph(safe_text(item.concepto), cell_style),
                Paragraph(f"{item.cantidad:.2f}", right_style),
                Paragraph(money_text(item.precio_unitario), right_style),
                Paragraph(money_text(item.subtotal), right_style),
            ]
        )

    detail_table = Table(
        table_data,
        colWidths=[85 * mm, 20 * mm, 35 * mm, 35 * mm],
        repeatRows=1,
    )

    detail_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), light),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )

    story.append(detail_table)
    story.append(Spacer(1, 5 * mm))

    total_table = Table(
        [
            [
                Paragraph("<b>TOTAL</b>", right_style),
                Paragraph(
                    f"<b>{money_text(quotation.total)}</b>",
                    right_style,
                ),
            ]
        ],
        colWidths=[140 * mm, 35 * mm],
    )

    total_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), light),
                ("BOX", (0, 0), (-1, -1), 0.8, primary),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )

    story.append(total_table)

    if quotation.observaciones:
        story.append(Spacer(1, 7 * mm))
        story.append(
            Paragraph("OBSERVACIONES", section_style)
        )
        story.append(
            Paragraph(
                safe_text(quotation.observaciones),
                cell_style,
            )
        )

    story.append(Spacer(1, 15 * mm))
    story.append(
        Paragraph(
            "Documento de cotización generado por SIGES. "
            "No constituye un comprobante de pago ni una factura.",
            ParagraphStyle(
                "QuotationFooter",
                parent=cell_style,
                alignment=1,
                fontSize=7,
            ),
        )
    )

    document.build(story)

    buffer.seek(0)

    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f'attachment; filename="cotizacion_{quotation.id}.pdf"'
            )
        },
    )
