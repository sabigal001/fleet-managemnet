from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.health_check, name="health"),
    # Admin
    path("admin/register/", views.admin_register, name="admin-register"),
    path("admin/login/", views.admin_login, name="admin-login"),
    path("admin/me/", views.admin_me, name="admin-me"),
    path("admin/trucks/", views.admin_trucks, name="admin-trucks"),
    path("admin/trucks/<int:truck_id>/assign/", views.admin_assign_truck, name="admin-assign-truck"),
    path("admin/trucks/<int:truck_id>/reset/", views.admin_reset_truck, name="admin-reset-truck"),
    path("admin/trucks/<int:truck_id>/", views.admin_delete_truck, name="admin-delete-truck"),
    path("admin/drivers/", views.admin_drivers, name="admin-drivers"),
    path("admin/custom-fields/", views.admin_custom_fields, name="admin-custom-fields"),
    path("admin/custom-fields/<int:field_id>/", views.admin_custom_field_detail, name="admin-custom-field-detail"),
    path("admin/logs/", views.admin_logs, name="admin-logs"),
    path("admin/logs/create-for-driver/", views.admin_create_log_for_driver, name="admin-create-log-for-driver"),
    path("admin/logs/<int:log_id>/review/", views.admin_review_log, name="admin-review-log"),
    path("admin/logs/export-pdf/", views.admin_export_pdf, name="admin-export-pdf"),
    # Webhooks
    path("webhooks/paystack/", views.paystack_webhook, name="paystack-webhook"),
    # Driver
    path("driver/register/", views.driver_register, name="driver-register"),
    path("driver/login/", views.driver_login, name="driver-login"),
    path("driver/me/", views.driver_me, name="driver-me"),
    path("driver/unassigned-trucks/", views.driver_unassigned_trucks, name="driver-unassigned-trucks"),
    path("driver/claim-truck/", views.driver_claim_truck, name="driver-claim-truck"),
    path("driver/logs/", views.driver_logs, name="driver-logs"),
    path("driver/logs/<int:log_id>/receipts/", views.driver_upload_receipts, name="driver-upload-receipts"),
    path("driver/logs/sync/", views.driver_sync_logs, name="driver-sync-logs"),
]
