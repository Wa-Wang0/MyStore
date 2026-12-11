"""Public (customer) API views.

DRF is configured secure-by-default (IsAdminUser), so every public view must
explicitly opt in with AllowAny. Inactive products are filtered out at the
queryset level, so they disappear from lists AND return 404 on a direct URL.
"""
import re
from difflib import SequenceMatcher

from django.db.models import Count, Q
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Category, Product
from .serializers import CategorySerializer, CheckoutSerializer, OrderSerializer, ProductSerializer
from .services import CartChanged, ReferenceMismatch, place_order, validate_cart


def active_products():
    """The ONLY queryset customers are allowed to see."""
    return Product.objects.filter(is_active=True).select_related("category")


# Typo tolerance: when an exact search finds nothing, keep the closest names
# ("Barko" -> "Barako Coffee Beans"). 0.62 accepts single-letter slips and
# transpositions while still rejecting unrelated words.
FUZZY_THRESHOLD = 0.62


def _words(text):
    return [w for w in re.split(r"[^a-z0-9]+", text.lower()) if w]


def _similarity(term, name):
    """How close the typed term is to the name, its words, or its word-by-word."""
    typed = term.lower()
    name_words = _words(name)
    score = max(SequenceMatcher(None, typed, c).ratio() for c in [name.lower(), *name_words])

    typed_words = _words(term)
    if typed_words and name_words:
        # "cold brwe" -> "Cold Brew": score each typed word against the best
        # matching name word, so phrase typos are caught too.
        word_score = sum(
            max(SequenceMatcher(None, tw, nw).ratio() for nw in name_words) for tw in typed_words
        ) / len(typed_words)
        score = max(score, word_score)
    return score


def _fuzzy_products(products, term):
    scored = [(_similarity(term, p.name), p) for p in products]
    scored = [pair for pair in scored if pair[0] >= FUZZY_THRESHOLD]
    scored.sort(key=lambda pair: (-pair[0], pair[1].id))
    return [product for _, product in scored]


def _sort_products(products, sort):
    if sort == "price_asc":
        return sorted(products, key=lambda p: (p.price_cents, p.id))
    if sort == "price_desc":
        return sorted(products, key=lambda p: (-p.price_cents, p.id))
    return list(products)


class CategoryListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        return Category.objects.annotate(
            product_count=Count("products", filter=Q(products__is_active=True))
        )


class ProductListView(generics.ListAPIView):
    """GET /api/products/?search=&category=&sort=price_asc|price_desc&featured=true

    search, category and sort are combined (AND) in one query, so they always
    work together. If a search matches nothing exactly, the closest product
    names are returned instead ("Barko" finds "Barako Coffee Beans").
    """

    permission_classes = [AllowAny]
    serializer_class = ProductSerializer
    pagination_class = None

    def get_queryset(self):
        params = self.request.query_params
        qs = active_products()

        category = params.get("category", "").strip()
        if category:
            if not category.isdigit():
                raise ValidationError({"category": "Invalid category."})
            qs = qs.filter(category_id=int(category))

        if params.get("featured", "").lower() == "true":
            qs = qs.filter(is_featured=True)

        sort = params.get("sort", "")

        search = params.get("search", "").strip()
        if search:
            exact = qs.filter(name__icontains=search)  # case-insensitive
            if exact.exists():
                qs = exact
            else:
                return _sort_products(_fuzzy_products(qs, search), sort)

        if sort == "price_asc":
            return qs.order_by("price_cents", "id")
        if sort == "price_desc":
            return qs.order_by("-price_cents", "id")
        return qs.order_by("id")


class ProductDetailView(generics.RetrieveAPIView):
    """GET /api/products/<id>/ -> product + up to 3 related active products."""

    permission_classes = [AllowAny]
    serializer_class = ProductSerializer
    queryset = active_products()  # inactive or missing id -> 404

    def retrieve(self, request, *args, **kwargs):
        product = self.get_object()
        data = self.get_serializer(product).data
        related = (
            active_products()
            .filter(category=product.category)
            .exclude(pk=product.pk)
            .order_by("id")[:3]
        )
        data["related"] = ProductSerializer(related, many=True).data
        return Response(data)


class CartValidateView(APIView):
    """POST /api/cart/validate/  body: {"items": [{"product_id": 1, "quantity": 2}]}

    The cart itself lives in the browser (guest checkout). This endpoint returns
    the authoritative price, stock and problems for each line.
    """

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "cart"

    def post(self, request):
        items = request.data.get("items") if hasattr(request.data, "get") else None
        return Response(validate_cart(items))


class OrderCreateView(APIView):
    """POST /api/orders/  -> 201 order | 200 idempotent replay | 400 field errors
    | 409 cart changed | 429 throttled."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "orders"

    def post(self, request):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)  # 400 with per-field messages
        try:
            order, created = place_order(serializer.validated_data)
        except CartChanged as changed:
            return Response(changed.payload, status=status.HTTP_409_CONFLICT)
        except ReferenceMismatch as mismatch:
            return Response(mismatch.payload, status=status.HTTP_409_CONFLICT)
        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )