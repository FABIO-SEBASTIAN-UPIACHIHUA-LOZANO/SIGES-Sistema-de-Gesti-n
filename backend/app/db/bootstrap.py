
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from app.db.init_db import init_db
from app.db.session import engine
from app.core.config import settings


BASE_DIR = Path(__file__).resolve().parents[2]


def run_migrations():
    config = Config(str(BASE_DIR / "alembic.ini"))

    # Utilizar la misma conexión configurada para la aplicación.
    config.set_main_option(
        "sqlalchemy.url",
        settings.DATABASE_URL.replace("%", "%%"),
    )

    inspector = inspect(engine)
    has_alembic_version = inspector.has_table("alembic_version")

    # En una instalación nueva, las tablas antiguas ya fueron
    # creadas por init_db. Se establece 0005 como versión base.
    if not has_alembic_version:
        command.stamp(config, "0005")

    # Aplicar las migraciones pendientes.
    command.upgrade(config, "head")


def main():
    init_db()
    run_migrations()


if __name__ == "__main__":
    main()
