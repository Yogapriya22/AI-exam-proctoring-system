from django.urls import path
from . import views

urlpatterns = [
    path("ai-status/", views.AIStatus.as_view()),
    path("student/exams/", views.StudentExamList.as_view()),
    path("student/results/", views.MyResults.as_view()),
    path("exams/<int:pk>/start/", views.StartExam.as_view()),
    path("attempts/<int:pk>/answer/", views.SaveAnswer.as_view()),
    path("attempts/<int:pk>/submit/", views.SubmitExam.as_view()),
    path("attempts/<int:pk>/analyze/", views.AnalyzeFrame.as_view()),
    path("attempts/<int:pk>/violation/", views.BrowserViolation.as_view()),
    path("attempts/<int:pk>/violations/", views.AttemptViolations.as_view()),
    path("exams/<int:pk>/results/", views.ExamResults.as_view()),
    path("exams/<int:pk>/proctoring-report/", views.ProctoringReport.as_view()),
]
