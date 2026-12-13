from django.contrib import admin
from .models import Answer, Attempt, Violation

admin.site.register(Attempt)
admin.site.register(Answer)
admin.site.register(Violation)
