from datetime import datetime, timezone
from typing import Optional

from flask_login import UserMixin
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash, generate_password_hash

db = SQLAlchemy()

CATEGORIES = (
    "Historical",
    "Nature",
    "Restaurant",
    "Museum",
    "Adventure",
)


def utcnow():
    return datetime.now(timezone.utc)


def isoformat(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    spots = db.relationship("TouristSpot", backref="author", lazy="dynamic")
    reviews = db.relationship("Review", backref="author", lazy="dynamic")

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "username": self.username,
            "email": self.email,
            "created_at": isoformat(self.created_at),
        }


class TouristSpot(db.Model):
    __tablename__ = "tourist_spots"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(40), nullable=False, index=True)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    image_url = db.Column(db.String(255), nullable=True)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    reviews = db.relationship(
        "Review",
        backref="spot",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )

    def average_rating(self) -> Optional[float]:
        ratings = [r.rating for r in self.reviews if r.rating is not None]
        if not ratings:
            return None
        return round(sum(ratings) / len(ratings), 1)

    def review_count(self) -> int:
        return self.reviews.count()

    def to_dict(self, include_reviews: bool = False) -> dict:
        payload = {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "image_url": self.image_url,
            "created_by": self.created_by,
            "author": self.author.username if self.author else None,
            "created_at": isoformat(self.created_at),
            "average_rating": self.average_rating(),
            "review_count": self.review_count(),
        }
        if include_reviews:
            payload["reviews"] = [
                review.to_dict()
                for review in self.reviews.order_by(Review.created_at.desc()).all()
            ]
        return payload


class Review(db.Model):
    __tablename__ = "reviews"

    id = db.Column(db.Integer, primary_key=True)
    spot_id = db.Column(
        db.Integer, db.ForeignKey("tourist_spots.id"), nullable=False, index=True
    )
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    comment = db.Column(db.Text, nullable=False)
    rating = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "spot_id": self.spot_id,
            "user_id": self.user_id,
            "username": self.author.username if self.author else None,
            "comment": self.comment,
            "rating": self.rating,
            "created_at": isoformat(self.created_at),
        }
