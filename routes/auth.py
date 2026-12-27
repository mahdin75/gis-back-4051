import re

from flask import Blueprint, jsonify, request
from flask_login import current_user, login_required, login_user, logout_user

from models import User, db

auth_bp = Blueprint("auth", __name__, url_prefix="/auth")

USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,32}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _json_error(message, status=400):
    return jsonify({"ok": False, "error": message}), status


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not USERNAME_RE.match(username):
        return _json_error(
            "Username must be 3–32 characters and use letters, numbers, or underscores."
        )
    if not EMAIL_RE.match(email):
        return _json_error("Please provide a valid email address.")
    if len(password) < 8:
        return _json_error("Password must be at least 8 characters.")
    if User.query.filter_by(username=username).first():
        return _json_error("That username is already taken.", 409)
    if User.query.filter_by(email=email).first():
        return _json_error("That email is already registered.", 409)

    user = User(username=username, email=email)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    login_user(user, remember=True)
    return jsonify({"ok": True, "user": user.to_dict()}), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("username") or data.get("email") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return _json_error("Username/email and password are required.")

    user = User.query.filter(
        (User.username == identifier) | (User.email == identifier.lower())
    ).first()
    if user is None or not user.check_password(password):
        return _json_error("Invalid credentials.", 401)

    login_user(user, remember=True)
    return jsonify({"ok": True, "user": user.to_dict()})


@auth_bp.route("/logout", methods=["POST"])
@login_required
def logout():
    logout_user()
    return jsonify({"ok": True})


@auth_bp.route("/me", methods=["GET"])
def me():
    if current_user.is_authenticated:
        return jsonify({"ok": True, "authenticated": True, "user": current_user.to_dict()})
    return jsonify({"ok": True, "authenticated": False, "user": None})
