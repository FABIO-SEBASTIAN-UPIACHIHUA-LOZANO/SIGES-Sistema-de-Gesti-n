import pytest
from fastapi import HTTPException

from app.models.product import Product
from app.services.inventory_service import discount_inventory_for_service


def test_inventory_rules_decrease_and_reject_shortage(test_context):
    _, Session, company_a, _ = test_context
    db = Session()
    product = Product(empresa_id=company_a, nombre="SSD", categoria="R", codigo="SSD-1", stock=3, stock_minimo=1, precio_compra=10, precio_venta=20)
    db.add(product)
    db.commit()
    db.refresh(product)
    movement = discount_inventory_for_service(db, product.id, 2, 7, 7)
    assert movement.cantidad == 2
    assert db.get(Product, product.id).stock == 1
    with pytest.raises(HTTPException) as exc:
        discount_inventory_for_service(db, product.id, 2, 7, company_a)
    assert exc.value.status_code == 400
