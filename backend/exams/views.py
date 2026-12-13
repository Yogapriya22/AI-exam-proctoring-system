from django.db.models import Count
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView
from accounts.models import User
from accounts.permissions import IsTeacher
from .models import Exam
from .serializers import ExamSerializer


class ExamListCreate(generics.ListCreateAPIView):
    permission_classes = [IsTeacher]
    serializer_class = ExamSerializer

    def get_queryset(self):
        return Exam.objects.filter(created_by=self.request.user).prefetch_related("questions")


class ExamDetail(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsTeacher]
    serializer_class = ExamSerializer

    def get_queryset(self):
        return Exam.objects.filter(created_by=self.request.user).prefetch_related("questions")


class AssignStudents(APIView):
    permission_classes = [IsTeacher]

    def _exam(self, request, pk):
        return generics.get_object_or_404(Exam, pk=pk, created_by=request.user)

    def get(self, request, pk):
        exam = self._exam(request, pk)
        return Response({"title": exam.title, "student_ids": list(exam.assigned_students.values_list("id", flat=True))})

    def post(self, request, pk):
        exam = self._exam(request, pk)
        ids = request.data.get("student_ids", [])
        exam.assigned_students.set(User.objects.filter(id__in=ids, role="student"))
        return Response({"message": f"{exam.assigned_students.count()} students assigned."})


class TeacherDashboard(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        exams = list(Exam.objects.filter(created_by=request.user).annotate(qc=Count("questions")))
        stats = {"total": len(exams), "active_scheduled": 0, "completed": 0, "drafts": 0}
        for e in exams:
            s = e.live_status
            if s in ("active", "scheduled"): stats["active_scheduled"] += 1
            elif s == "completed": stats["completed"] += 1
            else: stats["drafts"] += 1
        recent = [{"id": e.id, "title": e.title, "questions": e.qc, "start_time": e.start_time,
                   "end_time": e.end_time, "status": e.live_status} for e in exams[:5]]
        return Response({"stats": stats, "recent": recent})
