import json
from django.core.files.base import ContentFile
from rest_framework import serializers
from proctoring import ai
from .models import User


class UserSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="full_name", read_only=True)
    has_face = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "name", "role",
                  "roll_number", "department", "has_face"]

    def get_has_face(self, obj):
        return bool(obj.face_encoding)


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    confirm_password = serializers.CharField(write_only=True)
    face_image = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ["username", "email", "first_name", "last_name", "password", "confirm_password",
                  "role", "roll_number", "department", "face_image"]

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, data):
        if data["password"] != data["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
            
        if data.get("role", "student") == "student":
            if not data.get("roll_number"):
                raise serializers.ValidationError({"roll_number": "Roll number is required for students."})
            if not data.get("face_image"):
                raise serializers.ValidationError({"face_image": "Capture your face before registering."})
            try:
                encoding = ai.encode_registration_face(data["face_image"])
            except ai.FaceError as e:
                raise serializers.ValidationError({"face_image": str(e)})
            data["_encoding"] = encoding
        return data

    def create(self, validated):
        validated.pop("confirm_password")
        face_b64 = validated.pop("face_image", "")
        encoding = validated.pop("_encoding", None)
        password = validated.pop("password")
        user = User(**validated)
        user.set_password(password)  # hashed with PBKDF2
        if encoding:
            user.face_encoding = json.dumps(encoding)
        user.save()
        if face_b64 and encoding is not None:
            try:
                raw = ai.b64_bytes(face_b64)
                user.face_image.save(f"{user.username}.jpg", ContentFile(raw), save=True)
            except Exception:
                pass
        return user
