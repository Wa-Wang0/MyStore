"""Business rules live here, not in views or React.

Step 2b: cart validation. Step 3: checkout (place_order). Step 4: status transitions.
"""
import hashlib
import json
import secrets

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import Order, OrderItem, Product

MAX_CART_LINES = 50


def _is_whole_number(value):
    # bool is a subclass of int in Python, so reject it explicitly.
    return isinstance(value, int) and not isinstance(value, bool)


def parse_cart_items(raw_items):
    """Turn the request payload into {product_id: quantity | None}.

    Duplicate product ids are merged (quantities added). A quantity that is not a
    whole number >= 1 becomes None and is reported as an issue, not a crash.
    Malformed structure raises a 400.
    """
    if not isinstance(raw_items, list):
        raise ValidationError({"items": "items must be a list."})
    if len(raw_items) > MAX_CART_LINES:
        raise ValidationError({"items": f"A cart can hold at most {MAX_CART_LINES} lines."})

    merged = {}
    for entry in raw_items:
        if not isinstance(entry, dict) or not _is_whole_number(entry.get("product_id")):
            raise ValidationError({"items": "Each item needs a whole-number product_id."})
        product_id = entry["product_id"]
        quantity = entry.get("quantity")
        if not _is_whole_number(quantity) or quantity < 1 or merged.get(product_id, 0) is None:
            merged[product_id] = None
        else:
            merged[product_id] = merged.get(product_id, 0) + quantity
    return merged


def validate_cart(raw_items):
    """Check a cart against the database. Prices and stock always come from here.

    Each line gets an `issue`: None, "unavailable", "out_of_stock",
    "exceeds_stock" or "invalid_quantity". Only lines with no issue count toward
    the total, because only those can actually be ordered.
    """
    wanted = parse_cart_items(raw_items)
    products = Product.objects.in_bulk(wanted.keys())

    lines = []
    total_cents = 0
    for product_id, quantity in wanted.items():
        product = products.get(product_id)

        if product is None or not product.is_active:
            # Inactive products stay hidden: no name, price or stock is revealed.
            lines.append({
                "product_id": product_id, "name": "Unavailable product",
                "image_url": "", "unit_price_cents": None, "quantity": quantity,
                "line_total_cents": None, "stock": 0, "issue": "unavailable",
            })
            continue

        if quantity is None:
            issue = "invalid_quantity"
        elif product.stock == 0:
            issue = "out_of_stock"
        elif quantity > product.stock:
            issue = "exceeds_stock"
        else:
            issue = None

        line_total = product.price_cents * quantity if quantity else 0
        if issue is None:
            total_cents += line_total
        lines.append({
            "product_id": product.id, "name": product.name,
            "image_url": product.image_url, "unit_price_cents": product.price_cents,
            "quantity": quantity, "line_total_cents": line_total,
            "stock": product.stock, "issue": issue,
        })

    return {
        "lines": lines,
        "subtotal_cents": total_cents,
        "total_cents": total_cents,  # spec: no tax, shipping or fees
        "can_checkout": bool(lines) and all(line["issue"] is None for line in lines),
    }


# ---------------------------------------------------------------------------
# Step 3: checkout
# ---------------------------------------------------------------------------
ORDER_NUMBER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I lookalikes


class CartChanged(Exception):
    """The cart no longer matches the database (price, stock or availability).

    Carries the body of the HTTP 409 response so the customer can review it.
    """

    def __init__(self, problems, cart):
        super().__init__("cart changed")
        self.payload = {
            "code": "cart_changed",
            "detail": "Some items in your order changed. Please review the updated order and try again.",
            "problems": problems,
            "cart": cart,
        }


class ReferenceMismatch(Exception):
    """A client_reference was reused with a different checkout payload."""

    def __init__(self, order_number):
        super().__init__("reference mismatch")
        self.order_number = order_number
        self.payload = {
            "code": "reference_mismatch",
            "detail": (
                "This checkout reference was already used for a different order. "
                "Start a new checkout instead of retrying with the same reference."
            ),
        }


def _parse_checkout_items(raw_items):
    """Strictly parse checkout items. Each needs product_id, quantity and the
    unit_price_cents the customer SAW (used only to detect price changes, never
    to calculate anything)."""
    if not isinstance(raw_items, list) or not raw_items:
        raise ValidationError({"items": "Your cart is empty."})
    if len(raw_items) > MAX_CART_LINES:
        raise ValidationError({"items": f"A cart can hold at most {MAX_CART_LINES} lines."})

    wanted = {}
    for entry in raw_items:
        if not isinstance(entry, dict) or not _is_whole_number(entry.get("product_id")):
            raise ValidationError({"items": "Each item needs a whole-number product_id."})
        quantity = entry.get("quantity")
        seen_price = entry.get("unit_price_cents")
        if not _is_whole_number(quantity) or quantity < 1:
            raise ValidationError({"items": "Quantity must be a whole number of at least 1."})
        if not _is_whole_number(seen_price) or seen_price < 0:
            raise ValidationError({"items": "Each item needs the unit_price_cents the customer saw."})
        product_id = entry["product_id"]
        if product_id in wanted:
            wanted[product_id]["quantity"] += quantity
        else:
            wanted[product_id] = {"quantity": quantity, "seen_price": seen_price}
    return wanted


def _fresh_cart(wanted):
    return validate_cart(
        [{"product_id": pid, "quantity": item["quantity"]} for pid, item in wanted.items()]
    )


def checkout_fingerprint(data):
    """Hash the normalized checkout payload for idempotency checks.

    Only fields that define the order are included. Items are merged and sorted
    so line order and duplicate entries do not change the hash.
    """
    wanted = _parse_checkout_items(data.get("items"))
    canonical = {
        "items": sorted(
            [pid, item["quantity"], item["seen_price"]]
            for pid, item in wanted.items()
        ),
        "customer_name": (data.get("customer_name") or "").strip(),
        "email": (data.get("email") or "").strip().lower(),
        "contact_number": (data.get("contact_number") or "").strip(),
        "delivery_address": (data.get("delivery_address") or "").strip(),
        "payment_method": data.get("payment_method") or "",
        "notes": (data.get("notes") or "").strip(),
    }
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def _replay(existing, data):
    """Return an existing order only when the replay carries the same payload."""
    if existing.request_fingerprint and existing.request_fingerprint != checkout_fingerprint(data):
        raise ReferenceMismatch(existing.order_number)
    return existing


def _new_order_number():
    prefix = f"CT-{timezone.localdate():%Y%m%d}-"
    for _ in range(20):
        candidate = prefix + "".join(secrets.choice(ORDER_NUMBER_ALPHABET) for _ in range(6))
        if not Order.objects.filter(order_number=candidate).exists():
            return candidate
    raise RuntimeError("Could not generate a unique order number.")


def _create_order(**fields):
    """Create an order, retrying if two checkouts pick the same order number.

    The inner atomic() is a savepoint, so a failed insert does not poison the
    surrounding checkout transaction. A duplicate client_reference is NOT
    retried: place_order resolves that case by returning the existing order.
    """
    last_error = None
    for _ in range(5):
        candidate = _new_order_number()
        try:
            with transaction.atomic():
                return Order.objects.create(order_number=candidate, **fields)
        except IntegrityError as exc:
            last_error = exc
            if Order.objects.filter(order_number=candidate).exists():
                continue
            raise
    raise last_error or RuntimeError("Could not create the order after repeated collisions.")


class _StockRace(Exception):
    """Stock changed between the check and the guarded decrement.

    Raised inside the transaction so it can roll back first; place_order then
    rebuilds the fresh cart from committed data.
    """

    def __init__(self, problems, wanted):
        self.problems = problems
        self.wanted = wanted


def place_order(data):
    """Place an order and report whether it was newly created.

    Returns (order, created). Replaying the same client_reference returns the
    original order with created=False and never deducts stock twice.
    """
    reference = data.get("client_reference")
    if reference:
        existing = Order.objects.filter(client_reference=reference).first()
        if existing is not None:
            return _replay(existing, data), False

    try:
        return _place_order(data), True
    except _StockRace as race:
        # The transaction has rolled back, so this cart reflects committed stock.
        raise CartChanged(race.problems, _fresh_cart(race.wanted)) from None
    except IntegrityError:
        # A concurrent request with the same reference won the unique insert.
        if reference:
            existing = Order.objects.filter(client_reference=reference).first()
            if existing is not None:
                return _replay(existing, data), False
        raise


@transaction.atomic
def _place_order(data):
    """Save an order. All or nothing.

    1. Lock the product rows so nobody else changes stock mid-checkout.
    2. Re-check availability, stock and price against the database.
       Any difference -> CartChanged (nothing saved).
    3. Calculate the total from STORED prices (never from the browser).
    4. Create the order, its items (with name/price snapshots) and deduct stock.
    If anything raises, the transaction rolls back: no order, no stock change.
    """
    wanted = _parse_checkout_items(data["items"])
    products = {
        p.id: p
        for p in Product.objects.select_for_update().filter(pk__in=wanted.keys()).order_by("pk")
    }

    problems = []
    for product_id, item in wanted.items():
        product = products.get(product_id)
        if product is None or not product.is_active:
            problems.append({"product_id": product_id, "kind": "unavailable"})
            continue
        if product.price_cents != item["seen_price"]:
            problems.append({
                "product_id": product_id, "name": product.name, "kind": "price_changed",
                "old_price_cents": item["seen_price"], "new_price_cents": product.price_cents,
            })
        if product.stock == 0:
            problems.append({"product_id": product_id, "name": product.name, "kind": "out_of_stock"})
        elif item["quantity"] > product.stock:
            problems.append({
                "product_id": product_id, "name": product.name,
                "kind": "exceeds_stock", "stock": product.stock,
            })
    if problems:
        raise CartChanged(problems, _fresh_cart(wanted))

    total_cents = sum(products[pid].price_cents * item["quantity"] for pid, item in wanted.items())
    order = _create_order(
        client_reference=data.get("client_reference"),
        request_fingerprint=checkout_fingerprint(data),
        customer_name=data["customer_name"],
        email=data["email"],
        contact_number=data["contact_number"],
        delivery_address=data["delivery_address"],
        notes=data.get("notes", ""),
        payment_method=data["payment_method"],
        total_cents=total_cents,
    )

    for product_id, item in wanted.items():
        product = products[product_id]
        quantity = item["quantity"]
        # Guarded decrement: only succeeds while enough stock remains, so stock
        # can never go below zero even if something slipped past the checks above.
        updated = Product.objects.filter(pk=product_id, stock__gte=quantity).update(
            stock=F("stock") - quantity
        )
        if updated != 1:
            current = Product.objects.values_list("stock", flat=True).get(pk=product_id)
            raise _StockRace(
                [{"product_id": product_id, "name": product.name, "kind": "exceeds_stock", "stock": current}],
                wanted,
            )
        OrderItem.objects.create(
            order=order,
            product=product,
            product_name=product.name,            # snapshot
            unit_price_cents=product.price_cents,  # snapshot
            quantity=quantity,
            line_total_cents=product.price_cents * quantity,
        )
    return order


def next_order_statuses(status):
    states = Order.Status
    return {
        states.PENDING: (states.CONFIRMED, states.CANCELLED),
        states.CONFIRMED: (states.PREPARING, states.CANCELLED),
        states.PREPARING: (states.SHIPPED,),
        states.SHIPPED: (states.COMPLETED,),
    }.get(status, ())


@transaction.atomic
def update_order_status(order_id, previous_status, new_status):
    if new_status not in next_order_statuses(previous_status):
        raise DjangoValidationError("That status change is not allowed.")

    order = Order.objects.filter(pk=order_id, status=previous_status)
    changes = {"status": new_status}
    if new_status == Order.Status.CANCELLED:
        order = order.filter(stock_restored=False)
        changes["stock_restored"] = True
    if order.update(**changes) != 1:
        raise DjangoValidationError("This order changed. Review its current status and try again.")

    if new_status == Order.Status.CANCELLED:
        for item in OrderItem.objects.filter(order_id=order_id).order_by("product_id"):
            Product.objects.filter(pk=item.product_id).update(stock=F("stock") + item.quantity)
