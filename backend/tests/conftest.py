import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.core.security import get_password_hash
from app.db.session import Base, get_db
from app.main import app
from app.models.company import Company
from app.models.role import Role
from app.models.user import User


@pytest.fixture()
def test_context(tmp_path, monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()
    roles = {name: Role(nombre=name) for name in ("SUPERADMIN", "ADMIN", "TECNICO", "VENDEDOR")}
    db.add_all(roles.values())
    company_a = Company(nombre="Empresa A", activo=True, limite_usuarios=20)
    company_b = Company(nombre="Empresa B", activo=True, limite_usuarios=20)
    db.add_all([company_a, company_b])
    db.flush()
    users = [
        User(empresa_id=company_a.id, nombre="Admin A", email="admin.a@example.com", password_hash=get_password_hash("AdminA123!"), rol=roles["ADMIN"], activo=True),
        User(empresa_id=company_b.id, nombre="Admin B", email="admin.b@example.com", password_hash=get_password_hash("AdminB123!"), rol=roles["ADMIN"], activo=True),
        User(empresa_id=company_a.id, nombre="Administrador legado", email="admin@sistec.com", password_hash=get_password_hash("Admin123!"), rol=roles["ADMIN"], activo=True),
        User(empresa_id=company_a.id, nombre="Vendedor A", email="seller.a@example.com", password_hash=get_password_hash("SellerA123!"), rol=roles["VENDEDOR"], activo=True, permisos={"clientes": {"ver": True, "crear": True, "editar": True}, "productos": {"ver": True}, "pagos": {"ver": True, "crear": True}}),
        User(empresa_id=company_a.id, nombre="Bloqueado", email="inactive@example.com", password_hash=get_password_hash("Inactive123!"), rol=roles["VENDEDOR"], activo=False),
    ]
    db.add_all(users)
    db.commit()
    company_a_id, company_b_id = company_a.id, company_b.id
    db.close()

    def override_get_db():
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    from app.api.routes import uploads
    uploads.upload_sessions.clear()
    monkeypatch.setattr(uploads, "UPLOAD_DIR", str(tmp_path))
    os.makedirs(tmp_path, exist_ok=True)
    with TestClient(app) as client:
        yield client, TestingSession, company_a_id, company_b_id
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(test_context):
    return test_context[0]


def token_for(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture()
def auth_headers(client):
    def make(email="admin.a@example.com", password="AdminA123!"):
        return {"Authorization": f"Bearer {token_for(client, email, password)}"}
    return make
