
import os
import uuid
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import check_permission
from app.models.user import User
from app.models.payment import Payment
from app.models.payment_evidence import PaymentEvidence


router = APIRouter()

UPLOAD_DIR = Path(
    os.getenv("PAYMENT_EVIDENCE_DIR", "/app/private_uploads")
)

MAX_FILE_SIZE = 10 * 1024 * 1024

ALLOWED_TYPES = {
    "image/jpeg": (".jpg", b"\xff\xd8\xff"),
    "image/png": (".png", b"\x89PNG\r\n\x1a\n"),
    "application/pdf": (".pdf", b"%PDF-"),
    "image/webp": (".webp", b"RIFF"),
}


def get_payment_query(db: Session, payment_id: int, current_user: User):
    query = db.query(Payment).filter(Payment.id == payment_id)

    if current_user.rol.nombre != "SUPERADMIN":
        query = query.filter(
            Payment.empresa_id == current_user.empresa_id
        )

    return query


@router.post(
    "/payments/{payment_id}",
    status_code=status.HTTP_201_CREATED,
)
async def upload_payment_evidence(
    payment_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(check_permission("pagos", "crear")),
):
    payment = get_payment_query(
        db, payment_id, current_user
    ).first()

    if not payment:
        raise HTTPException(
            status_code=404,
            detail="Pago no encontrado",
        )

    content_type = file.content_type or ""

    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Formato no permitido. Use JPG, PNG, WEBP o PDF.",
        )

    extension, signature = ALLOWED_TYPES[content_type]

    content = await file.read(MAX_FILE_SIZE + 1)

    if not content:
        raise HTTPException(
            status_code=400,
            detail="El archivo está vacío.",
        )

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="El archivo supera el límite de 10 MB.",
        )

    if not content.startswith(signature):
        raise HTTPException(
            status_code=400,
            detail="El contenido del archivo no coincide con su formato.",
        )

    if content_type == "image/webp":
        if len(content) < 12 or content[8:12] != b"WEBP":
            raise HTTPException(
                status_code=400,
                detail="El archivo WEBP no es válido.",
            )

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    stored_name = f"{uuid.uuid4().hex}{extension}"
    file_path = UPLOAD_DIR / stored_name

    try:
        with file_path.open("wb") as destination:
            destination.write(content)

        evidence = PaymentEvidence(
            empresa_id=payment.empresa_id,
            pago_id=payment.id,
            usuario_id=current_user.id,
            nombre_original=Path(file.filename or "evidencia").name,
            nombre_guardado=stored_name,
            content_type=content_type,
            ruta_archivo=str(file_path),
            tamano_bytes=len(content),
        )

        db.add(evidence)
        db.commit()
        db.refresh(evidence)

    except Exception:
        db.rollback()
        file_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail="No se pudo guardar la evidencia.",
        )
    finally:
        await file.close()

    return {
        "mensaje": "Evidencia registrada correctamente.",
        "id": evidence.id,
        "pago_id": evidence.pago_id,
        "nombre": evidence.nombre_original,
        "content_type": evidence.content_type,
        "tamano_bytes": evidence.tamano_bytes,
        "created_at": evidence.created_at,
    }


@router.get("/payments/{payment_id}")
def list_payment_evidences(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(check_permission("pagos", "ver")),
):
    payment = get_payment_query(
        db, payment_id, current_user
    ).first()

    if not payment:
        raise HTTPException(
            status_code=404,
            detail="Pago no encontrado",
        )

    evidences = (
        db.query(PaymentEvidence)
        .filter(
            PaymentEvidence.pago_id == payment.id,
            PaymentEvidence.empresa_id == payment.empresa_id,
        )
        .order_by(PaymentEvidence.created_at.desc())
        .all()
    )

    return [
        {
            "id": item.id,
            "pago_id": item.pago_id,
            "nombre": item.nombre_original,
            "content_type": item.content_type,
            "tamano_bytes": item.tamano_bytes,
            "created_at": item.created_at,
        }
        for item in evidences
    ]


@router.get("/{evidence_id}/download")
def download_payment_evidence(
    evidence_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(check_permission("pagos", "ver")),
):
    query = db.query(PaymentEvidence).filter(
        PaymentEvidence.id == evidence_id
    )

    if current_user.rol.nombre != "SUPERADMIN":
        query = query.filter(
            PaymentEvidence.empresa_id == current_user.empresa_id
        )

    evidence = query.first()

    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidencia no encontrada.",
        )

    file_path = Path(evidence.ruta_archivo)

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="El archivo ya no está disponible.",
        )

    return FileResponse(
        path=file_path,
        media_type=evidence.content_type,
        filename=evidence.nombre_original,
    )
