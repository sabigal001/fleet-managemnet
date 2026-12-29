from datetime import datetime, timedelta, timezone as dt_timezone
from functools import wraps

import jwt
from django.conf import settings
from rest_framework import status
from rest_framework.response import Response

from .models import AdminUser, Driver


def create_token(role: str, user_id: int, company_id: int) -> str:
    now = datetime.now(dt_timezone.utc)
    payload = {
        "role": role,
        "uid": user_id,
        "cid": company_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=settings.JWT_EXPIRY_HOURS)).timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")


def decode_token(request):
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    raw = auth_header[7:].strip()
    if not raw:
        return None
    try:
        return jwt.decode(raw, settings.SECRET_KEY, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def require_admin(view_func):
    @wraps(view_func)
    def wrapped(request, *args, **kwargs):
        payload = decode_token(request)
        if not payload or payload.get("role") != "admin":
            return Response({"detail": "Admin authentication required."}, status=status.HTTP_401_UNAUTHORIZED)
        admin = AdminUser.objects.select_related("company").filter(id=payload.get("uid")).first()
        if not admin:
            return Response({"detail": "Admin account not found."}, status=status.HTTP_401_UNAUTHORIZED)
        request.admin_user = admin
        request.company = admin.company
        return view_func(request, *args, **kwargs)

    return wrapped


def require_driver(view_func):
    @wraps(view_func)
    def wrapped(request, *args, **kwargs):
        payload = decode_token(request)
        if not payload or payload.get("role") != "driver":
            return Response({"detail": "Driver authentication required."}, status=status.HTTP_401_UNAUTHORIZED)
        driver = (
            Driver.objects.select_related("company")
            .prefetch_related("assigned_trucks")
            .filter(id=payload.get("uid"))
            .first()
        )
        if not driver:
            return Response({"detail": "Driver account not found."}, status=status.HTTP_401_UNAUTHORIZED)
        request.driver_user = driver
        request.company = driver.company
        return view_func(request, *args, **kwargs)

    return wrapped
