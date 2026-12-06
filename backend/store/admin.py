from decimal import Decimal

from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.validators import URLValidator
from django.db import DatabaseError
from django.db.models import Count, Max, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Lower, Trim
from django.http import Http404
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import path

from .models import Category, Order, Product
from .services import next_order_statuses, update_order_status


def pesos(cents):
    whole, fraction = divmod(cents, 100)
    return f"PHP {whole:,}.{fraction:02d}"


class StoreAdminSite(admin.AdminSite):
    site_header = "Kubo Corner administration"
    site_title = "Kubo Corner admin"
    index_title = "Store overview"
    index_template = "store_admin/index.html"
    site_url = settings.STORE_SITE_URL

    def index(self, request, extra_context=None):
        can_view_orders = self._can_view_orders(request)
        metrics = []
        if request.user.has_perm("store.view_product"):
            metrics.append(("Total products", Product.objects.count()))
        if can_view_orders:
            completed = Q(status=Order.Status.COMPLETED)
            counts = Order.objects.aggregate(
                total=Count("id"),
                pending=Count("id", filter=Q(status=Order.Status.PENDING)),
                completed=Count("id", filter=completed),
                customers=Count(Lower(Trim("email")), distinct=True),
                sales=Sum("total_cents", filter=completed, default=0),
            )
            metrics.extend([
                ("Total orders", counts["total"]),
                ("Pending orders", counts["pending"]),
                ("Completed orders", counts["completed"]),
                ("Total customers", counts["customers"]),
                ("Total sales", pesos(counts["sales"])),
            ])
        return super().index(request, {
            **(extra_context or {}), "metrics": metrics, "can_view_orders": can_view_orders,
        })

    def get_urls(self):
        return [
            path("customers/", self.admin_view(self.customers), name="customers"),
        ] + super().get_urls()

    def _can_view_orders(self, request):
        return request.user.has_perm("store.view_order") or request.user.has_perm("store.change_order")

    def customers(self, request):
        if not self._can_view_orders(request):
            raise PermissionDenied
        normalized = Lower(Trim("email"))
        latest = (
            Order.objects.annotate(normalized_email=normalized)
            .filter(normalized_email=OuterRef("normalized_email"))
            .order_by("-created_at", "-id")
        )
        rows = (
            Order.objects.annotate(normalized_email=normalized)
            .values("normalized_email")
            .annotate(
                name=Subquery(latest.values("customer_name")[:1]),
                phone=Subquery(latest.values("contact_number")[:1]),
                orders=Count("id"),
                completed_cents=Sum(
                    "total_cents", filter=Q(status=Order.Status.COMPLETED), default=0
                ),
                latest_at=Max("created_at"),
            )
            .order_by("-latest_at", "-normalized_email")
        )
        customers = [
            {
                "email": row["normalized_email"],
                "name": row["name"],
                "phone": row["phone"],
                "orders": row["orders"],
                "completed_total": pesos(row["completed_cents"]),
            }
            for row in rows
        ]
        return TemplateResponse(request, "store_admin/customers.html", {
            **self.each_context(request), "title": "Customers", "customers": customers,
        })


store_admin = StoreAdminSite(name="store_admin")


class CategoryForm(forms.ModelForm):
    class Media:
        js = ("store_admin/admin-forms.js",)

    class Meta:
        model = Category
        fields = ("name",)

    def clean_name(self):
        name = self.cleaned_data["name"]
        if Category.objects.filter(name__iexact=name).exclude(pk=self.instance.pk).exists():
            raise ValidationError("A category with this name already exists.")
        return name


@admin.register(Category, site=store_admin)
class CategoryAdmin(admin.ModelAdmin):
    form = CategoryForm
    search_fields = ("name",)
    actions = None
    delete_confirmation_template = "store_admin/delete_category.html"


class ProductForm(forms.ModelForm):
    price_php = forms.DecimalField(
        label="Price (PHP)", min_value=Decimal("0.01"), max_value=Decimal("21474836.47"),
        max_digits=10, decimal_places=2, widget=forms.NumberInput(attrs={"step": "0.01"}),
        help_text="Enter 180 for PHP 180.00; the form fills in the centavos.",
    )
    image_url = forms.CharField(label="Image URL or path", max_length=500)
    description = forms.CharField(widget=forms.Textarea)

    class Media:
        js = ("store_admin/admin-forms.js",)

    class Meta:
        model = Product
        fields = ("name", "image_url", "category", "description", "price_php", "stock", "is_active", "is_featured")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance.pk:
            self.initial["price_php"] = Decimal(self.instance.price_cents).scaleb(-2)

    def clean_image_url(self):
        image = self.cleaned_data["image_url"]
        if image.startswith("/") and not image.startswith("//") and "\\" not in image:
            return image
        URLValidator(schemes=["http", "https"])(image)
        return image

    def save(self, commit=True):
        self.instance.price_cents = int(self.cleaned_data["price_php"] * 100)
        return super().save(commit=commit)


class ProductStatusFilter(admin.SimpleListFilter):
    title = "displayed status"
    parameter_name = "display_status"

    def lookups(self, request, model_admin):
        return [("active", "Active"), ("out", "Out of Stock"), ("inactive", "Inactive")]

    def queryset(self, request, queryset):
        filters = {
            "active": Q(is_active=True, stock__gt=0),
            "out": Q(is_active=True, stock=0),
            "inactive": Q(is_active=False),
        }
        return queryset.filter(filters[self.value()]) if self.value() in filters else queryset


@admin.register(Product, site=store_admin)
class ProductAdmin(admin.ModelAdmin):
    form = ProductForm
    list_display = ("name", "category", "price_display", "stock", "display_status")
    list_filter = ("category", ProductStatusFilter)
    list_select_related = ("category",)
    search_fields = ("name",)
    actions = None
    delete_confirmation_template = "store_admin/delete_product.html"

    @admin.display(description="Price", ordering="price_cents")
    def price_display(self, product):
        return pesos(product.price_cents)

    @admin.display(description="Status")
    def display_status(self, product):
        if not product.is_active:
            return "Inactive"
        return "Out of Stock" if product.is_out_of_stock else "Active"


@admin.register(Order, site=store_admin)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "customer_name", "created_at", "total_display",
                    "payment_method", "status", "details_link")
    list_filter = ("status",)
    search_fields = ("order_number", "customer_name", "email")
    list_display_links = ("order_number", "details_link")
    actions = None
    change_list_template = "store_admin/order_change_list.html"

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.display(description="Total", ordering="total_cents")
    def total_display(self, order):
        return pesos(order.total_cents)

    @admin.display(description="Details")
    def details_link(self, order):
        return "View details"

    def change_view(self, request, object_id, form_url="", extra_context=None):
        order = self.get_object(request, object_id)
        if order is None:
            raise Http404
        if not self.has_view_or_change_permission(request, order):
            raise PermissionDenied
        can_change = self.has_change_permission(request, order)
        if request.method == "POST":
            if not can_change:
                raise PermissionDenied
            try:
                update_order_status(order.pk, request.POST.get("previous_status"), request.POST.get("status"))
            except ValidationError as error:
                self.message_user(request, error.messages[0], messages.ERROR)
            except DatabaseError:
                self.message_user(request, "The status could not be saved. Please try again.", messages.ERROR)
            else:
                self.message_user(request, "Order status updated.", messages.SUCCESS)
            return redirect("store_admin:store_order_change", order.pk)

        return TemplateResponse(request, "store_admin/order.html", {
            **self.admin_site.each_context(request),
            "title": order.order_number,
            "order": order,
            "order_total": pesos(order.total_cents),
            "lines": [
                (item, pesos(item.unit_price_cents), pesos(item.line_total_cents))
                for item in order.items.order_by("id")
            ],
            "statuses": next_order_statuses(order.status) if can_change else (),
        })
