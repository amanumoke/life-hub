from pathlib import Path

from flask import Flask
from flask_cors import CORS

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.seed import seed_if_empty
from app.views_v1 import bp as api_v1


def create_app():
    app = Flask(__name__, static_folder=None)
    app.config["SECRET_KEY"] = settings.secret_key

    if settings.cors_origins == "*":
        CORS(app, resources={r"/api/*": {"origins": "*"}})
    else:
        origins = [o.strip() for o in settings.cors_origins.split(",")]
        CORS(app, resources={r"/api/*": {"origins": origins}})

    app.register_blueprint(api_v1, url_prefix="/api/v1")

    _frontend = Path(__file__).resolve().parent.parent.parent / "frontend"
    if _frontend.is_dir():

        @app.route("/", defaults={"path": ""})
        @app.route("/<path:path>")
        def serve_frontend(path):
            from flask import send_from_directory

            if path:
                target = _frontend / path
                if target.is_file():
                    return send_from_directory(_frontend, path)
            index = _frontend / "index.html"
            if index.is_file():
                return send_from_directory(_frontend, "index.html")
            return ("Not found", 404)

    with app.app_context():
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            seed_if_empty(db)
        finally:
            db.close()

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=True)
