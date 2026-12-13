import json
from collections import Counter
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsStudent, IsTeacher
from exams.models import Exam
from . import ai
from .models import Answer, Attempt, Violation


# ------------------------------------------------------------------ helpers
def remaining_seconds(attempt):
    """Per-student timer, capped by the exam's end time."""
    deadline = min(attempt.started_at + timedelta(minutes=attempt.exam.duration), attempt.exam.end_time)
    return max(0, int((deadline - timezone.now()).total_seconds()))


def grade(attempt):
    answers = {a.question_id: a.selected for a in attempt.answers.all()}
    qs = list(attempt.exam.questions.all())
    attempt.total_marks = sum(q.marks for q in qs)
    attempt.score = sum(q.marks for q in qs if answers.get(q.id) == q.correct_answer)


def finalize(attempt):
    if attempt.submitted_at:
        return
    grade(attempt)
    attempt.submitted_at = timezone.now()
    attempt.save()


def log_violation(attempt, vtype, description, image=None):
    """Store a violation unless the same type was logged within the cooldown window."""
    since = timezone.now() - timedelta(seconds=settings.VIOLATION_COOLDOWN_SECONDS)
    if attempt.violations.filter(type=vtype, timestamp__gte=since).exists():
        return None
    v = Violation(attempt=attempt, type=vtype, severity=Violation.SEVERITY.get(vtype, "low"), description=description)
    if image is not None:
        try:
            v.screenshot.save(f"a{attempt.id}_{vtype}.jpg", ContentFile(ai.to_jpeg(image)), save=False)
        except Exception:
            pass
    v.save()
    return v


def vio_json(v, request=None):
    url = v.screenshot.url if v.screenshot else None
    if url and request:
        url = request.build_absolute_uri(url)
    return {"id": v.id, "type": v.type, "severity": v.severity, "description": v.description,
            "timestamp": v.timestamp, "screenshot": url}


def my_attempt(request, pk):
    return get_object_or_404(Attempt, pk=pk, student=request.user)


# ------------------------------------------------------------------ student flow
class StudentExamList(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        now = timezone.now()
        exams = Exam.objects.filter(assigned_students=request.user, status="published", end_time__gt=now)
        done = set(Attempt.objects.filter(student=request.user, submitted_at__isnull=False).values_list("exam_id", flat=True))
        out = []
        for e in exams.order_by("start_time"):
            if e.id in done:
                continue
            out.append({"id": e.id, "title": e.title, "description": e.description, "duration": e.duration,
                        "start_time": e.start_time, "end_time": e.end_time, "questions": e.questions.count(),
                        "can_start": e.start_time <= now <= e.end_time,
                        "seconds_left": max(0, int((e.end_time - now).total_seconds())),
                        "seconds_to_start": max(0, int((e.start_time - now).total_seconds()))})
        return Response(out)


class StartExam(APIView):
    permission_classes = [IsStudent]

    def post(self, request, pk):
        exam = get_object_or_404(Exam, pk=pk, assigned_students=request.user, status="published")
        now = timezone.now()
        if now < exam.start_time:
            return Response({"detail": "This exam has not started yet."}, status=403)
        if now > exam.end_time:
            return Response({"detail": "This exam has ended."}, status=403)
        attempt = Attempt.objects.filter(exam=exam, student=request.user).first()
        if attempt and attempt.submitted_at:
            return Response({"detail": "You have already submitted this exam."}, status=403)

        frame = request.data.get("frame")
        if not frame:
            return Response({"detail": "A camera frame is required for face verification."}, status=400)
        try:
            stored = json.loads(request.user.face_encoding) if request.user.face_encoding else None
            ok, msg = ai.verify_face(frame, stored)
        except ai.FaceError as e:
            return Response({"detail": str(e)}, status=503)
        if not ok:
            return Response({"detail": msg}, status=400)

        if not attempt:
            attempt = Attempt.objects.create(exam=exam, student=request.user, face_verified=True)
        else:
            attempt.face_verified = True
            attempt.save(update_fields=["face_verified"])

        remaining = remaining_seconds(attempt)
        if remaining <= 0:
            finalize(attempt)
            return Response({"detail": "Your time is over."}, status=403)

        questions = [{"id": q.id, "text": q.text, "marks": q.marks,
                      "options": {k: v for k, v in zip("ABCD", [q.option_a, q.option_b, q.option_c, q.option_d]) if v}}
                     for q in exam.questions.all()]
        saved = {a.question_id: a.selected for a in attempt.answers.all()}
        return Response({"attempt_id": attempt.id, "title": exam.title, "remaining_seconds": remaining,
                         "questions": questions, "answers": saved, "message": msg})


class SaveAnswer(APIView):
    permission_classes = [IsStudent]

    def post(self, request, pk):
        attempt = my_attempt(request, pk)
        if attempt.submitted_at:
            return Response({"detail": "Already submitted."}, status=403)
        q = get_object_or_404(attempt.exam.questions, pk=request.data.get("question"))
        sel = request.data.get("selected", "")
        Answer.objects.update_or_create(attempt=attempt, question=q, defaults={"selected": sel})
        return Response({"saved": True})


class SubmitExam(APIView):
    permission_classes = [IsStudent]

    def post(self, request, pk):
        attempt = my_attempt(request, pk)
        if attempt.submitted_at:
            return Response({"message": "Already submitted."})
        for qid, sel in (request.data.get("answers") or {}).items():
            q = attempt.exam.questions.filter(pk=qid).first()
            if q:
                Answer.objects.update_or_create(attempt=attempt, question=q, defaults={"selected": sel or ""})
        finalize(attempt)
        cache.delete_many([k for k in (f"streak:{attempt.id}:{t}" for t, _ in Violation.TYPES)])
        return Response({"message": "Exam submitted.", "score": attempt.score, "total": attempt.total_marks})


class AnalyzeFrame(APIView):
    """Receives a Base64 webcam frame, runs the AI pipeline, applies streak + cooldown rules."""
    permission_classes = [IsStudent]

    def post(self, request, pk):
        attempt = my_attempt(request, pk)
        if attempt.submitted_at:
            return Response({"detail": "Exam already submitted."}, status=403)
        frame = request.data.get("frame")
        if not frame:
            return Response({"detail": "frame required"}, status=400)
        try:
            stored = json.loads(request.user.face_encoding) if request.user.face_encoding else None
            result = ai.analyze_frame(frame, stored)
        except Exception as e:
            return Response({"detail": f"Could not analyse frame: {e}"}, status=400)

        current = {e["type"]: e for e in result["events"]}
        logged = []
        for vtype, _label in Violation.TYPES:
            key = f"streak:{attempt.id}:{vtype}"
            if vtype in current:
                n = cache.get(key, 0) + 1
                cache.set(key, n, 300)
                if n >= settings.VIOLATION_STREAK.get(vtype, 1):
                    v = log_violation(attempt, vtype, current[vtype]["description"], result["image"])
                    if v:
                        logged.append(vio_json(v))
            else:
                cache.delete(key)  # streak broken -> single-frame glitches are ignored
        return Response({"faces": result["faces"], "violations": logged,
                         "flags": [e["description"] for e in result["events"]]})


class BrowserViolation(APIView):
    """Tab switch / window blur / camera off events reported by the browser."""
    permission_classes = [IsStudent]
    ALLOWED = {"tab_switch": "Student switched browser tab", "window_blur": "Window focus lost",
               "camera_off": "Camera stopped or was blocked"}

    def post(self, request, pk):
        attempt = my_attempt(request, pk)
        vtype = request.data.get("type")
        if attempt.submitted_at or vtype not in self.ALLOWED:
            return Response({"detail": "Invalid"}, status=400)
        v = Violation.objects.create(attempt=attempt, type=vtype, severity=Violation.SEVERITY[vtype],
                                     description=self.ALLOWED[vtype])
        return Response({"violation": vio_json(v)})


class MyResults(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        qs = Attempt.objects.filter(student=request.user, submitted_at__isnull=False).select_related("exam")
        return Response([{"exam": a.exam.title, "score": a.score, "total": a.total_marks,
                          "percentage": a.percentage, "submitted_at": a.submitted_at} for a in qs])


# ------------------------------------------------------------------ teacher reports
class ExamResults(APIView):
    permission_classes = [IsTeacher]

    def get(self, request, pk):
        exam = get_object_or_404(Exam, pk=pk, created_by=request.user)
        rows = []
        for a in exam.attempts.select_related("student"):
            rows.append({"attempt_id": a.id, "student": a.student.full_name, "roll_number": a.student.roll_number,
                         "score": a.score, "total": a.total_marks, "percentage": a.percentage,
                         "submitted": bool(a.submitted_at), "submitted_at": a.submitted_at})
        return Response({"exam": exam.title, "assigned": exam.assigned_students.count(), "results": rows})


class ProctoringReport(APIView):
    permission_classes = [IsTeacher]

    def get(self, request, pk):
        exam = get_object_or_404(Exam, pk=pk, created_by=request.user)
        rows = []
        for a in exam.attempts.select_related("student").prefetch_related("violations"):
            vs = list(a.violations.all())
            rows.append({"attempt_id": a.id, "student": a.student.full_name, "roll_number": a.student.roll_number,
                         "face_verified": a.face_verified, "total_violations": len(vs),
                         "breakdown": dict(Counter(v.type for v in vs)),
                         "high_severity": sum(v.severity == "high" for v in vs),
                         "percentage": a.percentage, "submitted": bool(a.submitted_at)})
        return Response({"exam": exam.title, "report": rows})


class AttemptViolations(APIView):
    permission_classes = [IsTeacher]

    def get(self, request, pk):
        a = get_object_or_404(Attempt, pk=pk, exam__created_by=request.user)
        return Response([vio_json(v, request) for v in a.violations.all()])


class AIStatus(APIView):
    permission_classes = []
    authentication_classes = []

    def get(self, request):
        return Response(ai.availability())
