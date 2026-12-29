from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from api.models import AdminUser, Company, DailyLog, Driver, Truck


class Command(BaseCommand):
    help = "Seed demo fleet company, admin, trucks, drivers, and daily logs."

    def handle(self, *args, **options):
        company, _ = Company.objects.get_or_create(
            company_code="TRK-4821",
            defaults={"name": "Apex Haulage & Logistics", "is_paid_company": True},
        )
        if not company.is_paid_company:
            company.is_paid_company = True
            company.save(update_fields=["is_paid_company"])

        admin, created = AdminUser.objects.get_or_create(
            email="admin@demo.fleet",
            defaults={"company": company, "phone": "08021234567", "pin_hash": ""},
        )
        if created or not admin.pin_hash:
            admin.set_pin("1234")
            admin.save()

        driver1, d1_created = Driver.objects.get_or_create(
            company=company,
            phone="08030001111",
            defaults={"full_name": "Emeka Okafor", "email": "emeka@demo.fleet", "passcode_hash": ""},
        )
        if d1_created or not driver1.passcode_hash:
            driver1.set_passcode("1234")
            driver1.save()

        driver2, d2_created = Driver.objects.get_or_create(
            company=company,
            phone="08030002222",
            defaults={"full_name": "Musa Ibrahim", "email": "musa@demo.fleet", "passcode_hash": ""},
        )
        if d2_created or not driver2.passcode_hash:
            driver2.set_passcode("1234")
            driver2.save()

        # Assign 2 trucks to driver1 so toggling between vehicles works out of the box!
        truck_specs = [
            ("KJA-482-AA", "Red", driver1),
            ("APP-915-XB", "Blue", driver1),
            ("EKY-204-YC", None, None),
            ("LND-771-KD", None, None),
        ]
        trucks = {}
        for plate, color, drv in truck_specs:
            t, _ = Truck.objects.get_or_create(
                company=company,
                plate_number=plate,
                defaults={
                    "color": color,
                    "assigned_driver": drv,
                    "assigned_at": timezone.now() if drv else None,
                },
            )
            if t.assigned_driver_id is None and drv is not None:
                t.assigned_driver = drv
                t.color = color
                t.assigned_at = timezone.now()
                t.save()
            trucks[plate] = t

        today = timezone.localdate()
        sample_logs = [
            (driver1, trucks["KJA-482-AA"], today, "Lagos to Ibadan Cement", Decimal("185000.00"), Decimal("48000.00"), "Delivered 600 bags, diesel at Ore", "PENDING"),
            (driver1, trucks["APP-915-XB"], today - timedelta(days=1), "Apapa Container Drop", Decimal("240000.00"), Decimal("65000.00"), "Cleared gate pass, full diesel fill", "APPROVED"),
            (driver1, trucks["KJA-482-AA"], today - timedelta(days=2), "Shagamu Depot Return", Decimal("195000.00"), Decimal("52000.00"), "Return haulage + toll fees", "APPROVED"),
            (driver1, trucks["KJA-482-AA"], today - timedelta(days=3), "Tire Repair + Diesel", Decimal("120000.00"), Decimal("75000.00"), "Replaced rear left tire + fuel", "REJECTED"),
        ]
        if not DailyLog.objects.filter(company=company).exists():
            for drv, trk, dt, title, rev, exp, note, stat in sample_logs:
                DailyLog.objects.create(
                    company=company,
                    driver=drv,
                    truck=trk,
                    title=title,
                    log_date=dt,
                    revenue_ngn=rev,
                    expense_ngn=exp,
                    notes=note,
                    status=stat,
                    rejection_reason="Please attach tire receipt photo." if stat == "REJECTED" else "",
                    reviewed_by=admin if stat != "PENDING" else None,
                    reviewed_at=timezone.now() if stat != "PENDING" else None,
                )

        self.stdout.write(self.style.SUCCESS("Seeded FleetLog demo data!"))
        self.stdout.write("  Company ID : TRK-4821 (Apex Haulage & Logistics)")
        self.stdout.write("  Admin Login: admin@demo.fleet | PIN: 1234")
        self.stdout.write("  Driver 1   : 08030001111 | Passcode: 1234 (2 trucks: KJA-482-AA Red, APP-915-XB Blue)")
        self.stdout.write("  Driver 2   : 08030002222 | Passcode: 1234 (Unassigned — ready to claim)")
