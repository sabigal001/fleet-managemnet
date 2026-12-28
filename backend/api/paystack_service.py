import hashlib
import hmac

from django.conf import settings

from .models import Company


def verify_paystack_signature(raw_body: bytes, signature: str) -> bool:
    """
    Verify Paystack webhook HMAC-SHA512 signature using PAYSTACK_SECRET_KEY.
    Returns False if the secret key is not configured.
    """
    secret = settings.PAYSTACK_SECRET_KEY
    if not secret or not signature:
        return False
    digest = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha512).hexdigest()
    return hmac.compare_digest(digest, signature)


def handle_paystack_event(payload: dict) -> tuple[bool, str]:
    """
    Modular boundary for future live Paystack billing events.
    Expects metadata.company_code on charge.success events.
    """
    event_type = payload.get("event", "")
    if event_type == "charge.success":
        data = payload.get("data") or {}
        metadata = data.get("metadata") or {}
        company_code = (metadata.get("company_code") or "").strip().upper()
        if not company_code:
            return False, "Missing metadata.company_code"
        company = Company.objects.filter(company_code=company_code).first()
        if not company:
            return False, f"Company {company_code} not found"
        company.is_paid_company = True
        company.save(update_fields=["is_paid_company"])
        return True, f"Activated paid status for {company_code}"
    return True, f"Ignored event: {event_type or 'unknown'}"
