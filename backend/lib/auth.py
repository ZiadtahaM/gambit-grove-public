"""Auth helpers layered on clerk_auth: optional user for guest-friendly routes."""
from typing import Optional

from fastapi import HTTPException, Request

from clerk_auth import require_user


def optional_user(request: Request) -> Optional[dict]:
    """Signed-in user if a valid token is present, else None (guests allowed)."""
    try:
        return require_user(request)
    except HTTPException:
        return None
