# pos_app/urls.py
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views # Import your views

# Create a router and register your viewsets with it.
router = DefaultRouter()
router.register(r'auth', views.AuthViewSet, basename='auth')
router.register(r'users', views.UserViewSet, basename='user')
router.register(r'categories', views.CategoryViewSet, basename='category')
router.register(r'products', views.ProductViewSet, basename='product')
router.register(r'suppliers', views.SupplierViewSet, basename='supplier')
router.register(r'orders', views.OrderViewSet, basename='order')
router.register(r'tables', views.TableViewSet, basename='table')
router.register(r'reservations', views.ReservationViewSet, basename='reservation')
router.register(r'delivery-orders', views.DeliveryOrderViewSet, basename='delivery-order')
router.register(r'ui-settings', views.UISettingsViewSet, basename='ui-settings')
router.register(r'held-orders', views.HeldOrderViewSet, basename='held-order') # Register HeldOrderViewSet


urlpatterns = [
    # Include router URLs first. This will automatically include the 'reports' action for OrderViewSet.
    path('api/', include(router.urls)),

    # Explicit path for dashboard_stats (it's not a ViewSet action, but a standalone API view)
    path('api/dashboard-stats/', views.dashboard_stats, name='dashboard_stats'),

    # Your HTML views
    path('login/', views.login_view, name='login'),
    path('register/', views.register_view, name='register'),
    path('cashier/', views.cashier_view, name='cashier_dashboard'),
    path('', views.admin_dashboard_view, name='admin_dashboard'), # Admin dashboard is at the root
]
