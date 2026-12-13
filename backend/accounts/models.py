from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    STUDENT, TEACHER = "student", "teacher"
    ROLE_CHOICES = [(STUDENT, "Student"), (TEACHER, "Teacher")]

    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default=STUDENT)
    roll_number = models.CharField(max_length=30, blank=True)
    department = models.CharField(max_length=50, blank=True)
    face_encoding = models.TextField(blank=True, help_text="JSON list of 128 floats")
    face_image = models.ImageField(upload_to="faces/", null=True, blank=True)

    @property
    def full_name(self):
        return self.get_full_name() or self.username
