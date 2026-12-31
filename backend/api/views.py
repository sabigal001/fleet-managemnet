import json
import re
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from .auth import create_token, require_admin, require_driver
from .models import (
    AdminUser,
    Company,
    CUSTOM_FIELD_TYPE_CHOICES,
    CustomLogField,
    DailyLog,
    Driver,
    LogReceipt,
    TRUCK_COLOR_CHOICES,
    Truck,
)
from .paystack_service import handle_paystack_event, verify_paystack_signature
from .pdf_service import generate_fleet_pdf
from .serializers import (
    AdminUserSerializer,
    CustomLogFieldSerializer,
    DailyLogSerializer,
    DriverSerializer,
    TruckSerializer,
)

VALID_COLORS = {c[0] for c in TRUCK_COLOR_CHOICES}
VALID_FIELD_TYPES = {c[0] for c in CUSTOM_FIELD_TYPE_CHOICES}
PIN_RE = re.compile(r"^\d{4,6}$")
PASSCODE_RE = re.compile(r"^\d{4}$")


def _slug_field_key(label: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", label.strip().lower()).strip("_")
    return (base or "field")[:70]


def _parse_custom_data(company: Company, raw_value) -> tuple[dict, str | None]:
    """Validate and normalize custom_data against active CustomLogField definitions."""
    if raw_value is None or raw_value == "":
        incoming = {}
    elif isinstance(raw_value, str):
        try:
            incoming = json.loads(raw_value)
        except ValueError:
            return {}, "Invalid custom_data JSON."
    elif isinstance(raw_value, dict):
        incoming = raw_value
    else:
        return {}, "Invalid custom_data format."

    if not isinstance(incoming, dict):
        return {}, "custom_data must be an object."

    active_fields = list(CustomLogField.objects.filter(company=company, is_active=True))
    cleaned: dict = {}

    for field in active_fields:
        raw_val = incoming.get(field.field_key)
        if raw_val is None:
            raw_val = incoming.get(field.label)

        if field.field_type == "boolean":
            if raw_val in (True, "true", "True", "yes", "Yes", "1", 1):
                cleaned[field.label] = "Yes"
            elif raw_val in (False, "false", "False", "no", "No", "0", 0):
                cleaned[field.label] = "No"
            elif field.is_required:
                return {}, f"'{field.label}' is required."
        elif field.field_type == "number":
            text = "" if raw_val is None else str(raw_val).strip()
            if not text:
                if field.is_required:
                    return {}, f"'{field.label}' is required."
                continue
            try:
                num = Decimal(text)
            except (InvalidOperation, ValueError):
                return {}, f"'{field.label}' must be a valid number."
            cleaned[field.label] = str(num.normalize()) if "." in text else str(num)
        else:
            text = "" if raw_val is None else str(raw_val).strip()
            if not text:
                if field.is_required:
                    return {}, f"'{field.label}' is required."
                continue
            cleaned[field.label] = text[:300]

    return cleaned, None


def _parse_decimal(value, field_name: str) -> tuple[Decimal | None, str | None]:
    try:
        dec = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None, f"Invalid number for {field_name}."
    if dec < 0:
        return None, f"{field_name} cannot be negative."
    return dec.quantize(Decimal("0.01")), None


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def _filter_logs(company: Company, params):
    qs = DailyLog.objects.select_related("driver", "truck").prefetch_related("receipts").filter(company=company)

    status_filter = (params.get("status") or "").strip().upper()
    if status_filter in ("PENDING", "APPROVED", "REJECTED"):
        qs = qs.filter(status=status_filter)

    truck_id = (params.get("truck_id") or "").strip()
    if truck_id.isdigit():
        qs = qs.filter(truck_id=int(truck_id))

    today = timezone.localdate()
    date_range = (params.get("range") or "all").strip().lower()
    date_label = "All Time"

    if date_range == "today":
        qs = qs.filter(log_date=today)
        date_label = f"Today ({today.isoformat()})"
    elif date_range == "week":
        start = today - timedelta(days=today.weekday())
        qs = qs.filter(log_date__gte=start, log_date__lte=today)
        date_label = f"This Week ({start.isoformat()} to {today.isoformat()})"
    elif date_range == "month":
        start = today.replace(day=1)
        qs = qs.filter(log_date__gte=start, log_date__lte=today)
        date_label = f"This Month ({start.strftime('%B %Y')})"
    elif date_range == "custom":
        start = _parse_date(params.get("start_date"))
        end = _parse_date(params.get("end_date"))
        if start:
            qs = qs.filter(log_date__gte=start)
        if end:
            qs = qs.filter(log_date__lte=end)
        date_label = f"{start.isoformat() if start else 'Start'} to {end.isoformat() if end else 'Today'}"

    return qs, date_label


def _compute_summary(qs, company_qs):
    totals = qs.aggregate(
        total_revenue=Sum("revenue_ngn"),
        total_expenses=Sum("expense_ngn"),
        net_profit=Sum("net_profit_ngn"),
    )
    status_counts = company_qs.values("status").annotate(c=Count("id"))
    counts = {"PENDING": 0, "APPROVED": 0, "REJECTED": 0}
    for row in status_counts:
        counts[row["status"]] = row["c"]

    return {
        "total_revenue": float(totals["total_revenue"] or 0),
        "total_expenses": float(totals["total_expenses"] or 0),
        "net_profit": float(totals["net_profit"] or 0),
        "pending_count": counts["PENDING"],
        "approved_count": counts["APPROVED"],
        "rejected_count": counts["REJECTED"],
        "filtered_count": qs.count(),
    }


@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok", "service": "FleetLog Django API"})


# =====================================================================
# ADMIN ENDPOINTS
# =====================================================================

@api_view(["POST"])
def admin_register(request):
    company_name = (request.data.get("company_name") or "").strip()
    email = (request.data.get("email") or "").strip().lower()
    phone = (request.data.get("phone") or "").strip()
    pin = str(request.data.get("pin") or "").strip()

    if not company_name:
        return Response({"detail": "Company name is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not email or "@" not in email:
        return Response({"detail": "A valid email address is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not PIN_RE.match(pin):
        return Response({"detail": "Admin PIN must be 4 to 6 digits."}, status=status.HTTP_400_BAD_REQUEST)
    if AdminUser.objects.filter(email=email).exists():
        return Response({"detail": "An admin account with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        company = Company.objects.create(name=company_name)
        admin = AdminUser(company=company, email=email, phone=phone)
        admin.set_pin(pin)
        admin.save()

    token = create_token("admin", admin.id, company.id)
    return Response(
        {
            "token": token,
            "admin": AdminUserSerializer(admin).data,
            "free_tier_max_trucks": settings.FREE_TIER_MAX_TRUCKS,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def admin_login(request):
    email = (request.data.get("email") or "").strip().lower()
    pin = str(request.data.get("pin") or "").strip()

    admin = AdminUser.objects.select_related("company").filter(email=email).first()
    if not admin or not admin.verify_pin(pin):
        return Response({"detail": "Invalid email or Admin PIN."}, status=status.HTTP_401_UNAUTHORIZED)

    token = create_token("admin", admin.id, admin.company_id)
    return Response(
        {
            "token": token,
            "admin": AdminUserSerializer(admin).data,
            "free_tier_max_trucks": settings.FREE_TIER_MAX_TRUCKS,
        }
    )


@api_view(["GET"])
@require_admin
def admin_me(request):
    data = AdminUserSerializer(request.admin_user).data
    data["company"]["truck_count"] = request.company.trucks.count()
    return Response(
        {
            "admin": data,
            "free_tier_max_trucks": settings.FREE_TIER_MAX_TRUCKS,
            "free_tier_max_drivers": settings.FREE_TIER_MAX_DRIVERS,
            "custom_fields": CustomLogFieldSerializer(
                CustomLogField.objects.filter(company=request.company), many=True
            ).data,
        }
    )


@api_view(["GET", "POST"])
@require_admin
def admin_trucks(request):
    company = request.company
    if request.method == "GET":
        trucks = Truck.objects.select_related("assigned_driver").filter(company=company)
        return Response(
            {
                "trucks": TruckSerializer(trucks, many=True).data,
                "is_paid_company": company.is_paid_company,
                "free_tier_max_trucks": settings.FREE_TIER_MAX_TRUCKS,
            }
        )

    raw_plates = []
    if request.data.get("plate_number"):
        raw_plates.append(str(request.data.get("plate_number")))
    bulk = request.data.get("plate_numbers")
    if isinstance(bulk, str):
        raw_plates.extend(re.split(r"[\n,;]+", bulk))
    elif isinstance(bulk, list):
        raw_plates.extend(str(p) for p in bulk)

    cleaned = []
    seen = set()
    for p in raw_plates:
        norm = p.strip().upper()
        if norm and norm not in seen:
            seen.add(norm)
            cleaned.append(norm)

    if not cleaned:
        return Response({"detail": "Please provide at least one plate number."}, status=status.HTTP_400_BAD_REQUEST)

    existing_count = company.trucks.count()
    existing_plates = set(company.trucks.values_list("plate_number", flat=True))
    new_plates = [p for p in cleaned if p not in existing_plates]

    if not company.is_paid_company and (existing_count + len(new_plates)) > settings.FREE_TIER_MAX_TRUCKS:
        return Response(
            {
                "detail": (
                    f"Free plan allows up to {settings.FREE_TIER_MAX_TRUCKS} trucks. "
                    "Upgrade to Pro (₦50,000) to add a 3rd, 4th, 5th truck and up to 15 vehicles."
                ),
                "code": "FREE_TIER_LIMIT",
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    created = [
        Truck.objects.create(company=company, plate_number=plate, color=None, assigned_driver=None)
        for plate in new_plates
    ]
    skipped = [p for p in cleaned if p in existing_plates]
    return Response(
        {
            "created": TruckSerializer(created, many=True).data,
            "skipped": skipped,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@require_admin
def admin_assign_truck(request, truck_id: int):
    """Assign (or reassign) a truck to a driver — supports 2+ trucks per driver."""
    truck = Truck.objects.filter(id=truck_id, company=request.company).first()
    if not truck:
        return Response({"detail": "Truck not found."}, status=status.HTTP_404_NOT_FOUND)

    driver_id = request.data.get("driver_id")
    color = (request.data.get("color") or "").strip().title()

    if not driver_id:
        return Response({"detail": "driver_id is required."}, status=status.HTTP_400_BAD_REQUEST)
    driver = Driver.objects.filter(id=driver_id, company=request.company).first()
    if not driver:
        return Response({"detail": "Driver not found."}, status=status.HTTP_404_NOT_FOUND)

    if color and color in VALID_COLORS:
        truck.color = color
    truck.assigned_driver = driver
    truck.assigned_at = timezone.now()
    truck.save()
    return Response({"truck": TruckSerializer(truck).data, "detail": f"Assigned {truck.plate_number} to {driver.full_name}."})


@api_view(["POST"])
@require_admin
def admin_reset_truck(request, truck_id: int):
    truck = Truck.objects.filter(id=truck_id, company=request.company).first()
    if not truck:
        return Response({"detail": "Truck not found."}, status=status.HTTP_404_NOT_FOUND)

    truck.assigned_driver = None
    truck.color = None
    truck.assigned_at = None
    truck.save()

    return Response({"truck": TruckSerializer(truck).data, "detail": "Truck assignment reset successfully."})


@api_view(["DELETE"])
@require_admin
def admin_delete_truck(request, truck_id: int):
    truck = Truck.objects.filter(id=truck_id, company=request.company).first()
    if not truck:
        return Response({"detail": "Truck not found."}, status=status.HTTP_404_NOT_FOUND)
    truck.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET", "POST"])
@require_admin
def admin_drivers(request):
    company = request.company
    if request.method == "GET":
        drivers = Driver.objects.prefetch_related("assigned_trucks").select_related("company").filter(company=company)
        return Response({"drivers": DriverSerializer(drivers, many=True).data})

    # POST: Admin adds a driver directly (ideal for Nokia / feature-phone drivers)
    full_name = (request.data.get("full_name") or "").strip()
    phone = (request.data.get("phone") or "").strip()
    email = (request.data.get("email") or "").strip().lower() or None
    passcode = str(request.data.get("passcode") or "0000").strip()
    truck_id = request.data.get("truck_id")

    if not full_name:
        return Response({"detail": "Driver full name is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not phone:
        return Response({"detail": "Driver phone number is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not PASSCODE_RE.match(passcode):
        return Response({"detail": "Passcode must be 4 digits."}, status=status.HTTP_400_BAD_REQUEST)
    if Driver.objects.filter(company=company, phone=phone).exists():
        return Response({"detail": "A driver with this phone number already exists."}, status=status.HTTP_400_BAD_REQUEST)
    if not company.is_paid_company and company.drivers.count() >= settings.FREE_TIER_MAX_DRIVERS:
        return Response(
            {
                "detail": (
                    f"Free plan allows up to {settings.FREE_TIER_MAX_DRIVERS} drivers. "
                    "Upgrade to Pro (₦50,000) for up to 10 drivers."
                ),
                "code": "FREE_TIER_DRIVER_LIMIT",
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    with transaction.atomic():
        driver = Driver(company=company, full_name=full_name, phone=phone, email=email)
        driver.set_passcode(passcode)
        driver.save()

        if truck_id:
            truck = Truck.objects.filter(id=truck_id, company=company).first()
            if truck:
                truck.assigned_driver = driver
                if not truck.color:
                    truck.color = "Red"
                truck.assigned_at = timezone.now()
                truck.save()

    return Response({"driver": DriverSerializer(driver).data}, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
@require_admin
def admin_custom_fields(request):
    company = request.company
    if request.method == "GET":
        fields = CustomLogField.objects.filter(company=company)
        return Response({"custom_fields": CustomLogFieldSerializer(fields, many=True).data})

    label = (request.data.get("label") or "").strip()
    field_type = (request.data.get("field_type") or "text").strip().lower()
    is_required = bool(request.data.get("is_required", False))

    if not label:
        return Response({"detail": "Field label is required."}, status=status.HTTP_400_BAD_REQUEST)
    if field_type not in VALID_FIELD_TYPES:
        return Response({"detail": "Field type must be text, number, or boolean."}, status=status.HTTP_400_BAD_REQUEST)

    base_key = _slug_field_key(label)
    key = base_key
    suffix = 2
    while CustomLogField.objects.filter(company=company, field_key=key).exists():
        key = f"{base_key[:64]}_{suffix}"
        suffix += 1

    order = CustomLogField.objects.filter(company=company).count() + 1
    field = CustomLogField.objects.create(
        company=company,
        label=label[:80],
        field_key=key,
        field_type=field_type,
        is_required=is_required,
        is_active=True,
        sort_order=order,
    )
    return Response({"custom_field": CustomLogFieldSerializer(field).data}, status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@require_admin
def admin_custom_field_detail(request, field_id: int):
    field = CustomLogField.objects.filter(id=field_id, company=request.company).first()
    if not field:
        return Response({"detail": "Custom field not found."}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "DELETE":
        field.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    if "label" in request.data and str(request.data["label"]).strip():
        field.label = str(request.data["label"]).strip()[:80]
    if "field_type" in request.data and str(request.data["field_type"]).strip().lower() in VALID_FIELD_TYPES:
        field.field_type = str(request.data["field_type"]).strip().lower()
    if "is_required" in request.data:
        field.is_required = bool(request.data["is_required"])
    if "is_active" in request.data:
        field.is_active = bool(request.data["is_active"])
    field.save()
    return Response({"custom_field": CustomLogFieldSerializer(field).data})


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@require_admin
def admin_create_log_for_driver(request):
    """Allow Fleet Admin to log a trip on behalf of a driver (e.g., Nokia/feature-phone call-ins)."""
    company = request.company
    driver_id = request.data.get("driver_id")
    driver = Driver.objects.prefetch_related("assigned_trucks").filter(id=driver_id, company=company).first()
    if not driver:
        return Response({"detail": "Driver not found in your company."}, status=status.HTTP_404_NOT_FOUND)

    truck_id = request.data.get("truck_id")
    truck = None
    if truck_id:
        truck = Truck.objects.filter(id=truck_id, company=company).first()
        if not truck:
            return Response({"detail": "Selected truck not found."}, status=status.HTTP_404_NOT_FOUND)
    else:
        truck = driver.assigned_trucks.order_by("plate_number").first()

    if not truck:
        return Response(
            {"detail": "Please assign or select a truck for this driver first."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    title = (request.data.get("title") or "").strip()
    if not title:
        return Response({"detail": "Trip / Log title is required."}, status=status.HTTP_400_BAD_REQUEST)

    origin = (request.data.get("origin") or "").strip()
    destination = (request.data.get("destination") or "").strip()
    if not origin:
        return Response({"detail": "Origin is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not destination:
        return Response({"detail": "Destination is required."}, status=status.HTTP_400_BAD_REQUEST)

    notes = (request.data.get("notes") or "").strip()
    if len(notes) < 3:
        return Response({"detail": "Notes are required (at least 3 characters)."}, status=status.HTTP_400_BAD_REQUEST)

    revenue, err = _parse_decimal(request.data.get("revenue_ngn"), "Revenue")
    if err:
        return Response({"detail": err}, status=status.HTTP_400_BAD_REQUEST)

    expense, err = _parse_decimal(request.data.get("expense_ngn", 0), "Fuel / Expenses")
    if err:
        return Response({"detail": err}, status=status.HTTP_400_BAD_REQUEST)

    custom_data, cerr = _parse_custom_data(company, request.data.get("custom_data"))
    if cerr:
        return Response({"detail": cerr}, status=status.HTTP_400_BAD_REQUEST)

    log_date = _parse_date(request.data.get("log_date")) or timezone.localdate()
    auto_approve_raw = request.data.get("auto_approve", True)
    auto_approve = auto_approve_raw in (True, "true", "True", "1", 1)

    log = DailyLog.objects.create(
        company=company,
        driver=driver,
        truck=truck,
        title=title[:140],
        origin=origin[:120],
        destination=destination[:120],
        log_date=log_date,
        revenue_ngn=revenue,
        expense_ngn=expense,
        notes=notes,
        custom_data=custom_data,
        status="APPROVED" if auto_approve else "PENDING",
        logged_by_admin=request.admin_user,
        reviewed_by=request.admin_user if auto_approve else None,
        reviewed_at=timezone.now() if auto_approve else None,
    )

    receipt_files = request.FILES.getlist("receipts") if hasattr(request, "FILES") else []
    for f in receipt_files:
        LogReceipt.objects.create(log=log, file=f, original_name=(getattr(f, "name", "") or "receipt.jpg")[:180])

    return Response({"log": DailyLogSerializer(log, context={"request": request}).data}, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@require_admin
def admin_logs(request):
    company = request.company
    filtered_qs, date_label = _filter_logs(company, request.query_params)
    all_company_qs = DailyLog.objects.filter(company=company)
    summary = _compute_summary(filtered_qs, all_company_qs)

    return Response(
        {
            "logs": DailyLogSerializer(filtered_qs[:200], many=True, context={"request": request}).data,
            "summary": summary,
            "date_label": date_label,
        }
    )


@api_view(["POST"])
@require_admin
def admin_review_log(request, log_id: int):
    log = (
        DailyLog.objects.select_related("driver", "truck")
        .prefetch_related("receipts")
        .filter(id=log_id, company=request.company)
        .first()
    )
    if not log:
        return Response({"detail": "Log not found."}, status=status.HTTP_404_NOT_FOUND)

    action = (request.data.get("action") or "").strip().lower()
    if action not in ("approve", "reject"):
        return Response({"detail": "Action must be 'approve' or 'reject'."}, status=status.HTTP_400_BAD_REQUEST)

    log.status = "APPROVED" if action == "approve" else "REJECTED"
    log.rejection_reason = (request.data.get("rejection_reason") or "").strip() if action == "reject" else ""
    log.reviewed_by = request.admin_user
    log.reviewed_at = timezone.now()
    log.save(update_fields=["status", "rejection_reason", "reviewed_by", "reviewed_at", "updated_at"])

    return Response({"log": DailyLogSerializer(log, context={"request": request}).data})


@api_view(["GET"])
@require_admin
def admin_export_pdf(request):
    company = request.company
    params = request.query_params.copy()
    params["status"] = "APPROVED"
    approved_qs, date_label = _filter_logs(company, params)
    summary = _compute_summary(approved_qs, DailyLog.objects.filter(company=company))

    pdf_bytes = generate_fleet_pdf(company, list(approved_qs[:500]), summary, date_label)
    filename = f"fleetlog-{company.company_code.lower()}-{timezone.localdate().isoformat()}.pdf"
    response = HttpResponse(pdf_bytes, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


@api_view(["POST"])
def paystack_webhook(request):
    sig = request.headers.get("x-paystack-signature", "")
    if not verify_paystack_signature(request.body, sig):
        return Response({"detail": "Invalid or unconfigured Paystack signature."}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except ValueError:
        return Response({"detail": "Invalid JSON payload."}, status=status.HTTP_400_BAD_REQUEST)

    ok, msg = handle_paystack_event(payload)
    return Response({"ok": ok, "message": msg}, status=status.HTTP_200_OK if ok else status.HTTP_400_BAD_REQUEST)


# =====================================================================
# DRIVER ENDPOINTS
# =====================================================================

@api_view(["POST"])
def driver_register(request):
    company_code = (request.data.get("company_code") or "").strip().upper()
    full_name = (request.data.get("full_name") or "").strip()
    email = (request.data.get("email") or "").strip().lower() or None
    phone = (request.data.get("phone") or "").strip()
    passcode = str(request.data.get("passcode") or "").strip()

    company = Company.objects.filter(company_code=company_code).first()
    if not company:
        return Response({"detail": "Company ID not found. Please check with your Fleet Admin."}, status=status.HTTP_404_NOT_FOUND)
    if not full_name:
        return Response({"detail": "Full name is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not phone:
        return Response({"detail": "Phone number is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not PASSCODE_RE.match(passcode):
        return Response({"detail": "Driver passcode must be exactly 4 digits."}, status=status.HTTP_400_BAD_REQUEST)
    if Driver.objects.filter(company=company, phone=phone).exists():
        return Response({"detail": "A driver with this phone number is already registered in this company."}, status=status.HTTP_400_BAD_REQUEST)
    if not company.is_paid_company and company.drivers.count() >= settings.FREE_TIER_MAX_DRIVERS:
        return Response(
            {
                "detail": (
                    f"This fleet has reached the Free plan limit of {settings.FREE_TIER_MAX_DRIVERS} drivers. "
                    "Ask your Fleet Admin to upgrade to Pro (₦50,000) for up to 10 drivers."
                ),
                "code": "FREE_TIER_DRIVER_LIMIT",
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    driver = Driver(company=company, full_name=full_name, email=email, phone=phone)
    driver.set_passcode(passcode)
    driver.save()

    token = create_token("driver", driver.id, company.id)
    return Response({"token": token, "driver": DriverSerializer(driver).data}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
def driver_login(request):
    company_code = (request.data.get("company_code") or "").strip().upper()
    phone = (request.data.get("phone") or "").strip()
    passcode = str(request.data.get("passcode") or "").strip()

    company = Company.objects.filter(company_code=company_code).first()
    if not company:
        return Response({"detail": "Company ID not found."}, status=status.HTTP_404_NOT_FOUND)

    driver = (
        Driver.objects.select_related("company")
        .prefetch_related("assigned_trucks")
        .filter(company=company, phone=phone)
        .first()
    )
    if not driver or not driver.verify_passcode(passcode):
        return Response({"detail": "Invalid phone number or 4-digit passcode."}, status=status.HTTP_401_UNAUTHORIZED)

    token = create_token("driver", driver.id, company.id)
    return Response({"token": token, "driver": DriverSerializer(driver).data})


@api_view(["GET"])
@require_driver
def driver_me(request):
    fields = CustomLogField.objects.filter(company=request.company, is_active=True)
    return Response(
        {
            "driver": DriverSerializer(request.driver_user).data,
            "custom_fields": CustomLogFieldSerializer(fields, many=True).data,
        }
    )


@api_view(["GET"])
@require_driver
def driver_unassigned_trucks(request):
    trucks = Truck.objects.filter(company=request.company, is_assigned=False).order_by("plate_number")
    return Response(
        {
            "trucks": TruckSerializer(trucks, many=True).data,
            "colors": [c[0] for c in TRUCK_COLOR_CHOICES],
        }
    )


@api_view(["POST"])
@require_driver
def driver_claim_truck(request):
    driver = request.driver_user
    if driver.assigned_trucks.exists():
        return Response(
            {"detail": "You have already claimed a truck. Only a Fleet Admin can assign additional trucks or reset this."},
            status=status.HTTP_409_CONFLICT,
        )

    truck_id = request.data.get("truck_id")
    color = (request.data.get("color") or "").strip().title()
    if color not in VALID_COLORS:
        return Response({"detail": "Please select a valid truck color."}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        truck = (
            Truck.objects.select_for_update()
            .filter(id=truck_id, company=request.company, is_assigned=False)
            .first()
        )
        if not truck:
            return Response(
                {"detail": "This truck is no longer available. Please pick another unassigned truck."},
                status=status.HTTP_409_CONFLICT,
            )

        truck.color = color
        truck.assigned_driver = driver
        truck.assigned_at = timezone.now()
        truck.save()

    return Response({"driver": DriverSerializer(driver).data})


def _resolve_driver_truck(driver: Driver, truck_id_raw) -> tuple[Truck | None, str | None]:
    assigned = list(driver.assigned_trucks.order_by("plate_number"))
    if not assigned:
        return None, "You must claim or be assigned a truck before submitting daily logs."

    if truck_id_raw is not None and str(truck_id_raw).strip() != "":
        try:
            tid = int(truck_id_raw)
        except (TypeError, ValueError):
            return None, "Invalid truck selection."
        match = next((t for t in assigned if t.id == tid), None)
        if not match:
            return None, "That truck is not assigned to your account."
        return match, None

    return assigned[0], None


def _create_single_driver_log(
    driver: Driver,
    payload: dict,
    files: list | None = None,
) -> tuple[DailyLog | None, str | None, bool]:
    offline_id = (payload.get("client_offline_id") or "").strip() or None
    if offline_id:
        existing = DailyLog.objects.prefetch_related("receipts").filter(client_offline_id=offline_id, driver=driver).first()
        if existing:
            return existing, None, False

    truck, err = _resolve_driver_truck(driver, payload.get("truck_id"))
    if err:
        return None, err, False

    title = (payload.get("title") or "").strip()
    if not title:
        return None, "Log title is required (e.g. Lagos to Ibadan Trip).", False

    origin = (payload.get("origin") or "").strip()
    destination = (payload.get("destination") or "").strip()
    if not origin:
        return None, "Origin is required.", False
    if not destination:
        return None, "Destination is required.", False

    notes = (payload.get("notes") or "").strip()
    if len(notes) < 3:
        return None, "Notes are required — describe the route, fuel stop, or expenses.", False

    revenue, err = _parse_decimal(payload.get("revenue_ngn"), "Revenue")
    if err:
        return None, err, False

    expense, err = _parse_decimal(payload.get("expense_ngn", 0), "Fuel / Expenses")
    if err:
        return None, err, False

    custom_data, cerr = _parse_custom_data(driver.company, payload.get("custom_data"))
    if cerr:
        return None, cerr, False

    log_date = _parse_date(payload.get("log_date")) or timezone.localdate()

    log = DailyLog.objects.create(
        company=driver.company,
        driver=driver,
        truck=truck,
        title=title[:140],
        origin=origin[:120],
        destination=destination[:120],
        log_date=log_date,
        revenue_ngn=revenue,
        expense_ngn=expense,
        notes=notes,
        custom_data=custom_data,
        status="PENDING",
        client_offline_id=offline_id,
    )

    if files:
        for f in files:
            LogReceipt.objects.create(log=log, file=f, original_name=(getattr(f, "name", "") or "receipt.jpg")[:180])

    return log, None, True


@api_view(["GET", "POST"])
@parser_classes([MultiPartParser, FormParser, JSONParser])
@require_driver
def driver_logs(request):
    driver = request.driver_user
    if request.method == "GET":
        logs = (
            DailyLog.objects.select_related("driver", "truck")
            .prefetch_related("receipts")
            .filter(driver=driver)[:60]
        )
        return Response({"logs": DailyLogSerializer(logs, many=True, context={"request": request}).data})

    receipt_files = request.FILES.getlist("receipts") if hasattr(request, "FILES") else []
    log, err, created = _create_single_driver_log(driver, request.data, files=receipt_files)
    if err:
        return Response({"detail": err}, status=status.HTTP_400_BAD_REQUEST)
    return Response(
        {
            "log": DailyLogSerializer(log, context={"request": request}).data,
            "duplicate_ignored": not created,
        },
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(["POST"])
@parser_classes([MultiPartParser, FormParser])
@require_driver
def driver_upload_receipts(request, log_id: int):
    log = DailyLog.objects.filter(id=log_id, driver=request.driver_user).first()
    if not log:
        return Response({"detail": "Log not found."}, status=status.HTTP_404_NOT_FOUND)
    files = request.FILES.getlist("receipts")
    if not files:
        return Response({"detail": "Please attach at least one receipt file."}, status=status.HTTP_400_BAD_REQUEST)
    for f in files:
        LogReceipt.objects.create(log=log, file=f, original_name=(getattr(f, "name", "") or "receipt.jpg")[:180])
    return Response({"log": DailyLogSerializer(log, context={"request": request}).data}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@require_driver
def driver_sync_logs(request):
    driver = request.driver_user
    items = request.data.get("logs")
    if not isinstance(items, list):
        return Response({"detail": "Expected a 'logs' list."}, status=status.HTTP_400_BAD_REQUEST)

    synced = []
    errors = []
    for item in items:
        log, err, _created = _create_single_driver_log(driver, item or {})
        if err:
            errors.append({"client_offline_id": (item or {}).get("client_offline_id"), "detail": err})
        elif log:
            synced.append(log)

    return Response(
        {
            "synced_count": len(synced),
            "synced_offline_ids": [l.client_offline_id for l in synced if l.client_offline_id],
            "logs": DailyLogSerializer(synced, many=True, context={"request": request}).data,
            "errors": errors,
        }
    )
