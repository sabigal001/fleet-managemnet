from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from api.models import Company, DailyLog, Truck


class FleetApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_full_admin_and_driver_workflow_with_free_tier_and_pdf(self):
        # 1. Admin registers
        reg = self.client.post(
            "/api/admin/register/",
            {
                "company_name": "Test Haulage",
                "email": "boss@testhaul.ng",
                "phone": "08011112222",
                "pin": "4321",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, 201)
        admin_token = reg.data["token"]
        company_code = reg.data["admin"]["company"]["company_code"]
        self.assertTrue(company_code.startswith("TRK-"))

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")

        # 2. Free tier allows 2 trucks, blocks 3rd
        add = self.client.post(
            "/api/admin/trucks/",
            {"plate_numbers": "KJA-111-AA\nAPP-222-BB"},
            format="json",
        )
        self.assertEqual(add.status_code, 201)
        self.assertEqual(len(add.data["created"]), 2)
        truck_id = add.data["created"][0]["id"]

        blocked = self.client.post(
            "/api/admin/trucks/",
            {"plate_number": "EKY-333-CC"},
            format="json",
        )
        self.assertEqual(blocked.status_code, 403)

        # 3. Driver registers & claims truck ONCE
        self.client.credentials()
        dreg = self.client.post(
            "/api/driver/register/",
            {
                "company_code": company_code,
                "full_name": "Sadiq Bello",
                "phone": "08099998888",
                "passcode": "5678",
            },
            format="json",
        )
        self.assertEqual(dreg.status_code, 201)
        driver_token = dreg.data["token"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {driver_token}")
        claim = self.client.post(
            "/api/driver/claim-truck/",
            {"truck_id": truck_id, "color": "Green"},
            format="json",
        )
        self.assertEqual(claim.status_code, 200)
        self.assertTrue(Truck.objects.get(id=truck_id).is_assigned)

        # Second claim must fail with 409
        reclaim = self.client.post(
            "/api/driver/claim-truck/",
            {"truck_id": add.data["created"][1]["id"], "color": "Red"},
            format="json",
        )
        self.assertEqual(reclaim.status_code, 409)

        # 4. Offline sync endpoint creates logs idempotently
        sync = self.client.post(
            "/api/driver/logs/sync/",
            {
                "logs": [
                    {
                        "revenue_ngn": "100000",
                        "expense_ngn": "25000",
                        "notes": "Offline trip",
                        "client_offline_id": "offline-uuid-1",
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(sync.status_code, 200)
        self.assertEqual(sync.data["synced_count"], 1)

        # Duplicate offline sync must NOT double-insert
        self.client.post(
            "/api/driver/logs/sync/",
            {
                "logs": [
                    {
                        "revenue_ngn": "100000",
                        "expense_ngn": "25000",
                        "notes": "Offline trip",
                        "client_offline_id": "offline-uuid-1",
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(DailyLog.objects.count(), 1)
        log = DailyLog.objects.first()
        self.assertEqual(log.net_profit_ngn, Decimal("75000.00"))

        # 5. Admin approves log & exports PDF
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        approve = self.client.post(f"/api/admin/logs/{log.id}/review/", {"action": "approve"}, format="json")
        self.assertEqual(approve.status_code, 200)
        self.assertEqual(approve.data["log"]["status"], "APPROVED")

        pdf = self.client.get("/api/admin/logs/export-pdf/?range=all")
        self.assertEqual(pdf.status_code, 200)
        self.assertEqual(pdf["Content-Type"], "application/pdf")
        self.assertTrue(pdf.content.startswith(b"%PDF"))

        # 6. Admin marks company paid and can add 3rd truck
        comp = Company.objects.get(company_code=company_code)
        comp.is_paid_company = True
        comp.save()
        add_third = self.client.post("/api/admin/trucks/", {"plate_number": "EKY-333-CC"}, format="json")
        self.assertEqual(add_third.status_code, 201)
