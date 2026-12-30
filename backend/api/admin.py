from django.contrib import admin

from .models import AdminUser, Company, CustomLogField, DailyLog, Driver, LogReceipt, Truck


class LogReceiptInline(admin.TabularInline):
    model = LogReceipt
    extra = 0
    readonly_fields = ("uploaded_at",)


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ("name", "company_code", "is_paid_company", "truck_count", "driver_count", "created_at")
    list_editable = ("is_paid_company",)
    search_fields = ("name", "company_code")
    list_filter = ("is_paid_company",)
    readonly_fields = ("company_code", "created_at")

    def truck_count(self, obj):
        return obj.trucks.count()

    def driver_count(self, obj):
        return obj.drivers.count()


@admin.register(AdminUser)
class AdminUserAdmin(admin.ModelAdmin):
    list_display = ("email", "company", "phone", "created_at")
    search_fields = ("email", "company__name", "company__company_code")
    readonly_fields = ("pin_hash", "created_at")


@admin.register(Truck)
class TruckAdmin(admin.ModelAdmin):
    list_display = ("plate_number", "company", "color", "is_assigned", "assigned_driver", "assigned_at")
    list_filter = ("is_assigned", "color", "company")
    search_fields = ("plate_number", "company__company_code", "assigned_driver__full_name")


@admin.register(Driver)
class DriverAdmin(admin.ModelAdmin):
    list_display = ("full_name", "phone", "company", "truck_count", "created_at")
    list_filter = ("company",)
    search_fields = ("full_name", "phone", "company__company_code")
    readonly_fields = ("passcode_hash", "created_at")

    def truck_count(self, obj):
        return obj.assigned_trucks.count()


@admin.register(CustomLogField)
class CustomLogFieldAdmin(admin.ModelAdmin):
    list_display = ("label", "field_key", "field_type", "is_required", "is_active", "company")
    list_filter = ("field_type", "is_active", "company")
    search_fields = ("label", "company__company_code")


@admin.register(DailyLog)
class DailyLogAdmin(admin.ModelAdmin):
    list_display = (
        "log_date",
        "title",
        "truck",
        "driver",
        "revenue_ngn",
        "expense_ngn",
        "net_profit_ngn",
        "status",
        "company",
    )
    list_filter = ("status", "log_date", "company")
    search_fields = ("title", "truck__plate_number", "driver__full_name", "company__company_code")
    inlines = [LogReceiptInline]
