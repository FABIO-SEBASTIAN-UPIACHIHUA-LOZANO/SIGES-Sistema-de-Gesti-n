
from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class QuotationItemCreate(BaseModel):
    producto_id: Optional[int] = None
    concepto: str = Field(min_length=1, max_length=255)
    cantidad: Decimal = Field(gt=0)
    precio_unitario: Decimal = Field(ge=0)


class QuotationItemResponse(BaseModel):
    id: int
    cotizacion_id: int
    producto_id: Optional[int] = None
    concepto: str
    cantidad: Decimal
    precio_unitario: Decimal
    subtotal: Decimal

    model_config = ConfigDict(from_attributes=True)


class QuotationCreate(BaseModel):
    cliente_id: int
    servicio_id: Optional[int] = None
    descripcion: Optional[str] = None
    observaciones: Optional[str] = None
    items: List[QuotationItemCreate] = Field(default_factory=list)


class QuotationResponse(BaseModel):
    id: int
    empresa_id: int
    cliente_id: int
    servicio_id: Optional[int] = None
    usuario_id: int
    cliente_nombre: str
    cliente_documento: Optional[str] = None
    cliente_direccion: Optional[str] = None
    descripcion: Optional[str] = None
    subtotal: Decimal
    total: Decimal
    observaciones: Optional[str] = None
    created_at: datetime
    items: List[QuotationItemResponse] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class QuotationListResponse(BaseModel):
    id: int
    cliente_id: int
    cliente_nombre: str
    servicio_id: Optional[int] = None
    subtotal: Decimal
    total: Decimal
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
