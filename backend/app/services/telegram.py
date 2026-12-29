from __future__ import annotations

import logging
import os

import httpx

logger = logging.getLogger("raksa.telegram")


async def send_telegram_notification(message: str) -> dict[str, str]:
    """Send notification to Telegram Bot API when configured, or record simulated log."""
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()

    if not token or not chat_id:
        return {"status": "SIMULATED_LOG", "preview": message}

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                url,
                json={"chat_id": chat_id, "text": message, "disable_web_page_preview": True},
            )
            resp.raise_for_status()
        return {"status": "SENT", "preview": message}
    except Exception as exc:
        logger.warning("Telegram webhook gagal (%r), dicatat sebagai FAILED_FALLBACK.", exc)
        return {"status": "FAILED_FALLBACK", "preview": message}
