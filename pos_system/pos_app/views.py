# pos_system/pos_app/views.py

from rest_framework import viewsets, status, serializers
from rest_framework.response import Response
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from django.contrib.auth import authenticate, login, logout
from django.db.models import Sum, F, ExpressionWrapper, Q
from django.db.models.functions import Coalesce
from datetime import datetime, date, timedelta
from django.utils import timezone
from decimal import Decimal # Import Decimal for type checking and calculations
import json # Import json for DeliveryOrder items_json serialization

# FIX: Import render from django.shortcuts
from django.shortcuts import render 

from .models import User, Category, Product, Supplier, Order, OrderItem, Table, Reservation, DeliveryOrder, UISettings, HeldOrder
from .serializers import (
    UserSerializer, RegisterSerializer, CategorySerializer, ProductSerializer,
    SupplierSerializer, OrderSerializer, TableSerializer, ReservationSerializer,
    DeliveryOrderSerializer, UISettingsSerializer, HeldOrderSerializer
)

# Define a global tax rate for consistency (or fetch from settings if configurable)
TAX_RATE = Decimal('0.05')

# --- Authentication Views (API) ---
class AuthViewSet(viewsets.GenericViewSet):
    permission_classes = [AllowAny]

    @action(detail=False, methods=['post'])
    def register(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['post'])
    def login(self, request):
        username = request.data.get('username')
        password = request.data.get('password')
        user = authenticate(request, username=username, password=password)
        if user:
            login(request, user)
            return Response(UserSerializer(user).data)
        return Response({'detail': 'Invalid credentials'}, status=status.HTTP_401_UNAUTHORIZED)

    @action(detail=False, methods=['post'])
    def logout(self, request):
        logout(request)
        return Response({'detail': 'Successfully logged out.'}, status=status.HTTP_200_OK)

# --- User Views (API) ---
class UserViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated] # Only authenticated users can view users

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def user_info(self, request):
        """
        Returns information about the currently logged-in user.
        """
        user = request.user
        if user.is_authenticated:
            return Response(UserSerializer(user).data)
        return Response({'detail': 'Not authenticated.'}, status=status.HTTP_401_UNAUTHORIZED)

# --- Category Views (API) ---
class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated]

# --- Product Views (API) ---
class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.all()
    serializer_class = ProductSerializer
    permission_classes = [IsAuthenticated]

# --- Supplier Views (API) ---
class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [IsAuthenticated]

# --- Order Views (API) ---
class OrderViewSet(viewsets.ModelViewSet):
    queryset = Order.objects.all()
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        # When creating an order, link it to the current authenticated user (cashier/admin)
        serializer.save(user=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def mpesa_stk_push(self, request, pk=None):
        order = self.get_object()
        phone_number = request.data.get('phone_number')
        amount = request.data.get('amount')

        if not phone_number or not amount:
            return Response({'detail': 'Phone number and amount are required.'}, status=status.HTTP_400_BAD_REQUEST)

        # Simulate Mpesa STK Push
        # In a real scenario, you would integrate with a Mpesa API here.
        # This simulation immediately marks the payment as completed.
        order.payment_status = 'Completed'
        order.transaction_id = f"MPESA_SIM_{timezone.now().timestamp()}" # Simulate a transaction ID
        order.payment_method = 'Mpesa'
        order.save()

        return Response({'message': 'Mpesa STK Push simulated successfully.', 'payment_status': order.payment_status, 'transaction_id': order.transaction_id})

    @action(detail=False, methods=['get'], url_path='reports', permission_classes=[IsAuthenticated])
    def reports(self, request):
        """
        Generates accounting reports for orders, with optional date filtering.
        """
        start_date_str = request.query_params.get('start_date')
        end_date_str = request.query_params.get('end_date')

        orders_query = Order.objects.filter(payment_status='Completed') # Only consider completed orders for reports

        if start_date_str:
            try:
                start_date = datetime.strptime(start_date_str, '%Y-%m-%d').date()
                orders_query = orders_query.filter(order_date__date__gte=start_date)
            except ValueError:
                return Response({"detail": "Invalid start_date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        if end_date_str:
            try:
                end_date = datetime.strptime(end_date_str, '%Y-%m-%d').date()
                # To include the entire end day, filter up to the end of that day
                orders_query = orders_query.filter(order_date__date__lte=end_date)
            except ValueError:
                return Response({"detail": "Invalid end_date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        # Calculate overall stats
        total_revenue = orders_query.aggregate(total=Coalesce(Sum('total_amount'), Decimal('0.00')))['total']
        total_orders = orders_query.count()

        # Calculate sales by payment method
        sales_by_payment_method = {
            'Cash': Decimal('0.00'),
            'Card': Decimal('0.00'),
            'Mpesa': Decimal('0.00'),
        }
        # Iterate through orders to sum up by payment method
        for order in orders_query:
            method = order.payment_method or 'Cash' # Default to Cash if method is null
            # Ensure the method key exists before adding
            if method in sales_by_payment_method:
                sales_by_payment_method[method] += order.total_amount
            else:
                # If an unexpected method appears, add it to Cash or log
                sales_by_payment_method['Cash'] += order.total_amount # Fallback

        # Calculate total tax collected
        # Assuming total_amount already includes tax, and TAX_RATE is known
        total_tax_collected = total_revenue - (total_revenue / (1 + TAX_RATE))
        
        # Detailed sales (list of orders) - sorted by latest first
        detailed_sales = OrderSerializer(orders_query.order_by('-order_date'), many=True).data

        response_data = {
            'total_revenue': total_revenue,
            'total_orders': total_orders,
            'sales_by_payment_method': sales_by_payment_method,
            'total_tax_collected': total_tax_collected,
            'detailed_sales': detailed_sales,
        }

        return Response(response_data, status=status.HTTP_200_OK)


# --- Table Views (API) ---
class TableViewSet(viewsets.ModelViewSet):
    queryset = Table.objects.all()
    serializer_class = TableSerializer
    permission_classes = [IsAuthenticated]

# --- Reservation Views (API) ---
class ReservationViewSet(viewsets.ModelViewSet):
    queryset = Reservation.objects.all()
    serializer_class = ReservationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = super().get_queryset()
        date_param = self.request.query_params.get('date')
        status_param = self.request.query_params.get('status')
        search_param = self.request.query_params.get('search')

        if date_param:
            queryset = queryset.filter(date=date_param)
        if status_param and status_param != 'All':
            queryset = queryset.filter(status=status_param)
        if search_param:
            queryset = queryset.filter(
                Q(customer_name__icontains=search_param) |
                Q(customer_phone__icontains=search_param) |
                Q(notes__icontains=search_param)
            )
        return queryset.order_by('date', 'time') # Order by date and time by default

# --- Delivery Order Views (API) ---
class DeliveryOrderViewSet(viewsets.ModelViewSet):
    queryset = DeliveryOrder.objects.all()
    serializer_class = DeliveryOrderSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        # Link delivery order to the current authenticated user (e.g., cashier)
        serializer.save(user=self.request.user)

    def get_queryset(self):
        queryset = super().get_queryset()
        status_param = self.request.query_params.get('status')
        courier_param = self.request.query_params.get('courier')
        search_param = self.request.query_params.get('search')

        if status_param and status_param != 'All':
            queryset = queryset.filter(status=status_param)
        if courier_param and courier_param != 'All':
            queryset = queryset.filter(courier=courier_param)
        if search_param:
            queryset = queryset.filter(
                Q(customer_name__icontains=search_param) |
                Q(address__icontains=search_param) |
                Q(notes__icontains=search_param) |
                Q(items_json__icontains=search_param) # Search within JSON items
            )
        return queryset.order_by('-created_at') # Order by most recent first

# --- Held Order Views (API) ---
class HeldOrderViewSet(viewsets.ModelViewSet):
    queryset = HeldOrder.objects.all()
    serializer_class = HeldOrderSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        # Link held order to the current authenticated user
        serializer.save(user=self.request.user)
    
    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def recall(self, request, pk=None):
        held_order = self.get_object()
        if held_order.status != 'Held':
            return Response({'message': 'This order cannot be recalled.'}, status=status.HTTP_400_BAD_REQUEST)
        
        # Mark as recalled
        held_order.status = 'Recalled'
        held_order.save()

        # Return the items and customer info to populate the frontend cart
        # Ensure items are in a format consumable by the frontend cart (list of dicts)
        recalled_items = held_order.get_items() 
        
        return Response({
            'message': 'Held order recalled successfully!',
            'items': recalled_items,
            'customer_name': held_order.customer_name,
            'customer_phone': held_order.customer_phone,
            'total_amount': held_order.total_amount
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def complete(self, request, pk=None):
        held_order = self.get_object()
        if held_order.status not in ['Held', 'Recalled']:
            return Response({'message': 'This order cannot be completed from its current status.'}, status=status.HTTP_400_BAD_REQUEST)
        
        # In a real scenario, you might create a new 'Order' instance from this held_order
        # and process payment. For this simulation, we just mark it as completed.
        held_order.status = 'Completed'
        held_order.save()
        return Response({'message': 'Held order marked as completed.'}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def cancel(self, request, pk=None):
        held_order = self.get_object()
        if held_order.status not in ['Held', 'Recalled']:
            return Response({'message': 'This order cannot be cancelled from its current status.'}, status=status.HTTP_400_BAD_REQUEST)
        
        held_order.status = 'Cancelled'
        held_order.save()
        return Response({'message': 'Held order cancelled.'}, status=status.HTTP_200_OK)


# --- UI Settings Views (API) ---
class UISettingsViewSet(viewsets.ModelViewSet):
    queryset = UISettings.objects.all()
    serializer_class = UISettingsSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        # Ensure users can only access their own UI settings
        return UISettings.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        # Automatically link settings to the current user
        serializer.save(user=self.request.user)

    @action(detail=False, methods=['get', 'put', 'delete'], permission_classes=[IsAuthenticated])
    def me(self, request):
        """
        Allows a user to get, update, or delete their own UI settings.
        """
        try:
            # Try to get the settings for the current user
            instance = UISettings.objects.get(user=request.user)
        except UISettings.DoesNotExist:
            # If settings don't exist for this user, return default or create
            if request.method == 'GET':
                # For GET, if not found, return a default representation
                return Response(UISettingsSerializer(UISettings(user=request.user)).data, status=status.HTTP_200_OK)
            elif request.method == 'PUT':
                # For PUT, if not found, create a new one
                serializer = self.get_serializer(data=request.data)
                serializer.is_valid(raise_exception=True)
                serializer.save(user=request.user)
                return Response(serializer.data, status=status.HTTP_201_CREATED)
            else:
                return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        if request.method == 'GET':
            serializer = self.get_serializer(instance)
            return Response(serializer.data)
        elif request.method == 'PUT':
            serializer = self.get_serializer(instance, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data)
        elif request.method == 'DELETE':
            instance.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)

# --- HTML Views (for serving templates) ---

def login_view(request):
    return render(request, 'login.html')

def register_view(request):
    return render(request, 'register.html')

def cashier_view(request):
    return render(request, 'cashier_dashboard.html')

def admin_dashboard_view(request):
    return render(request, 'index.html')

# --- Dashboard Stats API (Admin specific) ---
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard_stats(request):
    # Calculate statistics from your Django models
    total_products = Product.objects.count()
    total_categories = Category.objects.count()
    total_suppliers = Supplier.objects.count()
    total_orders = Order.objects.count()

    # Sum of 'total_amount' field from all orders
    total_revenue = Order.objects.aggregate(total=Coalesce(Sum('total_amount'), Decimal('0.00')))['total']

    # Count products with stock less than a threshold (e.g., 10)
    low_stock_items = Product.objects.filter(stock__lt=10).count()

    # Sum of quantities from all order items
    total_items_sold = OrderItem.objects.aggregate(total=Coalesce(Sum('quantity'), 0))['total']

    # Fetch recent orders (e.g., last 5 completed orders)
    recent_orders = Order.objects.filter(payment_status='Completed').order_by('-order_date')[:5]
    recent_orders_data = OrderSerializer(recent_orders, many=True).data


    data = {
        'total_products': total_products,
        'total_categories': total_categories,
        'total_suppliers': total_suppliers,
        'total_orders': total_orders,
        'total_revenue': total_revenue,
        'low_stock_items': low_stock_items,
        'total_items_sold': total_items_sold,
        'recent_orders': recent_orders_data,
    }

    return Response(data)
