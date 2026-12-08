import asyncio
import logging
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.db.session import SessionLocal
from app.services.notification_service import NotificationService
from app.api.routes import (
    auth,
    companies,
    users,
    clients,
    equipment,
    services,
    products,
    payments,
    invoices,
    licenses,
    uploads,
    notifications,
    dashboard,
    audit,
)

# Garantizar que el directorio estático exista
os.makedirs("static/uploads", exist_ok=True)

logger = logging.getLogger(__name__)


def sync_license_alerts():
    with SessionLocal() as db:
        NotificationService.sync_license_expiration_alerts(db)


async def run_license_alerts(stop: asyncio.Event):
    while not stop.is_set():
        try:
            await asyncio.to_thread(sync_license_alerts)
        except Exception:
            logger.exception("No se pudieron sincronizar las alertas de licencias")

        try:
            await asyncio.wait_for(stop.wait(), timeout=60)
        except TimeoutError:
            continue


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop = asyncio.Event()
    alert_task = asyncio.create_task(run_license_alerts(stop))
    try:
        yield
    finally:
        stop.set()
        await alert_task


app = FastAPI(
    lifespan=lifespan,
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json"
)

app.mount("/static", StaticFiles(directory="static"), name="static")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["Auth"])
app.include_router(companies.router, prefix=f"{settings.API_V1_STR}/companies", tags=["Companies (Superadmin)"])
app.include_router(users.router, prefix=f"{settings.API_V1_STR}/users", tags=["Users"])
app.include_router(clients.router, prefix=f"{settings.API_V1_STR}/clients", tags=["Clients"])
app.include_router(equipment.router, prefix=f"{settings.API_V1_STR}/equipment", tags=["Equipment"])
app.include_router(services.router, prefix=f"{settings.API_V1_STR}/services", tags=["Services"])
app.include_router(products.router, prefix=f"{settings.API_V1_STR}/products", tags=["Products"])
app.include_router(payments.router, prefix=f"{settings.API_V1_STR}/payments", tags=["Payments"])
app.include_router(invoices.router, prefix=f"{settings.API_V1_STR}/invoices", tags=["Invoices"])
app.include_router(licenses.router, prefix=f"{settings.API_V1_STR}/licenses", tags=["Licenses"])
app.include_router(uploads.router, prefix=f"{settings.API_V1_STR}/uploads", tags=["Uploads"])
app.include_router(notifications.router, prefix=f"{settings.API_V1_STR}/notifications", tags=["Notifications"])
app.include_router(dashboard.router, prefix=f"{settings.API_V1_STR}/dashboard", tags=["Dashboard"])
app.include_router(audit.router, prefix=f"{settings.API_V1_STR}/audit", tags=["Audit"])