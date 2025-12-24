# pos_system/pos_app/serializers.py

from rest_framework import serializers
from .models import (
    User, Category, Product, Supplier,
    Order, OrderItem, Table, Reservation,
    DeliveryOrder, UISettings, HeldOrder
)
import json # Import json for DeliveryOrder items_json serialization
from decimal import Decimal # Import Decimal for type checking

# --- User & Auth Serializers ---
class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'role', 'is_staff')
        read_only_fields = ('id', 'is_staff') # ID and is_staff are read-only

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    role = serializers.CharField(required=False, default='cashier') # Allow role to be set on registration
    # FIX: Explicitly define email field as not required and allowing empty string
    email = serializers.EmailField(required=False, allow_blank=True) 

    class Meta:
        model = User
        fields = ('username', 'password', 'email', 'role')
        extra_kwargs = {'password': {'write_only': True}}

    def create(self, validated_data):
        role = validated_data.pop('role', 'cashier')
        
        # FIX: Get email, if it's an empty string, convert to None
        email = validated_data.pop('email', None)
        if email == '':
            email = None

        user = User.objects.create_user(
            username=validated_data['username'],
            password=validated_data['password'],
            role=role,
            email=email # Pass the potentially None email
        )
        return user

# --- Category Serializers ---
class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'

# --- Product Serializers ---
class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True, allow_null=True)

    class Meta:
        model = Product
        fields = '__all__'

# --- Supplier Serializers ---
class SupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = '__all__'

# --- Order Item Serializer (Nested for Order) ---
class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(read_only=True) # Read-only, populated by model save
    price_at_time_of_sale = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True) # Read-only, populated by model save

    class Meta:
        model = OrderItem
        fields = ('id', 'product', 'product_name', 'quantity', 'price_at_time_of_sale')
        extra_kwargs = {
            'product': {'write_only': True} # Product ID is for writing, name/price are read-only
        }

# --- Order Serializers ---
class OrderSerializer(serializers.ModelSerializer):
    # For creating/updating, accept a list of product IDs and quantities
    items_for_write = serializers.ListField(
        child=serializers.DictField(
            child=serializers.IntegerField(), # Expects {'id': product_id, 'quantity': qty}
        ),
        write_only=True, # This field is only for input
        required=False # Allow creating orders without items initially, if needed
    )
    # For reading, return the actual OrderItem objects
    items = OrderItemSerializer(many=True, read_only=True)
    user = UserSerializer(read_only=True) # User is read-only

    class Meta:
        model = Order
        fields = '__all__'
        # total_amount is now handled by the create method before model instance creation
        read_only_fields = ('order_date', 'total_amount', 'payment_status', 'transaction_id', 'user')

    def create(self, validated_data):
        items_data = validated_data.pop('items_for_write', [])
        
        # The 'user' is already passed to serializer.save() by the viewset's perform_create.
        # It will be present in validated_data if passed as an extra kwarg.
        # We should NOT try to get it from context and pass it again, as that causes the TypeError.
        user_from_validated_data = validated_data.pop('user', None) # Pop 'user' if already present

        # Calculate total_amount BEFORE creating the Order instance
        total_amount = Decimal('0.00')
        for item_data in items_data:
            product_id = item_data.get('id')
            quantity = item_data.get('quantity')

            if not product_id or not quantity or quantity <= 0:
                raise serializers.ValidationError("Invalid item data provided for order.")

            try:
                product = Product.objects.get(id=product_id)
            except Product.DoesNotExist:
                raise serializers.ValidationError(f"Product with ID {product_id} does not exist.")

            if product.stock < quantity:
                raise serializers.ValidationError(
                    f"Not enough stock for {product.name}. Available: {product.stock}, Requested: {quantity}"
                )
            total_amount += product.price * quantity
            # Note: Stock deduction is done here, as part of order creation.
            product.stock -= quantity
            product.save()

        # Now create the Order instance with the calculated total_amount
        order = Order.objects.create(total_amount=total_amount, user=user_from_validated_data, **validated_data)

        # Create OrderItem instances
        for item_data in items_data:
            product = Product.objects.get(id=item_data.get('id')) # Product is already fetched and stock updated above
            OrderItem.objects.create(
                order=order,
                product=product,
                product_name=product.name, # Explicitly set
                quantity=item_data.get('quantity'),
                price_at_time_of_sale=product.price # Explicitly set
            )
        
        return order

    def update(self, instance, validated_data):
        items_data = validated_data.pop('items_for_write', None)

        # Update order fields
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if items_data is not None:
            # Clear existing order items and recreate (simpler for updates)
            # IMPORTANT: This simplistic update does NOT revert stock for removed items
            # or adjust for quantity changes. For a robust system, you'd need to compare
            # old items vs. new items and adjust stock accordingly.
            instance.items.all().delete()
            total_amount = Decimal('0.00')
            for item_data in items_data:
                product_id = item_data.get('id')
                quantity = item_data.get('quantity')

                if not product_id or not quantity or quantity <= 0:
                    raise serializers.ValidationError("Invalid item data provided for order update.")

                try:
                    product = Product.objects.get(id=product_id)
                except Product.DoesNotExist:
                    raise serializers.ValidationError(f"Product with ID {product_id} does not exist.")
                
                OrderItem.objects.create(
                    order=instance,
                    product=product,
                    product_name=product.name,
                    quantity=quantity,
                    price_at_time_of_sale=product.price
                )
                total_amount += product.price * quantity
            instance.total_amount = total_amount
            instance.save()

        return instance


# --- Table Serializers ---
class TableSerializer(serializers.ModelSerializer):
    class Meta:
        model = Table
        fields = '__all__'

# --- Reservation Serializers ---
class ReservationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Reservation
        fields = '__all__'

# --- Delivery Order Serializers ---
class DeliveryOrderSerializer(serializers.ModelSerializer):
    # 'items' is a write-only field for accepting a list of product IDs and quantities
    items = serializers.ListField(
        child=serializers.DictField(), write_only=True, required=False
    )
    # 'parsed_items' is a read-only field to return the deserialized items_json
    parsed_items = serializers.SerializerMethodField(read_only=True)
    user = UserSerializer(read_only=True) # User is read-only

    class Meta:
        model = DeliveryOrder
        fields = '__all__'
        read_only_fields = ('total_amount', 'created_at', 'updated_at', 'user')

    def get_parsed_items(self, obj):
        # This method will be called to get the value for 'parsed_items'
        return obj.get_items()

    def create(self, validated_data):
        items_data = validated_data.pop('items', [])
        
        # Link delivery order to the current user if available in context
        user = self.context['request'].user if 'request' in self.context and self.context['request'].user.is_authenticated else None
        
        total_amount = Decimal('0.00')
        for item_data in items_data:
            product_id = item_data.get('product_id')
            quantity = item_data.get('quantity')
            price_at_time_of_sale = Decimal(str(item_data.get('price_at_time_of_sale', '0.00')))

            if not product_id or not quantity or quantity <= 0:
                raise serializers.ValidationError("Invalid item data provided for delivery order.")

            try:
                product = Product.objects.get(id=product_id)
            except Product.DoesNotExist:
                raise serializers.ValidationError(f"Product with ID {product_id} does not exist.")

            if product.stock < quantity:
                raise serializers.ValidationError(
                    f"Not enough stock for {product.name}. Available: {product.stock}, Requested: {item_data['quantity']}"
                )
            total_amount += price_at_time_of_sale * quantity
            product.stock -= quantity
            product.save()

        delivery_order = DeliveryOrder.objects.create(total_amount=total_amount, user=user, **validated_data)
        delivery_order.set_items(items_data) # Use the model's method to serialize items to JSON
        delivery_order.save()
        return delivery_order

    def update(self, instance, validated_data):
        items_data = validated_data.pop('items', None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if items_data is not None:
            # Update items_json and recalculate total_amount
            instance.set_items(items_data)
            total_amount = Decimal('0.00')
            for item_data in items_data:
                total_amount += Decimal(str(item_data.get('price_at_time_of_sale', '0.00'))) * item_data.get('quantity', 0)
            instance.total_amount = total_amount

        instance.save()
        return instance

# --- UI Settings Serializers ---
class UISettingsSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True) # User is read-only

    class Meta:
        model = UISettings
        fields = '__all__'
        read_only_fields = ('user',) # user is set automatically by the viewset

# --- Held Order Serializers ---
class HeldOrderSerializer(serializers.ModelSerializer):
    # This field accepts the list of dictionaries from the frontend
    items = serializers.ListField(
        child=serializers.DictField(), write_only=True, required=False
    )
    # This field is for output, converting the stored JSON string back to a list of dicts
    parsed_items = serializers.SerializerMethodField(read_only=True)
    user = UserSerializer(read_only=True) # Display user info, but don't allow writing

    class Meta:
        model = HeldOrder
        fields = '__all__'
        # items_json is managed internally by set_items/get_items methods on the model
        # so it should be read_only and not expected in input
        read_only_fields = ('items_json', 'total_amount', 'status', 'held_at', 'user') 

    def get_parsed_items(self, obj):
        # This method will be called to get the value for 'parsed_items'
        return obj.get_items()

    def create(self, validated_data):
        items_data = validated_data.pop('items', [])
        
        # Calculate total_amount from items_data BEFORE creating the HeldOrder instance
        total_amount = Decimal('0.00')
        for item_data in items_data:
            # Ensure price is Decimal for calculation
            price = Decimal(str(item_data.get('price', '0.00')))
            quantity = item_data.get('quantity', 0)
            total_amount += price * quantity
        
        # The 'user' is already passed to serializer.save() by the viewset's perform_create.
        # It will be present in validated_data if passed as an extra kwarg.
        # We should NOT try to get it from context and pass it again, as that causes the TypeError.
        user_from_validated_data = validated_data.pop('user', None) 
        
        held_order = HeldOrder.objects.create(total_amount=total_amount, user=user_from_validated_data, **validated_data)
        held_order.set_items(items_data) # Use the model's method to serialize items to JSON
        held_order.save()
        return held_order

    def update(self, instance, validated_data):
        items_data = validated_data.pop('items', None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if items_data is not None:
            instance.set_items(items_data)
            total_amount = Decimal('0.00')
            for item_data in items_data:
                price = Decimal(str(item_data.get('price', '0.00')))
                quantity = item_data.get('quantity', 0)
                total_amount += price * quantity
            instance.total_amount = total_amount

        instance.save()
        return instance
