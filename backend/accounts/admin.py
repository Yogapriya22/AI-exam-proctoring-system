from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("Proctoring", {"fields": ("role", "roll_number", "department", "face_image")}),)
    list_display = ("username", "email", "role", "roll_number", "department")
