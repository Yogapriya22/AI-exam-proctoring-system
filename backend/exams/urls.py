from django.urls import path
from . import views

urlpatterns = [
    path("teacher/dashboard/", views.TeacherDashboard.as_view()),
    path("exams/", views.ExamListCreate.as_view()),
    path("exams/<int:pk>/", views.ExamDetail.as_view()),
    path("exams/<int:pk>/assign/", views.AssignStudents.as_view()),
]
