from rest_framework import serializers

from .models import AdminUser, Company, CustomLogField, DailyLog, Driver, LogReceipt, Truck


class CompanySerializer(serializers.ModelSerializer):
    truck_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Company
        fields = ["id", "name", "company_code", "is_paid_company", "created_at", "truck_count"]


class AdminUserSerializer(serializers.ModelSerializer):
    company = CompanySerializer(read_only=True)

    class Meta:
        model = AdminUser
        fields = ["id", "email", "phone", "company", "created_at"]


class TruckSerializer(serializers.ModelSerializer):
    assigned_driver_id = serializers.IntegerField(read_only=True, allow_null=True)
    assigned_driver_name = serializers.SerializerMethodField()
    assigned_driver_phone = serializers.SerializerMethodField()

    class Meta:
        model = Truck
        fields = [
            "id",
            "plate_number",
            "color",
            "is_assigned",
            "assigned_at",
            "assigned_driver_id",
            "assigned_driver_name",
            "assigned_driver_phone",
            "created_at",
        ]

    def get_assigned_driver_name(self, obj):
        return obj.assigned_driver.full_name if obj.assigned_driver else None

    def get_assigned_driver_phone(self, obj):
        return obj.assigned_driver.phone if obj.assigned_driver else None


class CompactTruckSerializer(serializers.ModelSerializer):
    class Meta:
        model = Truck
        fields = ["id", "plate_number", "color", "is_assigned"]


class DriverSerializer(serializers.ModelSerializer):
    company_code = serializers.CharField(source="company.company_code", read_only=True)
    company_name = serializers.CharField(source="company.name", read_only=True)
    assigned_trucks = CompactTruckSerializer(many=True, read_only=True)
    assigned_truck = serializers.SerializerMethodField()

    class Meta:
        model = Driver
        fields = [
            "id",
            "full_name",
            "email",
            "phone",
            "company_code",
            "company_name",
            "assigned_trucks",
            "assigned_truck",
            "created_at",
        ]

    def get_assigned_truck(self, obj):
        first = obj.assigned_trucks.order_by("plate_number").first()
        return CompactTruckSerializer(first).data if first else None


class LogReceiptSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = LogReceipt
        fields = ["id", "url", "original_name", "uploaded_at"]

    def get_url(self, obj):
        if not obj.file:
            return ""
        request = self.context.get("request")
        if request is not None:
            return request.build_absolute_uri(obj.file.url)
        return obj.file.url


class CustomLogFieldSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomLogField
        fields = [
            "id",
            "label",
            "field_key",
            "field_type",
            "is_required",
            "is_active",
            "sort_order",
            "created_at",
        ]


class DailyLogSerializer(serializers.ModelSerializer):
    driver_name = serializers.CharField(source="driver.full_name", read_only=True)
    driver_phone = serializers.CharField(source="driver.phone", read_only=True)
    plate_number = serializers.CharField(source="truck.plate_number", read_only=True)
    truck_color = serializers.CharField(source="truck.color", read_only=True)
    receipts = LogReceiptSerializer(many=True, read_only=True)
    logged_by_admin_email = serializers.SerializerMethodField()

    class Meta:
        model = DailyLog
        fields = [
            "id",
            "driver",
            "driver_name",
            "driver_phone",
            "truck",
            "plate_number",
            "truck_color",
            "title",
            "origin",
            "destination",
            "log_date",
            "revenue_ngn",
            "expense_ngn",
            "net_profit_ngn",
            "notes",
            "custom_data",
            "status",
            "rejection_reason",
            "client_offline_id",
            "logged_by_admin",
            "logged_by_admin_email",
            "receipts",
            "reviewed_at",
            "created_at",
        ]

    def get_logged_by_admin_email(self, obj):
        return obj.logged_by_admin.email if obj.logged_by_admin else None
