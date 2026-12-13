from django.db import transaction
from rest_framework import serializers
from .models import Exam, Question


class QuestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Question
        fields = ["id", "text", "option_a", "option_b", "option_c", "option_d", "correct_answer", "marks", "order"]
        read_only_fields = ["id"]


class ExamSerializer(serializers.ModelSerializer):
    questions = QuestionSerializer(many=True, required=False)
    live_status = serializers.CharField(read_only=True)
    question_count = serializers.IntegerField(source="questions.count", read_only=True)

    class Meta:
        model = Exam
        fields = ["id", "title", "description", "start_time", "end_time", "duration", "status",
                  "live_status", "question_count", "questions"]

    def validate(self, data):
        start = data.get("start_time", getattr(self.instance, "start_time", None))
        end = data.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_time": "End time must be after start time."})
        if data.get("duration", 1) < 1:
            raise serializers.ValidationError({"duration": "Duration must be at least 1 minute."})
        qs = data.get("questions")
        if data.get("status") == "published" and qs is not None and len(qs) == 0:
            raise serializers.ValidationError({"questions": "Add at least one question before publishing."})
        for q in qs or []:
            if not q.get("text", "").strip():
                raise serializers.ValidationError({"questions": "Every question needs text."})
        return data

    def _save_questions(self, exam, questions):
        Question.objects.bulk_create([Question(exam=exam, **{**q, "order": i}) for i, q in enumerate(questions)])

    @transaction.atomic
    def create(self, validated):
        questions = validated.pop("questions", [])
        exam = Exam.objects.create(created_by=self.context["request"].user, **validated)
        self._save_questions(exam, questions)
        return exam

    @transaction.atomic
    def update(self, instance, validated):
        questions = validated.pop("questions", None)
        for k, v in validated.items():
            setattr(instance, k, v)
        instance.save()
        if questions is not None:
            if instance.attempts.exists():
                raise serializers.ValidationError({"questions": "Questions cannot be changed after students have started."})
            instance.questions.all().delete()
            self._save_questions(instance, questions)
        return instance
