# pos_system/pos_app/models.py

from django.db import models
from django.contrib.auth.models import AbstractUser # Use AbstractUser for custom user model
from django.conf import settings # Import settings to get AUTH_USER_MODEL
from django.utils import timezone
import json # For storing list of dicts as JSON string
from decimal import Decimal # Import Decimal for type checking

# Custom User Model extending AbstractUser
class User(AbstractUser):
    ROLE_CHOICES = [
        ('admin', 'Admin'),
        ('cashier', 'Cashier'),
    ]
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='cashier')
    email = models.EmailField(unique=True, null=True, blank=True) # Add email field

    # Add related_name to avoid clashes with auth.User
    groups = models.ManyToManyField(
        'auth.Group',
        related_name='pos_app_users',
        blank=True,
        help_text='The groups this user belongs to. A user will get all permissions granted to each of their groups.',
        verbose_name='groups',
    )
    user_permissions = models.ManyToManyField(
        'auth.Permission',
        related_name='pos_app_user_permissions',
        blank=True,
        help_text='Specific permissions for this user.',
        verbose_name='user permissions',
    )

    def __str__(self):
        return self.username

class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

class Product(models.Model):
    name = models.CharField(max_length=255, unique=True)
    description = models.TextField(blank=True, null=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    stock = models.IntegerField(default=0)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, blank=True, related_name='products')
    image = models.URLField(max_length=500, blank=True, null=True) # URL to product image
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

class Supplier(models.Model):
    name = models.CharField(max_length=255)
    contact_person = models.CharField(max_length=255, blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    email = models.EmailField(blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

class Order(models.Model):
    customer_name = models.CharField(max_length=255, blank=True, null=True)
    customer_phone = models.CharField(max_length=20, blank=True, null=True)
    order_date = models.DateTimeField(auto_now_add=True)
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_method_choices = [
        ('Cash', 'Cash'),
        ('Card', 'Card'),
        ('Mpesa', 'Mpesa'),
    ]
    payment_method = models.CharField(max_length=50, choices=payment_method_choices, default='Cash')
    payment_status_choices = [
        ('Pending', 'Pending'),
        ('Completed', 'Completed'),
        ('Failed', 'Failed'),
        ('Refunded', 'Refunded'),
    ]
    payment_status = models.CharField(max_length=50, choices=payment_status_choices, default='Completed') # Default to Completed for simplicity
    transaction_id = models.CharField(max_length=255, blank=True, null=True) # For Mpesa, card transactions
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='orders') # User who created the order (cashier/admin)

    def __str__(self):
        return f"Order #{self.id} - {self.customer_name or 'N/A'}"

class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True) # If product is deleted, keep order item record
    product_name = models.CharField(max_length=255) # Store name to preserve if product is deleted
    quantity = models.IntegerField()
    price_at_time_of_sale = models.DecimalField(max_digits=10, decimal_places=2) # Price when the order was made

    def save(self, *args, **kwargs):
        # Auto-populate product_name and price_at_time_of_sale if product is set
        if self.product and not self.product_name:
            self.product_name = self.product.name
        if self.product and not self.price_at_time_of_sale:
            self.price_at_time_of_sale = self.product.price
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.quantity} x {self.product_name} for Order #{self.order.id}"

class Table(models.Model):
    name = models.CharField(max_length=100, unique=True)
    capacity = models.IntegerField()
    status_choices = [
        ('Available', 'Available'),
        ('Occupied', 'Occupied'),
        ('Needs Cleaning', 'Needs Cleaning'),
        ('Reserved', 'Reserved'),
    ]
    status = models.CharField(max_length=20, choices=status_choices, default='Available')
    guests = models.IntegerField(null=True, blank=True) # Number of guests currently at the table
    order_id = models.CharField(max_length=255, blank=True, null=True) # Link to an active order if occupied
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name

class Reservation(models.Model):
    customer_name = models.CharField(max_length=255)
    customer_phone = models.CharField(max_length=20)
    date = models.DateField()
    time = models.TimeField()
    guests = models.IntegerField()
    notes = models.TextField(blank=True, null=True)
    status_choices = [
        ('Pending', 'Pending'),
        ('Confirmed', 'Confirmed'),
        ('Seated', 'Seated'),
        ('Cancelled', 'Cancelled'),
        ('No Show', 'No Show'),
    ]
    status = models.CharField(max_length=20, choices=status_choices, default='Pending')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        # Ensure that a customer cannot reserve the same date/time multiple times
        unique_together = ('customer_phone', 'date', 'time')
        ordering = ['date', 'time']

    def __str__(self):
        return f"Reservation for {self.customer_name} on {self.date} at {self.time}"

class DeliveryOrder(models.Model):
    customer_name = models.CharField(max_length=255)
    customer_phone = models.CharField(max_length=20)
    address = models.TextField()
    notes = models.TextField(blank=True, null=True)
    # Store items as a JSON string
    items_json = models.TextField(help_text="JSON string of order items: [{'product_id': id, 'product_name': name, 'quantity': qty, 'price_at_time_of_sale': price}, ...]")
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    status_choices = [
        ('Pending', 'Pending'),
        ('Preparing', 'Preparing'),
        ('Out for Delivery', 'Out for Delivery'),
        ('Delivered', 'Delivered'),
        ('Cancelled', 'Cancelled'),
    ]
    status = models.CharField(max_length=20, choices=status_choices, default='Pending')
    courier = models.CharField(max_length=255, blank=True, null=True) # Name of the courier assigned
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='delivery_orders') # Link delivery order to the user who created it (e.g., cashier)

    def set_items(self, items_list):
        # Convert Decimal fields to float before JSON serialization
        serializable_items = []
        for item in items_list:
            new_item = item.copy() # Create a copy to avoid modifying original dict
            if 'price_at_time_of_sale' in new_item and isinstance(new_item['price_at_time_of_sale'], Decimal):
                new_item['price_at_time_of_sale'] = float(new_item['price_at_time_of_sale'])
            serializable_items.append(new_item)
        self.items_json = json.dumps(serializable_items)

    def get_items(self):
        return json.loads(self.items_json) if self.items_json else []

    def __str__(self):
        return f"Delivery Order for {self.customer_name} ({self.status})"

class UISettings(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ui_settings')
    theme = models.CharField(max_length=50, default='light') # 'light', 'dark'
    font_size = models.CharField(max_length=50, default='medium') # 'small', 'medium', 'large'
    accent_color = models.CharField(max_length=7, default='#4CAF50') # Hex color code, e.g., #4CAF50
    
    def __str__(self):
        return f"UI Settings for {self.user.username}"

class HeldOrder(models.Model):
    customer_name = models.CharField(max_length=255, blank=True, null=True)
    customer_phone = models.CharField(max_length=20, blank=True, null=True)
    # Store items as a JSON string
    items_json = models.TextField(help_text="JSON string of held items: [{'product_id': id, 'product_name': name, 'quantity': qty, 'price': price}, ...]")
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    status_choices = [
        ('Held', 'Held'),
        ('Recalled', 'Recalled'),
        ('Completed', 'Completed'),
        ('Cancelled', 'Cancelled'),
    ]
    status = models.CharField(max_length=20, choices=status_choices, default='Held')
    held_at = models.DateTimeField(auto_now_add=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='held_orders') # User who held the order

    def set_items(self, items_list):
        # Convert Decimal fields to float before JSON serialization
        serializable_items = []
        for item in items_list:
            new_item = item.copy() # Create a copy to avoid modifying original dict
            if 'price' in new_item and isinstance(new_item['price'], Decimal):
                new_item['price'] = float(new_item['price'])
            serializable_items.append(new_item)
        self.items_json = json.dumps(serializable_items)

    def get_items(self):
        # Convert float prices back to Decimal if needed, or keep as float for JS
        return json.loads(self.items_json) if self.items_json else []

    def __str__(self):
        return f"Held Order #{self.id} for {self.customer_name or 'N/A'} - {self.status}"
