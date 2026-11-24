"""Serializers for the public (customer-facing) API.

Prices are exposed as integer centavos (price_cents). The frontend formats them
with one helper, so no float money ever crosses the API.
"""
import re

from rest_framework import serializers

from .models import Category, Order, OrderItem, Product
from .services import MAX_CART_LINES


class CategorySerializer(serializers.ModelSerializer):
    # Filled by the view's annotate(): number of ACTIVE products in the category.
    product_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ["id", "name", "product_count"]


class ProductCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name"]


class ProductSerializer(serializers.ModelSerializer):
    category = ProductCategorySerializer(read_only=True)
    # Derived in the model (active and stock == 0), never stored.
    is_out_of_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "description",
            "image_url",
            "category",
            "price_cents",
            "stock",
            "is_out_of_stock",
            "is_featured",
        ]


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["product_name", "unit_price_cents", "quantity", "line_total_cents"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            "order_number", "status", "customer_name", "email", "contact_number",
            "delivery_address", "notes", "payment_method", "total_cents",
            "created_at", "items",
        ]


PHONE_CHARS = re.compile(r"^[0-9+()\-.\s]+$")


class CheckoutSerializer(serializers.Serializer):
    """Validates the checkout form. The cart lines are parsed in services.place_order."""

    customer_name = serializers.CharField(
        max_length=150,
        error_messages={"blank": "Please enter your name.", "required": "Please enter your name.",
                        "max_length": "Name is too long."},
    )
    email = serializers.EmailField(
        max_length=254,
        error_messages={"blank": "Please enter your email address.", "required": "Please enter your email address.",
                        "invalid": "Enter a valid email address."},
    )
    contact_number = serializers.CharField(
        max_length=30,
        error_messages={"blank": "Please enter your contact number.", "required": "Please enter your contact number.",
                        "max_length": "Contact number is too long."},
    )
    delivery_address = serializers.CharField(
        max_length=500,
        error_messages={"blank": "Please enter your delivery address.", "required": "Please enter your delivery address.",
                        "max_length": "Address is too long (500 characters max)."},
    )
    payment_method = serializers.ChoiceField(
        choices=Order.Payment.choices,
        error_messages={"invalid_choice": "Choose a payment method.", "required": "Choose a payment method.",
                        "blank": "Choose a payment method."},
    )
    client_reference = serializers.UUIDField(
        required=False, allow_null=True,
        error_messages={"invalid": "Invalid checkout reference."},
    )
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    items = serializers.ListField(
        child=serializers.DictField(), allow_empty=False, max_length=MAX_CART_LINES,
        error_messages={"empty": "Your cart is empty.", "required": "Your cart is empty.",
                        "not_a_list": "Your cart is empty."},
    )

    def validate_email(self, value):
        return value.strip().lower()  # normalized: used to count unique customers

    def validate_contact_number(self, value):
        digits = sum(ch.isdigit() for ch in value)
        if not PHONE_CHARS.match(value) or not 7 <= digits <= 15:
            raise serializers.ValidationError(
                "Enter a valid contact number, e.g. 0917 123 4567 or +63 917 123 4567."
            )
        return value