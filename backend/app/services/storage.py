from __future__ import annotations

import logging
import os
from pathlib import Path

import httpx

logger = logging.getLogger("raksa.storage")

LOCAL_ARTIFACTS_DIR = Path(__file__).resolve().parents[2] / "generated_artifacts"


async def store_artifact(filename: str, content: bytes, content_type: str = "application/pdf") -> str:
    """Upload artifact to Supabase Storage when configured, falling back to local static path."""
    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supabase_key = os.getenv("SUPABASE_KEY", "").strip()
    bucket = os.getenv("SUPABASE_BUCKET", "raksa-assets").strip()

    if supabase_url and supabase_key and "your-project" not in supabase_url:
        object_path = f"artifacts/{filename}"
        upload_url = f"{supabase_url}/storage/v1/object/{bucket}/{object_path}"
        headers = {
            "apikey": supabase_key,
            "Authorization": f"Bearer {supabase_key}",
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(upload_url, headers=headers, content=content)
                resp.raise_for_status()
            return f"{supabase_url}/storage/v1/object/public/{bucket}/{object_path}"
        except Exception as exc:
            logger.warning("Upload Supabase Storage gagal (%s), menyimpan lokal.", exc)

    LOCAL_ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    target = LOCAL_ARTIFACTS_DIR / Path(filename).name
    target.write_bytes(content)
    return f"/artifacts/{target.name}"
