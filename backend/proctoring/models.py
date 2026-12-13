from django.conf import settings
from django.db import models
from exams.models import Exam, Question


class Attempt(models.Model):
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="attempts")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="attempts")
    started_at = models.DateTimeField(auto_now_add=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    face_verified = models.BooleanField(default=False)
    score = models.PositiveIntegerField(default=0)
    total_marks = models.PositiveIntegerField(default=0)

    class Meta:
        unique_together = ("exam", "student")

    @property
    def percentage(self):
        return round(100 * self.score / self.total_marks, 1) if self.total_marks else 0.0


class Answer(models.Model):
    attempt = models.ForeignKey(Attempt, on_delete=models.CASCADE, related_name="answers")
    question = models.ForeignKey(Question, on_delete=models.CASCADE)
    selected = models.CharField(max_length=1, blank=True)

    class Meta:
        unique_together = ("attempt", "question")


class Violation(models.Model):
    TYPES = [("no_face", "No face"), ("multiple_faces", "Multiple faces"), ("looking_away", "Looking away"),
             ("phone_detected", "Phone detected"), ("book_detected", "Book detected"),
             ("face_mismatch", "Face mismatch"), ("tab_switch", "Tab switch"),
             ("window_blur", "Window blur"), ("camera_off", "Camera off")]
    SEVERITY = {"no_face": "medium", "multiple_faces": "high", "looking_away": "low", "phone_detected": "high",
                "book_detected": "medium", "face_mismatch": "high", "tab_switch": "medium",
                "window_blur": "low", "camera_off": "high"}

    attempt = models.ForeignKey(Attempt, on_delete=models.CASCADE, related_name="violations")
    type = models.CharField(max_length=20, choices=TYPES)
    severity = models.CharField(max_length=10, default="low")
    description = models.CharField(max_length=255, blank=True)
    screenshot = models.ImageField(upload_to="violations/", null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["timestamp"]
