# pos_system/pos_system/urls.py
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    # FIX: Place admin/ path FIRST to ensure it's matched before any catch-all
    path('admin/', admin.site.urls), 
    
    path('accounts/', include('django.contrib.auth.urls')), # For Django's built-in auth views
    path('', include('pos_app.urls')), # This line includes your app's URLs, including the root path
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT) # If you handle media files
