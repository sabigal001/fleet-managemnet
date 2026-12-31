import secrets
from decimal import Decimal

from django.contrib.auth.hashers import check_password, make_password
from django.db import models
from django.utils import timezone


def generate_company_code() -> str:
    """Generate a unique random 3-letter prefix + 4-digit company ID (e.g. KXP-8392)."""
    letters = "ABCDEFGHJKLMNPQRSTUVWXYZ"  # excludes ambiguous I/O
    for _ in range(50):
        prefix = "".join(secrets.choice(letters) for _ in range(3))
        digits = f"{secrets.randbelow(10000):04d}"
        code = f"{prefix}-{digits}"
        if not Company.objects.filter(company_code=code).exists():
            return code
    prefix = "".join(secrets.choice(letters) for _ in range(4))
    digits = f"{secrets.randbelow(100000):05d}"
    return f"{prefix}-{digits}"


TRUCK_COLOR_CHOICES = [
    ("Red", "Red"),
    ("Blue", "Blue"),
    ("Yellow", "Yellow"),
    ("Green", "Green"),
    ("White", "White"),
    ("Black", "Black"),
]

LOG_STATUS_CHOICES = [
    ("PENDING", "Pending"),
    ("APPROVED", "Approved"),
    ("REJECTED", "Rejected"),
]

CUSTOM_FIELD_TYPE_CHOICES = [
    ("text", "Text"),
    ("number", "Number"),
    ("boolean", "Yes / No"),
]


class Company(models.Model):
    name = models.CharField(max_length=150)
    company_code = models.CharField(max_length=16, unique=True, db_index=True, editable=False)
    is_paid_company = models.BooleanField(
        default=False,
        help_text="Toggle ON to remove the free-tier truck limit for this fleet company.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "Companies"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.company_code:
            self.company_code = generate_company_code()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.company_code})"


class AdminUser(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="admins")
    email = models.EmailField(unique=True, db_index=True)
    phone = models.CharField(max_length=32, blank=True, default="")
    pin_hash = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def set_pin(self, raw_pin: str) -> None:
        self.pin_hash = make_password(raw_pin)

    def verify_pin(self, raw_pin: str) -> bool:
        return check_password(raw_pin, self.pin_hash)

    def __str__(self):
        return f"{self.email} [{self.company.company_code}]"


class Driver(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="drivers")
    full_name = models.CharField(max_length=150)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=32, db_index=True)
    passcode_hash = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("company", "phone")
        ordering = ["full_name"]

    def set_passcode(self, raw_passcode: str) -> None:
        self.passcode_hash = make_password(raw_passcode)

    def verify_passcode(self, raw_passcode: str) -> bool:
        return check_password(raw_passcode, self.passcode_hash)

    def __str__(self):
        return f"{self.full_name} ({self.phone})"


class Truck(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="trucks")
    plate_number = models.CharField(max_length=32, db_index=True)
    color = models.CharField(max_length=20, choices=TRUCK_COLOR_CHOICES, blank=True, null=True)
    is_assigned = models.BooleanField(default=False)
    assigned_driver = models.ForeignKey(
        Driver,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="assigned_trucks",
    )
    assigned_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("company", "plate_number")
        ordering = ["plate_number"]

    def save(self, *args, **kwargs):
        self.plate_number = self.plate_number.strip().upper()
        self.is_assigned = self.assigned_driver_id is not None
        super().save(*args, **kwargs)

    def __str__(self):
        color_part = f" ({self.color})" if self.color else ""
        return f"{self.plate_number}{color_part} - {self.company.company_code}"


class DailyLog(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="logs")
    driver = models.ForeignKey(Driver, on_delete=models.CASCADE, related_name="logs")
    truck = models.ForeignKey(Truck, on_delete=models.CASCADE, related_name="logs")
    title = models.CharField(max_length=140, blank=True, default="")
    origin = models.CharField(max_length=120, blank=True, default="")
    destination = models.CharField(max_length=120, blank=True, default="")
    log_date = models.DateField(default=timezone.localdate, db_index=True)
    revenue_ngn = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    expense_ngn = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    net_profit_ngn = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    notes = models.TextField(blank=True, default="")
    custom_data = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=16, choices=LOG_STATUS_CHOICES, default="PENDING", db_index=True)
    rejection_reason = models.TextField(blank=True, default="")
    client_offline_id = models.CharField(max_length=80, blank=True, null=True, unique=True)
    logged_by_admin = models.ForeignKey(
        AdminUser,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="submitted_logs",
    )
    reviewed_by = models.ForeignKey(
        AdminUser,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="reviewed_logs",
    )
    reviewed_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-log_date", "-created_at"]

    def save(self, *args, **kwargs):
        self.net_profit_ngn = (self.revenue_ngn or Decimal("0.00")) - (self.expense_ngn or Decimal("0.00"))
        super().save(*args, **kwargs)

    def __str__(self):
        label = self.title or self.truck.plate_number
        return f"{label} | {self.log_date} | {self.status}"


class CustomLogField(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="custom_fields")
    label = models.CharField(max_length=80)
    field_key = models.CharField(max_length=80)
    field_type = models.CharField(max_length=16, choices=CUSTOM_FIELD_TYPE_CHOICES, default="text")
    is_required = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("company", "field_key")
        ordering = ["sort_order", "id"]

    def __str__(self):
        return f"{self.label} ({self.company.company_code})"


class LogReceipt(models.Model):
    log = models.ForeignKey(DailyLog, on_delete=models.CASCADE, related_name="receipts")
    file = models.FileField(upload_to="receipts/%Y/%m/")
    original_name = models.CharField(max_length=180, blank=True, default="")
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["uploaded_at"]

    def __str__(self):
        return f"Receipt #{self.id} for Log #{self.log_id}"
