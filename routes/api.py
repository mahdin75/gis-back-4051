import uuid
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request
from flask_login import current_user, login_required
from werkzeug.utils import secure_filename

from models import CATEGORIES, Review, TouristSpot, db

api_bp = Blueprint("api", __name__, url_prefix="/api")


def _json_error(message, status=400):
    return jsonify({"ok": False, "error": message}), status


def _allowed_file(filename: str) -> bool:
    if "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in current_app.config["ALLOWED_EXTENSIONS"]


def _save_upload(file_storage):
    if file_storage is None or not file_storage.filename:
        return None
    if not _allowed_file(file_storage.filename):
        raise ValueError("Image must be a PNG, JPG, GIF, or WebP file.")

    original = secure_filename(file_storage.filename)
    if "." not in original:
        raise ValueError("Image must be a PNG, JPG, GIF, or WebP file.")
    ext = original.rsplit(".", 1)[1].lower()
    filename = f"{uuid.uuid4().hex}.{ext}"
    upload_dir = Path(current_app.config["UPLOAD_FOLDER"])
    upload_dir.mkdir(parents=True, exist_ok=True)
    dest = upload_dir / filename
    file_storage.save(str(dest))
    return f"/static/uploads/{filename}"


def _parse_float(value, name, minimum, maximum):
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{name} must be a number.")
    if number < minimum or number > maximum:
        raise ValueError(f"{name} is out of range.")
    return number


@api_bp.route("/categories", methods=["GET"])
def list_categories():
    return jsonify({"ok": True, "categories": list(CATEGORIES)})


@api_bp.route("/spots", methods=["GET"])
def list_spots():
    category = (request.args.get("category") or "").strip()
    query = TouristSpot.query
    if category:
        if category not in CATEGORIES:
            return _json_error("Unknown category.")
        query = query.filter_by(category=category)
    spots = query.order_by(TouristSpot.created_at.desc()).all()
    return jsonify({"ok": True, "spots": [spot.to_dict() for spot in spots]})


@api_bp.route("/spots/<int:spot_id>", methods=["GET"])
def get_spot(spot_id):
    spot = db.session.get(TouristSpot, spot_id)
    if spot is None:
        return _json_error("Resource not found.", 404)
    return jsonify({"ok": True, "spot": spot.to_dict(include_reviews=True)})


@api_bp.route("/spots", methods=["POST"])
@login_required
def create_spot():
    title = (request.form.get("title") or "").strip()
    description = (request.form.get("description") or "").strip()
    category = (request.form.get("category") or "").strip()

    if len(title) < 3 or len(title) > 160:
        return _json_error("Title must be between 3 and 160 characters.")
    if len(description) < 10:
        return _json_error("Description must be at least 10 characters.")
    if category not in CATEGORIES:
        return _json_error("Please choose a valid category.")

    try:
        latitude = _parse_float(request.form.get("latitude"), "Latitude", -90, 90)
        longitude = _parse_float(request.form.get("longitude"), "Longitude", -180, 180)
    except ValueError as exc:
        return _json_error(str(exc))

    image_url = None
    try:
        image_url = _save_upload(request.files.get("image"))
    except ValueError as exc:
        return _json_error(str(exc))

    spot = TouristSpot(
        title=title,
        description=description,
        category=category,
        latitude=latitude,
        longitude=longitude,
        image_url=image_url,
        created_by=current_user.id,
    )
    db.session.add(spot)
    db.session.commit()
    return jsonify({"ok": True, "spot": spot.to_dict()}), 201


@api_bp.route("/spots/<int:spot_id>/reviews", methods=["POST"])
@login_required
def create_review(spot_id):
    spot = db.session.get(TouristSpot, spot_id)
    if spot is None:
        return _json_error("Resource not found.", 404)
    data = request.get_json(silent=True) or {}
    comment = (data.get("comment") or "").strip()
    rating = data.get("rating")

    if len(comment) < 3:
        return _json_error("Comment must be at least 3 characters.")
    if len(comment) > 2000:
        return _json_error("Comment is too long.")

    if rating in ("", None):
        rating_value = None
    else:
        try:
            rating_value = int(rating)
        except (TypeError, ValueError):
            return _json_error("Rating must be an integer from 1 to 5.")
        if rating_value < 1 or rating_value > 5:
            return _json_error("Rating must be an integer from 1 to 5.")

    review = Review(
        spot_id=spot.id,
        user_id=current_user.id,
        comment=comment,
        rating=rating_value,
    )
    db.session.add(review)
    db.session.commit()
    db.session.refresh(spot)
    return jsonify(
        {
            "ok": True,
            "review": review.to_dict(),
            "spot": spot.to_dict(include_reviews=True),
        }
    ), 201


@api_bp.errorhandler(404)
def not_found(_error):
    return _json_error("Resource not found.", 404)


@api_bp.errorhandler(413)
def too_large(_error):
    return _json_error("Uploaded file is too large. Maximum size is 5 MB.", 413)
