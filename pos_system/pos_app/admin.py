# pos_system/pos_app/admin.py

from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group

# Import all your models, including the User model by its correct name
from .models import (
    User, # Corrected: Import 'User' instead of 'CustomUser'
    Category,
    Product,
    Supplier,
    Order,
    OrderItem,
    Table,
    Reservation,
    DeliveryOrder,
    UISettings,
)

# --- Custom Admin for User Model (if you have one) ---
# If you are using a custom User model (as defined in pos_app/models.py),
# you will likely want to register it with the admin.
# This example shows a basic registration for your custom User model.

# Optional: If you want to customize the User admin, uncomment and modify this:
# class UserAdmin(BaseUserAdmin):
#     # Add 'role' to the list display and fieldsets if you want it in admin
#     list_display = ('username', 'email', 'role', 'is_staff')
#     fieldsets = (
#         (None, {'fields': ('username', 'password')}),
#         ('Personal info', {'fields': ('email', 'role')}),
#         ('Permissions', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
#         ('Important dates', {'fields': ('last_login', 'date_joined')}),
#     )
#     # Make sure 'role' is in add_fieldsets if you have one
#     add_fieldsets = (
#         (None, {
#             'classes': ('wide',),
#             'fields': ('username', 'email', 'role', 'password', 'password2'),
#         }),
#     )
#     search_fields = ('username', 'email')
#     ordering = ('username',)
#     filter_horizontal = ('groups', 'user_permissions',)

# admin.site.unregister(User) # Unregister Django's default User if you're replacing it
# admin.site.register(User, UserAdmin) # Register your custom User with custom admin

# If you are NOT customizing the User admin, simply register it:
admin.site.register(User)


# --- Register other models ---
admin.site.register(Category)
admin.site.register(Product)
admin.site.register(Supplier)
admin.site.register(Order)
admin.site.register(OrderItem)
admin.site.register(Table)
admin.site.register(Reservation)
admin.site.register(DeliveryOrder)
admin.site.register(UISettings)

# Optional: Unregister Group if you manage permissions via UserAdmin
# admin.site.unregister(Group)
