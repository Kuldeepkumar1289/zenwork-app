import os
import uuid
import cloudinary
import cloudinary.uploader
from fastapi import APIRouter, UploadFile, File, HTTPException, status, Depends
from src.utils.dependencies import get_current_user
from src.user.models import User

upload_router = APIRouter(prefix="/media", tags=["Media & Voice Storage"])

UPLOAD_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../uploads"))
os.makedirs(UPLOAD_DIR, exist_ok=True)

CLOUDINARY_CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME", "").strip()
CLOUDINARY_API_KEY = os.getenv("CLOUDINARY_API_KEY", "").strip()
CLOUDINARY_API_SECRET = os.getenv("CLOUDINARY_API_SECRET", "").strip()
CLOUDINARY_ENABLED = bool(
    os.getenv("CLOUDINARY_URL")
    or (CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET)
)

if CLOUDINARY_ENABLED and CLOUDINARY_CLOUD_NAME:
    cloudinary.config(
        cloud_name=CLOUDINARY_CLOUD_NAME,
        api_key=CLOUDINARY_API_KEY,
        api_secret=CLOUDINARY_API_SECRET,
        secure=True,
    )

ALLOWED_EXTENSIONS = {
    ".mp3", ".wav", ".webm", ".ogg", ".m4a",
    ".mp4", ".mov", ".avi",
    ".png", ".jpg", ".jpeg", ".gif", ".webp",
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".txt", ".csv", ".zip"
}


async def _store_media_file(file: UploadFile, current_user: User) -> dict:
    file_ext = os.path.splitext(file.filename)[1].lower() if file.filename else ".webm"
    if not file_ext:
        file_ext = ".webm"

    if file_ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported format ({file_ext}). Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty."
        )

    unique_stem = f"{uuid.uuid4().hex}_{current_user.id}"

    # 1. Production: Upload to Cloudinary when configured
    if CLOUDINARY_ENABLED:
        try:
            result = cloudinary.uploader.upload(
                content,
                folder="zenwork_media",
                public_id=unique_stem,
                resource_type="auto",
                use_filename=True,
                unique_filename=True,
            )
            return {
                "file_name": file.filename or f"{unique_stem}{file_ext}",
                "media_url": result["secure_url"],
                "uploaded_by": current_user.full_name,
            }
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Cloud media upload failed: {str(e)}"
            )

    # 2. Local Fallback: Save to disk when Cloudinary env vars are absent
    unique_filename = f"{unique_stem}{file_ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_filename)
    with open(file_path, "wb") as buffer:
        buffer.write(content)

    return {
        "file_name": file.filename or unique_filename,
        "media_url": f"/static/uploads/{unique_filename}",
        "uploaded_by": current_user.full_name,
    }


@upload_router.post("/upload-voice", status_code=status.HTTP_201_CREATED)
async def upload_voice_clip(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    """Accepts audio blobs from browser MediaRecorder API or disk."""
    return await _store_media_file(file, current_user)


@upload_router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_media_or_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    """Accepts images, PDFs, Office docs, ZIPs, videos, and audio files."""
    return await _store_media_file(file, current_user)