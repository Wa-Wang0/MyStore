from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse

from .models import Category, Order, Product


class StoreAdminTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_superuser("reviewer", password="test-only-password")
        cls.category = Category.objects.create(name="Coffee")
        cls.product = Product.objects.create(
            name="Cold Brew", category=cls.category, price_cents=12000, stock=10,
            image_url="/images/placeholder.svg", description="Chilled coffee.",
        )

    def setUp(self):
        cache.clear()  # order creation is throttled; keep tests independent

    def sign_in(self):
        self.client.force_login(self.admin)

    def place_order(self, email="buyer@gmail.com", **details):
        payload = {
            "customer_name": "Sample Buyer", "email": email, "contact_number": "0917 123 4567",
            "delivery_address": "Sample delivery address", "payment_method": Order.Payment.COD,
            "items": [{"product_id": self.product.pk, "quantity": 2, "unit_price_cents": 12000}],
            **details,
        }
        response = self.client.post("/api/orders/", payload, content_type="application/json")
        self.assertEqual(response.status_code, 201, response.content)
        return Order.objects.get(order_number=response.json()["order_number"])

    def order_url(self, order):
        return reverse("store_admin:store_order_change", args=[order.pk])

    def move_order(self, order, new_status, previous_status=None):
        response = self.client.post(self.order_url(order), {
            "status": new_status, "previous_status": previous_status or order.status,
        }, follow=True)
        self.assertEqual(response.status_code, 200)
        order.refresh_from_db()
        return response

    def test_admin_login_and_logout_gate_store_routes(self):
        dashboard = reverse("store_admin:index")
        login_url = reverse("store_admin:login")
        response = self.client.get(reverse("store_admin:customers"))
        self.assertTrue(response.url.startswith(login_url))
        response = self.client.post(login_url, {
            "username": "reviewer", "password": "test-only-password", "next": dashboard,
        }, follow=True)
        self.assertContains(response, "Store overview")
        self.assertContains(response, "View customers")
        self.client.post(reverse("store_admin:logout"))
        self.assertEqual(self.client.get(dashboard).status_code, 302)

    def test_non_staff_account_cannot_reach_the_admin(self):
        shopper = get_user_model().objects.create_user("shopper", password="not-staff-pass")
        self.client.force_login(shopper)
        response = self.client.get(reverse("store_admin:index"))
        self.assertEqual(response.status_code, 302)
        self.assertTrue(response.url.startswith(reverse("store_admin:login")))

    def test_staff_without_order_permission_is_denied_customer_data(self):
        picker = get_user_model().objects.create_user(
            "picker", password="staff-no-perms", is_staff=True
        )
        self.place_order()
        self.client.force_login(picker)
        self.assertEqual(self.client.get(reverse("store_admin:customers")).status_code, 403)
        self.assertEqual(self.client.get(reverse("store_admin:store_order_changelist")).status_code, 403)

    def test_product_search_combines_category_and_displayed_status(self):
        pastry = Category.objects.create(name="Pastries")
        Product.objects.create(name="Cold Brew Cake", category=pastry, price_cents=8500, stock=2)
        Product.objects.create(name="Cold Brew Refill", category=self.category, price_cents=9500, stock=0)
        Product.objects.create(name="Cold Brew Sample", category=self.category, price_cents=8500, is_active=False)
        self.sign_in()
        changelist = reverse("store_admin:store_product_changelist")
        query = {"q": "coLD", "category__id__exact": self.category.pk}
        for status, name in (("active", "Cold Brew"), ("out", "Cold Brew Refill"), ("inactive", "Cold Brew Sample")):
            response = self.client.get(changelist, {**query, "display_status": status})
            self.assertEqual(response.status_code, 200)
            self.assertEqual([product.name for product in response.context["cl"].result_list], [name])

    def test_order_details_and_history_survive_product_edits(self):
        order = self.place_order()
        self.sign_in()
        self.product.name = "Renamed Coffee"
        self.product.price_cents = 15000
        self.product.save()
        self.assertContains(self.client.get(reverse("store_admin:store_order_changelist")), order.order_number)
        response = self.client.get(self.order_url(order))
        for label in ("Cold Brew", "PHP 120.00", "PHP 240.00", "Pending", "Sample delivery address"):
            self.assertContains(response, label)
        self.assertNotContains(response, "Renamed Coffee")

    def test_order_changelist_empty_state(self):
        self.sign_in()
        changelist = reverse("store_admin:store_order_changelist")
        self.assertContains(self.client.get(changelist), "No orders yet")
        self.place_order()
        response = self.client.get(changelist, {"status__exact": Order.Status.PREPARING})
        self.assertContains(response, "No orders match the current search or filters")
        self.assertContains(response, "Show all orders")

    def test_forward_transitions_and_completed_only_sales(self):
        first = self.place_order("BUYER@Gmail.com")
        self.place_order("buyer@gmail.com", customer_name="Latest Buyer", contact_number="0918 123 4567")
        cancelled = self.place_order("other@gmail.com")
        self.sign_in()
        self.assertContains(self.move_order(first, Order.Status.SHIPPED), "That status change is not allowed.")
        self.assertEqual(first.status, Order.Status.PENDING)
        for status in (Order.Status.CONFIRMED, Order.Status.PREPARING, Order.Status.SHIPPED, Order.Status.COMPLETED):
            self.assertContains(self.move_order(first, status), "Order status updated.")
            self.assertEqual(first.status, status)
        self.move_order(first, Order.Status.PENDING)
        self.assertEqual(first.status, Order.Status.COMPLETED)
        self.move_order(cancelled, Order.Status.CANCELLED)
        dashboard = self.client.get(reverse("store_admin:index"))
        self.assertEqual(dict(dashboard.context["metrics"]), {
            "Total products": 1, "Total orders": 3, "Pending orders": 1,
            "Completed orders": 1, "Total customers": 2, "Total sales": "PHP 240.00",
        })
        customers = self.client.get(reverse("store_admin:customers"))
        buyer = next(customer for customer in customers.context["customers"] if customer["email"] == "buyer@gmail.com")
        self.assertEqual((buyer["name"], buyer["phone"], buyer["orders"], buyer["completed_total"]),
                         ("Latest Buyer", "0918 123 4567", 2, "PHP 240.00"))

    def test_cancellation_restores_stock_once_and_rejects_stale_updates(self):
        order = self.place_order()
        self.sign_in()
        self.move_order(order, Order.Status.CONFIRMED)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 8)
        self.assertContains(self.move_order(order, Order.Status.CANCELLED), "Order status updated.")
        self.assertEqual(order.status, Order.Status.CANCELLED)
        self.assertTrue(order.stock_restored)
        self.assertContains(self.move_order(order, Order.Status.CANCELLED, Order.Status.CONFIRMED), "This order changed.")
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 10)

    def test_product_and_category_changes_flow_to_catalog_and_protect_references(self):
        self.place_order()
        self.sign_in()
        category_add = reverse("store_admin:store_category_add")
        response = self.client.post(category_add, {"name": "  cOfFeE "})
        self.assertContains(response, "A category with this name already exists.")
        self.assertEqual(self.client.post(category_add, {"name": "Specials"}).status_code, 302)
        category = Category.objects.get(name="Specials")
        category_change = reverse("store_admin:store_category_change", args=[category.pk])
        self.assertEqual(self.client.post(category_change, {"name": "Seasonal Specials"}).status_code, 302)

        payload = {
            "name": "New Blend", "description": "Sample description", "category": category.pk,
            "image_url": "/images/placeholder.svg", "price_php": "85.50", "stock": "4",
            "is_active": "on",
        }
        product_add = reverse("store_admin:store_product_add")
        for bad_fields in ({"price_php": "0"}, {"stock": "1.5"}):
            self.assertContains(self.client.post(product_add, {**payload, **bad_fields}), "errorlist")
        self.assertEqual(self.client.post(product_add, payload).status_code, 302)
        product = Product.objects.get(name="New Blend")
        detail_url = f"/api/products/{product.pk}/"
        self.assertEqual(self.client.get(detail_url).json()["price_cents"], 8550)
        self.assertEqual(self.client.get(detail_url).json()["category"]["name"], "Seasonal Specials")

        change_url = reverse("store_admin:store_product_change", args=[product.pk])
        self.assertEqual(self.client.post(change_url, {**payload, "price_php": "90.00", "stock": "0",
                                                      "description": "Updated description"}).status_code, 302)
        detail = self.client.get(detail_url).json()
        self.assertEqual((detail["price_cents"], detail["description"], detail["is_out_of_stock"]),
                         (9000, "Updated description", True))
        payload.pop("is_active")
        self.assertEqual(self.client.post(change_url, payload).status_code, 302)
        self.assertEqual(self.client.get(detail_url).status_code, 404)

        product_delete = reverse("store_admin:store_product_delete", args=[self.product.pk])
        self.assertContains(self.client.post(product_delete, {"post": "yes"}), "turn off Active")
        category_delete = reverse("store_admin:store_category_delete", args=[category.pk])
        self.assertContains(self.client.post(category_delete, {"post": "yes"}), "protected")
        self.assertTrue(Product.objects.filter(pk=self.product.pk).exists())
        self.assertTrue(Category.objects.filter(pk=category.pk).exists())
        self.assertEqual(self.client.post(reverse("store_admin:store_product_delete", args=[product.pk]),
                                          {"post": "yes"}).status_code, 302)
        self.assertEqual(self.client.post(category_delete, {"post": "yes"}).status_code, 302)
