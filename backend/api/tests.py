from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from api.models import Company, DailyLog, LogReceipt, Truck


class FleetApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_full_admin_and_driver_workflow_with_multi_truck_and_receipts(self):
        # 1. Admin registers
        reg = self.client.post(
            "/api/admin/register/",
            {"company_name": "Test Haulage", "email": "boss@testhaul.ng", "pin": "4321"},
            format="json",
        )
        self.assertEqual(reg.status_code, 201)
        admin_token = reg.data["token"]
        company_code = reg.data["admin"]["company"]["company_code"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")

        # 2. Free tier allows 2 trucks, blocks 3rd
        add = self.client.post("/api/admin/trucks/", {"plate_numbers": "KJA-111-AA\nAPP-222-BB"}, format="json")
        self.assertEqual(add.status_code, 201)
        truck1_id = add.data["created"][0]["id"]
        truck2_id = add.data["created"][1]["id"]
        self.assertEqual(self.client.post("/api/admin/trucks/", {"plate_number": "EKY-333-CC"}, format="json").status_code, 403)

        # 3. Driver registers & claims truck 1 once
        self.client.credentials()
        dreg = self.client.post(
            "/api/driver/register/",
            {"company_code": company_code, "full_name": "Sadiq Bello", "phone": "08099998888", "passcode": "5678"},
            format="json",
        )
        self.assertEqual(dreg.status_code, 201)
        driver_id = dreg.data["driver"]["id"]
        driver_token = dreg.data["token"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {driver_token}")
        self.assertEqual(self.client.post("/api/driver/claim-truck/", {"truck_id": truck1_id, "color": "Green"}, format="json").status_code, 200)
        self.assertTrue(Truck.objects.get(id=truck1_id).is_assigned)
        self.assertEqual(self.client.post("/api/driver/claim-truck/", {"truck_id": truck2_id, "color": "Red"}, format="json").status_code, 409)

        # 4. Admin assigns 2nd truck to same driver
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        assign2 = self.client.post(
            f"/api/admin/trucks/{truck2_id}/assign/",
            {"driver_id": driver_id, "color": "Yellow"},
            format="json",
        )
        self.assertEqual(assign2.status_code, 200)

        # 5. Driver submits log with missing title/notes -> 400
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {driver_token}")
        bad = self.client.post(
            "/api/driver/logs/",
            {"revenue_ngn": "100000", "expense_ngn": "20000"},
            format="json",
        )
        self.assertEqual(bad.status_code, 400)

        # 6. Driver submits log on 2nd truck with title, required notes, and 2 receipt files!
        r1 = SimpleUploadedFile("diesel1.jpg", b"fake-jpeg-1", content_type="image/jpeg")
        r2 = SimpleUploadedFile("toll2.jpg", b"fake-jpeg-2", content_type="image/jpeg")
        good = self.client.post(
            "/api/driver/logs/",
            {
                "truck_id": str(truck2_id),
                "title": "Lagos to Abuja Haul",
                "origin": "Lagos",
                "destination": "Abuja",
                "log_date": "2026-12-28",
                "revenue_ngn": "200000",
                "expense_ngn": "55000",
                "notes": "Filled diesel at Lokoja station and paid tolls",
                "client_offline_id": "offline-test-multi-1",
                "receipts": [r1, r2],
            },
            format="multipart",
        )
        self.assertEqual(good.status_code, 201)
        self.assertEqual(LogReceipt.objects.count(), 2)
        self.assertEqual(good.data["log"]["plate_number"], "APP-222-BB")
        self.assertEqual(Decimal(good.data["log"]["net_profit_ngn"]), Decimal("145000.00"))

        # 7. Duplicate offline sync is idempotent
        dup = self.client.post(
            "/api/driver/logs/sync/",
            {
                "logs": [
                    {
                        "truck_id": truck2_id,
                        "title": "Lagos to Abuja Haul",
                        "origin": "Lagos",
                        "destination": "Abuja",
                        "revenue_ngn": "200000",
                        "expense_ngn": "55000",
                        "notes": "Filled diesel at Lokoja station",
                        "client_offline_id": "offline-test-multi-1",
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(dup.status_code, 200)
        self.assertEqual(DailyLog.objects.count(), 1)

        # 8. Admin approves log & exports PDF
        log_id = good.data["log"]["id"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        self.assertEqual(self.client.post(f"/api/admin/logs/{log_id}/review/", {"action": "approve"}, format="json").status_code, 200)
        pdf = self.client.get("/api/admin/logs/export-pdf/?range=all")
        self.assertEqual(pdf.status_code, 200)
        self.assertTrue(pdf.content.startswith(b"%PDF"))

        # 9. Admin marks company paid and can add 3rd truck
        comp = Company.objects.get(company_code=company_code)
        comp.is_paid_company = True
        comp.save()
        self.assertEqual(self.client.post("/api/admin/trucks/", {"plate_number": "EKY-333-CC"}, format="json").status_code, 201)

    def test_free_tier_driver_limit(self):
        reg = self.client.post(
            "/api/admin/register/",
            {"company_name": "TwoDriverCo", "email": "two@drivers.ng", "pin": "1234"},
            format="json",
        )
        code = reg.data["admin"]["company"]["company_code"]
        self.assertEqual(
            self.client.post("/api/driver/register/", {"company_code": code, "full_name": "D1", "phone": "0801", "passcode": "1111"}, format="json").status_code,
            201,
        )
        self.assertEqual(
            self.client.post("/api/driver/register/", {"company_code": code, "full_name": "D2", "phone": "0802", "passcode": "2222"}, format="json").status_code,
            201,
        )
        third = self.client.post(
            "/api/driver/register/",
            {"company_code": code, "full_name": "D3", "phone": "0803", "passcode": "3333"},
            format="json",
        )
        self.assertEqual(third.status_code, 403)
        self.assertEqual(third.data["code"], "FREE_TIER_DRIVER_LIMIT")

    def test_custom_fields_and_admin_log_for_nokia_driver(self):
        reg = self.client.post(
            "/api/admin/register/",
            {"company_name": "NokiaFleet", "email": "dad@nokiafleet.ng", "pin": "1234"},
            format="json",
        )
        token = reg.data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

        # Add truck + add Nokia driver directly from admin portal
        t_res = self.client.post("/api/admin/trucks/", {"plate_number": "KJA-999-ZZ"}, format="json")
        truck_id = t_res.data["created"][0]["id"]

        d_res = self.client.post(
            "/api/admin/drivers/",
            {"full_name": "Baba Tunde", "phone": "08055556666", "truck_id": truck_id},
            format="json",
        )
        self.assertEqual(d_res.status_code, 201)
        driver_id = d_res.data["driver"]["id"]

        # Admin adds a required custom field "Load / Cargo"
        cf_res = self.client.post(
            "/api/admin/custom-fields/",
            {"label": "Load / Cargo", "field_type": "text", "is_required": True},
            format="json",
        )
        self.assertEqual(cf_res.status_code, 201)
        field_key = cf_res.data["custom_field"]["field_key"]

        # Missing required custom field -> 400
        missing_cf = self.client.post(
            "/api/admin/logs/create-for-driver/",
            {
                "driver_id": driver_id,
                "truck_id": truck_id,
                "title": "Ibadan Cement Run",
                "origin": "Lagos",
                "destination": "Ibadan",
                "revenue_ngn": "180000",
                "expense_ngn": "40000",
                "notes": "Called in from Ore junction",
            },
            format="json",
        )
        self.assertEqual(missing_cf.status_code, 400)

        # With required custom field + auto_approve=True -> 201 APPROVED
        ok_res = self.client.post(
            "/api/admin/logs/create-for-driver/",
            {
                "driver_id": driver_id,
                "truck_id": truck_id,
                "title": "Ibadan Cement Run",
                "origin": "Lagos",
                "destination": "Ibadan",
                "revenue_ngn": "180000",
                "expense_ngn": "40000",
                "notes": "Called in from Ore junction",
                "custom_data": {field_key: "600 bags Dangote cement"},
                "auto_approve": True,
            },
            format="json",
        )
        self.assertEqual(ok_res.status_code, 201)
        self.assertEqual(ok_res.data["log"]["status"], "APPROVED")
        self.assertEqual(ok_res.data["log"]["custom_data"]["Load / Cargo"], "600 bags Dangote cement")
        self.assertEqual(ok_res.data["log"]["logged_by_admin_email"], "dad@nokiafleet.ng")
