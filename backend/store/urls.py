from django.urls import path

from . import views

urlpatterns = [
    path("categories/", views.CategoryListView.as_view(), name="category-list"),
    path("products/", views.ProductListView.as_view(), name="product-list"),
    path("products/<int:pk>/", views.ProductDetailView.as_view(), name="product-detail"),
    path("cart/validate/", views.CartValidateView.as_view(), name="cart-validate"),
    path("orders/", views.OrderCreateView.as_view(), name="order-create"),
]