from django.conf import settings
from django.db import models
from django.utils import timezone


class Exam(models.Model):
    DRAFT, PUBLISHED = "draft", "published"
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()
    duration = models.PositiveIntegerField(default=60, help_text="minutes")
    status = models.CharField(max_length=10, choices=[(DRAFT, "Draft"), (PUBLISHED, "Published")], default=DRAFT)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="exams")
    assigned_students = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="assigned_exams")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-start_time"]

    @property
    def live_status(self):
        if self.status == self.DRAFT:
            return "draft"
        now = timezone.now()
        if now < self.start_time:
            return "scheduled"
        if now <= self.end_time:
            return "active"
        return "completed"

    def __str__(self):
        return self.title


class Question(models.Model):
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="questions")
    text = models.TextField()
    option_a = models.CharField(max_length=500)
    option_b = models.CharField(max_length=500)
    option_c = models.CharField(max_length=500, blank=True)
    option_d = models.CharField(max_length=500, blank=True)
    correct_answer = models.CharField(max_length=1, choices=[(c, c) for c in "ABCD"])
    marks = models.PositiveIntegerField(default=1)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]
