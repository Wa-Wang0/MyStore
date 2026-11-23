from django.urls import include, path
from store.admin import store_admin

urlpatterns = [
    path("django-admin/", store_admin.urls),
    path("api/", include("store.urls")),
]
