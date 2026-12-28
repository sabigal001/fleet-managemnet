from rest_framework import serializers

from .models import AdminUser, Company, DailyLog, Driver, Truck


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
            "assigned_driver_name",
            "assigned_driver_phone",
            "created_at",
        ]

    def get_assigned_driver_name(self, obj):
        driver = getattr(obj, "assigned_driver", None)
        return driver.full_name if driver else None

    def get_assigned_driver_phone(self, obj):
        driver = getattr(obj, "assigned_driver", None)
        return driver.phone if driver else None


class DriverSerializer(serializers.ModelSerializer):
    company_code = serializers.CharField(source="company.company_code", read_only=True)
    company_name = serializers.CharField(source="company.name", read_only=True)
    assigned_truck = TruckSerializer(read_only=True)

    class Meta:
        model = Driver
        fields = [
            "id",
            "full_name",
            "email",
            "phone",
            "company_code",
            "company_name",
            "assigned_truck",
            "created_at",
        ]


class DailyLogSerializer(serializers.ModelSerializer):
    driver_name = serializers.CharField(source="driver.full_name", read_only=True)
    driver_phone = serializers.CharField(source="driver.phone", read_only=True)
    plate_number = serializers.CharField(source="truck.plate_number", read_only=True)
    truck_color = serializers.CharField(source="truck.color", read_only=True)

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
            "log_date",
            "revenue_ngn",
            "expense_ngn",
            "net_profit_ngn",
            "notes",
            "status",
            "rejection_reason",
            "client_offline_id",
            "reviewed_at",
            "created_at",
        ]
