from pathlib import Path

from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_login import LoginManager

from config import Config
from models import Review, TouristSpot, User, db
from routes import api_bp, auth_bp, main_bp

login_manager = LoginManager()
login_manager.login_view = "main.index"
login_manager.session_protection = "strong"


@login_manager.user_loader
def load_user(user_id):
    return db.session.get(User, int(user_id))


@login_manager.unauthorized_handler
def unauthorized():
    if request.path.startswith("/api/") or request.path.startswith("/auth/"):
        return jsonify({"ok": False, "error": "Authentication required."}), 401
    return jsonify({"ok": False, "error": "Authentication required."}), 401


def seed_if_empty():
    if User.query.first() is not None:
        return

    demo = User(username="demo", email="demo@tourism.local")
    demo.set_password("demo1234")
    explorer = User(username="explorer", email="explorer@tourism.local")
    explorer.set_password("explorer123")
    db.session.add_all([demo, explorer])
    db.session.flush()

    samples = [
        {
            "title": "Hagia Sophia",
            "description": "A landmark of Byzantine and Ottoman architecture, Hagia Sophia has served as a cathedral, mosque, and museum. Its vast dome and layered history make it one of Istanbul’s most visited monuments.",
            "category": "Historical",
            "latitude": 41.008583,
            "longitude": 28.980175,
            "image_url": "https://images.unsplash.com/photo-1541432901042-2d8bd64b4a9b?auto=format&fit=crop&w=1200&q=80",
            "created_by": demo.id,
        },
        {
            "title": "Topkapi Palace",
            "description": "The former imperial residence of Ottoman sultans, Topkapi Palace overlooks the Bosphorus and holds royal courtyards, treasury rooms, and panoramic terraces.",
            "category": "Historical",
            "latitude": 41.011522,
            "longitude": 28.983379,
            "image_url": "https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=1200&q=80",
            "created_by": demo.id,
        },
        {
            "title": "Emirgan Park",
            "description": "A hillside grove on the European shore of the Bosphorus, famous for spring tulips, shaded walking paths, and quiet views across the water.",
            "category": "Nature",
            "latitude": 41.108611,
            "longitude": 29.055278,
            "image_url": "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80",
            "created_by": explorer.id,
        },
        {
            "title": "Istanbul Archaeology Museums",
            "description": "A major museum complex near Topkapi Palace with classical sculpture, Anatolian antiquities, and the celebrated Alexander Sarcophagus.",
            "category": "Museum",
            "latitude": 41.011389,
            "longitude": 28.981389,
            "image_url": "https://images.unsplash.com/photo-1566127444979-b3d2b654e3d7?auto=format&fit=crop&w=1200&q=80",
            "created_by": explorer.id,
        },
        {
            "title": "Karaköy Lokantası",
            "description": "A lively meyhane serving modern takes on Turkish classics, with a busy dining room and a strong local following in Karaköy.",
            "category": "Restaurant",
            "latitude": 41.022778,
            "longitude": 28.974722,
            "image_url": "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1200&q=80",
            "created_by": demo.id,
        },
        {
            "title": "Bosphorus Sunset Cruise",
            "description": "A classic water route between Europe and Asia, passing palaces, fortresses, and fishing villages. Best experienced in the late afternoon light.",
            "category": "Adventure",
            "latitude": 41.041667,
            "longitude": 29.016667,
            "image_url": "https://images.unsplash.com/photo-1527838832700-5059252407fa?auto=format&fit=crop&w=1200&q=80",
            "created_by": explorer.id,
        },
        {
            "title": "Grand Bazaar",
            "description": "One of the world’s oldest covered markets, with thousands of shops selling textiles, ceramics, spices, and jewelry under painted vaults.",
            "category": "Historical",
            "latitude": 41.010658,
            "longitude": 28.968064,
            "image_url": "https://images.unsplash.com/photo-1527838832700-5059252407fa?auto=format&fit=crop&w=1200&q=80",
            "created_by": demo.id,
        },
        {
            "title": "Belgrad Forest",
            "description": "A large woodland north of the city with reservoirs, cycling trails, and picnic clearings. A favorite escape for walkers and birdwatchers.",
            "category": "Nature",
            "latitude": 41.183333,
            "longitude": 28.966667,
            "image_url": "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1200&q=80",
            "created_by": explorer.id,
        },
    ]

    spots = [TouristSpot(**item) for item in samples]
    db.session.add_all(spots)
    db.session.flush()

    reviews = [
        Review(
            spot_id=spots[0].id,
            user_id=explorer.id,
            comment="The scale of the interior is unforgettable. Go early to avoid the longest queues.",
            rating=5,
        ),
        Review(
            spot_id=spots[0].id,
            user_id=demo.id,
            comment="Incredible architecture. The upper galleries are worth the climb.",
            rating=5,
        ),
        Review(
            spot_id=spots[2].id,
            user_id=demo.id,
            comment="Peaceful paths and a wonderful place for a slow afternoon walk.",
            rating=4,
        ),
        Review(
            spot_id=spots[4].id,
            user_id=explorer.id,
            comment="Excellent meze and a warm atmosphere. Reserve a table if you can.",
            rating=5,
        ),
        Review(
            spot_id=spots[5].id,
            user_id=demo.id,
            comment="The skyline from the water at dusk is the best view in the city.",
            rating=5,
        ),
    ]
    db.session.add_all(reviews)
    db.session.commit()


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    Path(app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)

    db.init_app(app)
    login_manager.init_app(app)
    CORS(app, supports_credentials=True)

    app.register_blueprint(main_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(api_bp)

    @app.errorhandler(413)
    def file_too_large(_error):
        return jsonify({"ok": False, "error": "Uploaded file is too large. Maximum size is 5 MB."}), 413

    with app.app_context():
        db.create_all()
        seed_if_empty()

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
