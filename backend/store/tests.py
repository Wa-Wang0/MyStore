"""Automated checks for the public API (acceptance check 01 + visibility rules).

Run with:  python manage.py test
These tests build their own data, so they do not depend on seed_store.
"""
import re
import uuid
from unittest.mock import patch

from django.core.cache import cache
from django.db.models import QuerySet
from rest_framework.test import APITestCase
from rest_framework.throttling import ScopedRateThrottle

from .models import Category, Order, OrderItem, Product


class PublicProductApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.coffee = Category.objects.create(name="Coffee")
        cls.pastry = Category.objects.create(name="Pastries")
        make = Product.objects.create
        cls.cold = make(name="Cold Brew", category=cls.coffee, price_cents=12000, stock=5)
        cls.beans = make(name="Barako Beans", category=cls.coffee, price_cents=28000, stock=3)
        cls.instant = make(name="Instant Coffee", category=cls.coffee, price_cents=8550, stock=9)
        cls.hidden = make(name="Old Blend", category=cls.coffee, price_cents=1000, stock=9, is_active=False)
        cls.sold_out = make(name="Mango Float", category=cls.pastry, price_cents=11000, stock=0)
        cls.roll = make(name="Ube Roll", category=cls.pastry, price_cents=9500, stock=4, is_featured=True)

    def names(self, url):
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200)
        return [p["name"] for p in res.json()]

    def test_inactive_hidden_from_list(self):
        self.assertNotIn("Old Blend", self.names("/api/products/"))

    def test_out_of_stock_still_listed_and_flagged(self):
        res = self.client.get("/api/products/")
        item = next(p for p in res.json() if p["name"] == "Mango Float")
        self.assertTrue(item["is_out_of_stock"])

    def test_search_is_case_insensitive(self):
        self.assertEqual(self.names("/api/products/?search=COLD"), ["Cold Brew"])

    def test_blank_search_is_ignored(self):
        self.assertEqual(len(self.names("/api/products/?search=%20%20")), 5)

    def test_no_match_returns_empty_list(self):
        self.assertEqual(self.names("/api/products/?search=zzzz"), [])

    def test_typo_search_finds_the_closest_products(self):
        # "Barko" is a typo for "Barako"; the exact search misses, so the
        # closest names are returned instead of an empty page.
        self.assertEqual(self.names("/api/products/?search=Barko"), ["Barako Beans"])
        self.assertEqual(self.names("/api/products/?search=cold brwe"), ["Cold Brew"])

    def test_typo_search_still_respects_the_category_filter(self):
        self.assertEqual(self.names(f"/api/products/?search=Barko&category={self.pastry.id}"), [])

    def test_search_category_and_sort_work_together(self):
        url = f"/api/products/?search=o&category={self.coffee.id}&sort=price_desc"
        # "o" matches Cold Brew, Barako Beans, Instant Coffee (Old Blend is inactive)
        self.assertEqual(self.names(url), ["Barako Beans", "Cold Brew", "Instant Coffee"])
        url = f"/api/products/?search=o&category={self.coffee.id}&sort=price_asc"
        self.assertEqual(self.names(url), ["Instant Coffee", "Cold Brew", "Barako Beans"])

    def test_invalid_category_is_rejected(self):
        self.assertEqual(self.client.get("/api/products/?category=abc").status_code, 400)

    def test_unknown_category_id_returns_empty(self):
        self.assertEqual(self.names("/api/products/?category=9999"), [])

    def test_inactive_product_detail_is_404(self):
        self.assertEqual(self.client.get(f"/api/products/{self.hidden.id}/").status_code, 404)

    def test_missing_product_detail_is_404(self):
        self.assertEqual(self.client.get("/api/products/99999/").status_code, 404)

    def test_related_products_same_category_max_3_excluding_self(self):
        data = self.client.get(f"/api/products/{self.cold.id}/").json()
        related = [p["name"] for p in data["related"]]
        self.assertEqual(related, ["Barako Beans", "Instant Coffee"])  # not itself, not inactive
        self.assertNotIn("Cold Brew", related)

    def test_category_counts_only_active_products(self):
        data = {c["name"]: c["product_count"] for c in self.client.get("/api/categories/").json()}
        self.assertEqual(data["Coffee"], 3)
        self.assertEqual(data["Pastries"], 2)


class CartValidateApiTests(APITestCase):
    URL = "/api/cart/validate/"

    def setUp(self):
        cache.clear()  # throttling state is process-wide, not database-scoped

    @classmethod
    def setUpTestData(cls):
        coffee = Category.objects.create(name="Coffee")
        make = Product.objects.create
        cls.cold = make(name="Cold Brew", category=coffee, price_cents=12000, stock=5)
        cls.instant = make(name="Instant Coffee", category=coffee, price_cents=8550, stock=9)
        cls.hidden = make(name="Old Blend", category=coffee, price_cents=1000, stock=9, is_active=False)
        cls.sold_out = make(name="Mango Float", category=coffee, price_cents=11000, stock=0)

    def post(self, items):
        return self.client.post(self.URL, {"items": items}, format="json")

    def test_spec_example_totals_exactly_325_50(self):
        res = self.post([
            {"product_id": self.cold.id, "quantity": 2},
            {"product_id": self.instant.id, "quantity": 1},
        ])
        data = res.json()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(data["total_cents"], 32550)
        self.assertEqual(data["subtotal_cents"], data["total_cents"])
        self.assertTrue(data["can_checkout"])

    def test_duplicate_products_are_merged(self):
        data = self.post([
            {"product_id": self.cold.id, "quantity": 1},
            {"product_id": self.cold.id, "quantity": 2},
        ]).json()
        self.assertEqual(len(data["lines"]), 1)
        self.assertEqual(data["lines"][0]["quantity"], 3)

    def test_inactive_product_is_unavailable_and_reveals_nothing(self):
        data = self.post([{"product_id": self.hidden.id, "quantity": 1}]).json()
        line = data["lines"][0]
        self.assertEqual(line["issue"], "unavailable")
        self.assertNotEqual(line["name"], "Old Blend")
        self.assertIsNone(line["unit_price_cents"])
        self.assertFalse(data["can_checkout"])

    def test_missing_product_is_unavailable(self):
        data = self.post([{"product_id": 99999, "quantity": 1}]).json()
        self.assertEqual(data["lines"][0]["issue"], "unavailable")

    def test_out_of_stock_blocks_checkout(self):
        data = self.post([{"product_id": self.sold_out.id, "quantity": 1}]).json()
        self.assertEqual(data["lines"][0]["issue"], "out_of_stock")
        self.assertFalse(data["can_checkout"])

    def test_quantity_above_stock_is_flagged_and_not_totalled(self):
        data = self.post([{"product_id": self.cold.id, "quantity": 6}]).json()
        self.assertEqual(data["lines"][0]["issue"], "exceeds_stock")
        self.assertEqual(data["total_cents"], 0)
        self.assertFalse(data["can_checkout"])

    def test_invalid_quantities_are_flagged(self):
        for bad in (0, -1, 1.5, "2", None, True):
            data = self.post([{"product_id": self.cold.id, "quantity": bad}]).json()
            self.assertEqual(data["lines"][0]["issue"], "invalid_quantity", msg=repr(bad))
            self.assertFalse(data["can_checkout"])

    def test_empty_cart_cannot_check_out(self):
        data = self.post([]).json()
        self.assertEqual(data["lines"], [])
        self.assertFalse(data["can_checkout"])

    def test_malformed_payloads_return_400(self):
        self.assertEqual(self.post("nope").status_code, 400)
        self.assertEqual(self.post([{"quantity": 1}]).status_code, 400)
        self.assertEqual(self.post(["x"]).status_code, 400)
        self.assertEqual(self.client.post(self.URL, {}, format="json").status_code, 400)

    def test_too_many_lines_return_400(self):
        items = [{"product_id": i, "quantity": 1} for i in range(1, 52)]
        self.assertEqual(self.post(items).status_code, 400)


class CheckoutApiTests(APITestCase):
    """Acceptance checks 03, 04, 05 (server side) and 09."""

    URL = "/api/orders/"

    def setUp(self):
        cache.clear()

    @classmethod
    def setUpTestData(cls):
        coffee = Category.objects.create(name="Coffee")
        make = Product.objects.create
        cls.cold = make(name="Cold Brew", category=coffee, price_cents=12000, stock=5)
        cls.instant = make(name="Instant Coffee", category=coffee, price_cents=8550, stock=9)
        cls.hidden = make(name="Old Blend", category=coffee, price_cents=1000, stock=9, is_active=False)
        cls.sold_out = make(name="Mango Float", category=coffee, price_cents=11000, stock=0)

    # helpers ---------------------------------------------------------------
    def line(self, product, qty, price=None):
        return {
            "product_id": product.id,
            "quantity": qty,
            "unit_price_cents": product.price_cents if price is None else price,
        }

    def payload(self, items=None, **overrides):
        data = {
            "customer_name": "Ana Reyes",
            "email": "  ANA@Gmail.com ",
            "contact_number": "0917 123 4567",
            "delivery_address": "12 Mabini St, Sample City",
            "payment_method": "Cash on Delivery",
            "notes": "",
            "items": items if items is not None else [self.line(self.cold, 2), self.line(self.instant, 1)],
        }
        data.update(overrides)
        return data

    def place(self, **kwargs):
        return self.client.post(self.URL, self.payload(**kwargs), format="json")

    def stock(self, product):
        product.refresh_from_db()
        return product.stock

    # success ---------------------------------------------------------------
    def test_successful_order_saves_everything_and_deducts_stock(self):
        res = self.place()
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertEqual(data["status"], "Pending")
        self.assertEqual(data["total_cents"], 32550)  # 2 x 120.00 + 85.50
        self.assertEqual(data["email"], "ana@gmail.com")  # trimmed + lowercased
        self.assertRegex(data["order_number"], r"^CT-\d{8}-[A-Z2-9]{6}$")
        self.assertEqual(len(data["items"]), 2)
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(OrderItem.objects.count(), 2)
        self.assertEqual(self.stock(self.cold), 3)
        self.assertEqual(self.stock(self.instant), 8)

    def test_all_three_payment_methods_accepted_and_notes_optional(self):
        for method in ("Cash on Delivery", "E-Wallet", "Bank Transfer"):
            self.assertEqual(self.place(items=[self.line(self.instant, 1)], payment_method=method).status_code, 201)

    def test_order_numbers_are_unique(self):
        numbers = {self.place(items=[self.line(self.instant, 1)]).json()["order_number"] for _ in range(5)}
        self.assertEqual(len(numbers), 5)

    def test_replayed_checkout_returns_the_original_order_once(self):
        reference = str(uuid.uuid4())
        first = self.place(client_reference=reference)
        second = self.place(client_reference=reference)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.json()["order_number"], second.json()["order_number"])
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(OrderItem.objects.count(), 2)
        self.assertEqual(self.stock(self.cold), 3)  # deducted once, not twice
        self.assertEqual(self.stock(self.instant), 8)

    def test_a_new_reference_creates_a_new_order(self):
        self.place(client_reference=str(uuid.uuid4()), items=[self.line(self.instant, 1)])
        self.place(client_reference=str(uuid.uuid4()), items=[self.line(self.instant, 1)])
        self.assertEqual(Order.objects.count(), 2)
        self.assertEqual(self.stock(self.instant), 7)

    def test_replayed_reference_with_a_different_cart_is_rejected(self):
        reference = str(uuid.uuid4())
        first = self.place(client_reference=reference)
        self.assertEqual(first.status_code, 201)

        second = self.place(client_reference=reference, items=[self.line(self.instant, 1)])
        self.assertEqual(second.status_code, 409)
        self.assertEqual(second.json()["code"], "reference_mismatch")
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(OrderItem.objects.count(), 2)  # original lines untouched
        self.assertEqual(self.stock(self.cold), 3)      # deducted once only
        self.assertEqual(self.stock(self.instant), 8)

    def test_replayed_reference_with_changed_details_is_rejected(self):
        reference = str(uuid.uuid4())
        self.assertEqual(self.place(client_reference=reference).status_code, 201)

        changed = self.place(client_reference=reference, delivery_address="99 Rizal Ave, Other City")
        self.assertEqual(changed.status_code, 409)
        self.assertEqual(changed.json()["code"], "reference_mismatch")
        self.assertEqual(Order.objects.count(), 1)

    def test_invalid_client_reference_is_rejected(self):
        self.assert_rejected("client_reference", client_reference="not-a-uuid")

    def test_order_line_snapshots_survive_product_edits(self):
        order_number = self.place().json()["order_number"]
        self.cold.name, self.cold.price_cents = "Renamed Brew", 99900
        self.cold.save()
        item = OrderItem.objects.get(order__order_number=order_number, product=self.cold)
        self.assertEqual(item.product_name, "Cold Brew")
        self.assertEqual(item.unit_price_cents, 12000)
        self.assertEqual(Order.objects.get(order_number=order_number).total_cents, 32550)

    def test_can_order_exactly_the_remaining_stock_but_not_more(self):
        self.assertEqual(self.place(items=[self.line(self.cold, 5)]).status_code, 201)
        self.assertEqual(self.stock(self.cold), 0)
        res = self.place(items=[self.line(self.cold, 1)])
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json()["problems"][0]["kind"], "out_of_stock")
        self.assertEqual(self.stock(self.cold), 0)  # never below zero

    # field validation (400) --------------------------------------------------
    def assert_rejected(self, field, **overrides):
        res = self.place(**overrides)
        self.assertEqual(res.status_code, 400, msg=f"{field}: {overrides}")
        self.assertIn(field, res.json())
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.stock(self.cold), 5)

    def test_blank_or_whitespace_name_rejected(self):
        self.assert_rejected("customer_name", customer_name="")
        self.assert_rejected("customer_name", customer_name="     ")

    def test_invalid_email_rejected(self):
        for bad in ("", "   ", "not-an-email", "a@b", "a b@c.com", "ana@.com", "ana@@gmail.com", "ana@gmail"):
            self.assert_rejected("email", email=bad)

    def test_non_gmail_email_accepted(self):
        for good in ("ana@yahoo.com", "ana@outlook.com.ph", "ana.reyes+shop@example.org"):
            self.assertEqual(self.place(items=[self.line(self.instant, 1)], email=good).status_code, 201, msg=good)

    def test_invalid_contact_number_rejected(self):
        for bad in ("", "   ", "abc", "12345", "0917-ABC-1234", "12", "123456", "+", "++63 917 123 4567"):
            self.assert_rejected("contact_number", contact_number=bad)

    def test_common_phone_formats_accepted(self):
        for good in ("0917 123 4567", "0917-123-4567", "09171234567", "+63 917 123 4567",
                     "+639171234567", "(032) 123-4567", "+1 415 555 0100"):
            self.assertEqual(self.place(items=[self.line(self.instant, 1)], contact_number=good).status_code, 201, msg=good)

    def test_blank_address_and_bad_payment_rejected(self):
        self.assert_rejected("delivery_address", delivery_address="   ")
        self.assert_rejected("payment_method", payment_method="Bitcoin")
        self.assert_rejected("payment_method", payment_method="")

    def test_empty_cart_and_bad_quantities_rejected(self):
        self.assert_rejected("items", items=[])
        for bad in (0, -1, 1.5, "2", None, True):
            self.assert_rejected("items", items=[self.line(self.cold, bad)])

    # changes detected before saving (409) -------------------------------------
    def test_inactive_missing_and_out_of_stock_cannot_be_ordered(self):
        for product, kind in ((self.hidden, "unavailable"), (self.sold_out, "out_of_stock")):
            res = self.place(items=[self.line(product, 1)])
            self.assertEqual(res.status_code, 409)
            self.assertEqual(res.json()["problems"][0]["kind"], kind)
        res = self.place(items=[{"product_id": 99999, "quantity": 1, "unit_price_cents": 100}])
        self.assertEqual(res.json()["problems"][0]["kind"], "unavailable")
        self.assertEqual(Order.objects.count(), 0)

    def test_inactive_product_name_is_not_revealed(self):
        body = self.place(items=[self.line(self.hidden, 1)]).json()
        self.assertNotIn("Old Blend", str(body))

    def test_quantity_above_stock_is_blocked(self):
        res = self.place(items=[self.line(self.cold, 6)])
        self.assertEqual(res.status_code, 409)
        problem = res.json()["problems"][0]
        self.assertEqual((problem["kind"], problem["stock"]), ("exceeds_stock", 5))
        self.assertEqual(Order.objects.count(), 0)

    def test_price_change_is_detected_and_needs_a_second_submit(self):
        self.cold.price_cents = 15000  # admin edits the price while the customer is on the checkout page
        self.cold.save()
        first = self.place(items=[self.line(self.cold, 1, price=12000)])
        self.assertEqual(first.status_code, 409)
        body = first.json()
        problem = body["problems"][0]
        self.assertEqual((problem["kind"], problem["old_price_cents"], problem["new_price_cents"]),
                         ("price_changed", 12000, 15000))
        self.assertEqual(body["cart"]["total_cents"], 15000)  # fresh numbers to review
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.stock(self.cold), 5)
        # After reviewing, the customer submits again with the updated price.
        second = self.place(items=[self.line(self.cold, 1, price=15000)])
        self.assertEqual(second.status_code, 201)
        self.assertEqual(second.json()["total_cents"], 15000)

    def test_browser_cannot_set_its_own_price(self):
        res = self.place(items=[self.line(self.cold, 1, price=1)])  # tampered cheaper price
        self.assertEqual(res.status_code, 409)
        self.assertEqual(Order.objects.count(), 0)

    # all-or-nothing ---------------------------------------------------------
    def test_stock_race_reports_committed_stock_after_rollback(self):
        real_update = QuerySet.update
        calls = {"n": 0}

        def flaky_update(queryset, **kwargs):
            calls["n"] += 1
            if calls["n"] == 2:  # simulate a concurrent sale on the second line
                return 0
            return real_update(queryset, **kwargs)

        with patch.object(QuerySet, "update", flaky_update):
            res = self.place(items=[self.line(self.cold, 1), self.line(self.instant, 1)])
        self.assertEqual(res.status_code, 409)
        cart = {line["product_id"]: line for line in res.json()["cart"]["lines"]}
        self.assertEqual(cart[self.cold.id]["stock"], 5)      # rolled back, not 4
        self.assertEqual(cart[self.instant.id]["stock"], 9)
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.stock(self.cold), 5)

    def test_one_bad_line_saves_nothing(self):
        res = self.place(items=[self.line(self.cold, 1), self.line(self.instant, 99)])
        self.assertEqual(res.status_code, 409)
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.stock(self.cold), 5)
        self.assertEqual(self.stock(self.instant), 9)

    def test_failure_midway_through_saving_rolls_everything_back(self):
        real_create = OrderItem.objects.create
        calls = {"n": 0}

        def flaky(**kwargs):
            calls["n"] += 1
            if calls["n"] == 2:
                raise RuntimeError("simulated crash while saving the 2nd item")
            return real_create(**kwargs)

        with patch.object(OrderItem.objects, "create", side_effect=flaky):
            with self.assertRaises(RuntimeError):
                self.place()
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(OrderItem.objects.count(), 0)
        self.assertEqual(self.stock(self.cold), 5)      # stock deduction undone too
        self.assertEqual(self.stock(self.instant), 9)


class ThrottleTests(APITestCase):
    def setUp(self):
        cache.clear()

    def test_public_endpoints_reject_requests_over_the_limit(self):
        rates = {"orders": "2/hour", "cart": "1/min"}
        with patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates):
            statuses = [
                self.client.post("/api/orders/", {}, format="json").status_code
                for _ in range(3)
            ]
            self.assertEqual(statuses[:2], [400, 400])  # invalid bodies still count
            self.assertEqual(statuses[2], 429)

            self.assertEqual(
                self.client.post("/api/cart/validate/", {"items": []}, format="json").status_code,
                200,
            )
            self.assertEqual(
                self.client.post("/api/cart/validate/", {"items": []}, format="json").status_code,
                429,
            )