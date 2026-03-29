from decimal import Decimal

from flask import Blueprint, jsonify, request, g

from app.database import SessionLocal
from app.models import (
    ChatMessage,
    ConsultRequest,
    ForumPost,
    ForumThread,
    Gig,
    HealthTip,
    LessonPack,
    Listing,
    Quiz,
    User,
)
from app.security import create_access_token, decode_token, hash_password, verify_password

bp = Blueprint("api_v1", __name__)


@bp.before_request
def open_db():
    g.db = SessionLocal()


@bp.teardown_request
def close_db(exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def get_db():
    return g.db


def current_user_optional():
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return None
    token = auth[7:].strip()
    payload = decode_token(token)
    if not payload or "uid" not in payload:
        return None
    return get_db().get(User, payload["uid"])


def current_user_required():
    u = current_user_optional()
    if not u:
        return None
    return u


@bp.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "lifehub-api"})


@bp.route("/auth/register", methods=["POST"])
def auth_register():
    db = get_db()
    data = request.get_json(force=True, silent=True) or {}
    phone = (data.get("phone") or "").strip()
    name = (data.get("name") or "").strip()
    password = data.get("password") or ""
    locale = (data.get("locale") or "am").strip() or "am"
    if len(phone) < 9 or not name or len(password) < 4:
        return jsonify({"detail": "Invalid body"}), 400
    if db.query(User).filter(User.phone == phone).first():
        return jsonify({"detail": "Phone already registered"}), 400
    user = User(phone=phone, name=name, locale=locale, hashed_password=hash_password(password))
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(sub=user.phone, user_id=user.id)
    return jsonify({"access_token": token, "token_type": "bearer"})


@bp.route("/auth/login", methods=["POST"])
def auth_login():
    db = get_db()
    data = request.get_json(force=True, silent=True) or {}
    phone = (data.get("phone") or "").strip()
    password = data.get("password") or ""
    user = db.query(User).filter(User.phone == phone).first()
    if not user or not verify_password(password, user.hashed_password):
        return jsonify({"detail": "Invalid credentials"}), 401
    token = create_access_token(sub=user.phone, user_id=user.id)
    return jsonify({"access_token": token, "token_type": "bearer"})


@bp.route("/auth/me", methods=["GET"])
def auth_me():
    user = current_user_required()
    if not user:
        return jsonify({"detail": "Not authenticated"}), 401
    return jsonify({"id": user.id, "phone": user.phone, "name": user.name, "locale": user.locale})


@bp.route("/edusmart/lessons", methods=["GET"])
def edusmart_lessons():
    db = get_db()
    rows = db.query(LessonPack).order_by(LessonPack.id).all()
    return jsonify(
        [
            {
                "id": r.id,
                "title": r.title,
                "subject": r.subject,
                "grade": r.grade,
                "summary": r.summary,
                "offline_ready": r.offline_ready,
            }
            for r in rows
        ]
    )


@bp.route("/edusmart/lessons/<int:lesson_id>/quizzes", methods=["GET"])
def edusmart_quizzes(lesson_id):
    db = get_db()
    rows = db.query(Quiz).filter(Quiz.lesson_pack_id == lesson_id).all()
    out = []
    for q in rows:
        ch = q.choices_json if isinstance(q.choices_json, list) else []
        out.append({"id": q.id, "lesson_pack_id": q.lesson_pack_id, "question": q.question, "choices": ch})
    return jsonify(out)


@bp.route("/edusmart/quizzes/<int:quiz_id>/submit", methods=["POST"])
def edusmart_submit(quiz_id):
    db = get_db()
    data = request.get_json(force=True, silent=True) or {}
    answer_index = data.get("answer_index")
    q = db.get(Quiz, quiz_id)
    if not q:
        return jsonify({"correct": False, "detail": "not found"})
    try:
        ai = int(answer_index)
    except (TypeError, ValueError):
        return jsonify({"detail": "answer_index required"}), 400
    correct = ai == int(q.correct_index)
    return jsonify({"correct": correct, "quiz_id": quiz_id})


def listing_to_dict(item: Listing, seller: User):
    return {
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "price_etb": str(item.price_etb),
        "category": item.category,
        "region": item.region,
        "status": item.status,
        "seller_name": seller.name,
    }


@bp.route("/localtrade/listings", methods=["GET"])
def localtrade_listings():
    db = get_db()
    rows = db.query(Listing).filter(Listing.status == "active").order_by(Listing.id.desc()).limit(100).all()
    out = []
    for item in rows:
        seller = db.get(User, item.seller_id)
        if seller:
            out.append(listing_to_dict(item, seller))
    return jsonify(out)


@bp.route("/localtrade/listings", methods=["POST"])
def localtrade_create_listing():
    user = current_user_required()
    if not user:
        return jsonify({"detail": "Not authenticated"}), 401
    db = get_db()
    data = request.get_json(force=True, silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify({"detail": "title required"}), 400
    try:
        price = Decimal(str(data.get("price_etb", 0)))
    except Exception:
        return jsonify({"detail": "invalid price_etb"}), 400
    item = Listing(
        seller_id=user.id,
        title=title,
        description=(data.get("description") or "")[:5000],
        price_etb=price,
        category=(data.get("category") or "general")[:80],
        region=(data.get("region") or "Addis Ababa")[:80],
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return jsonify(listing_to_dict(item, user))


@bp.route("/localtrade/gigs", methods=["GET"])
def localtrade_gigs():
    db = get_db()
    rows = db.query(Gig).order_by(Gig.id.desc()).limit(50).all()
    return jsonify(
        [
            {
                "id": g.id,
                "title": g.title,
                "skill": g.skill,
                "budget_etb": str(g.budget_etb),
                "region": g.region,
                "description": g.description,
            }
            for g in rows
        ]
    )


@bp.route("/medireach/tips", methods=["GET"])
def medireach_tips():
    db = get_db()
    rows = db.query(HealthTip).order_by(HealthTip.id).limit(100).all()
    return jsonify([{"id": r.id, "title": r.title, "body": r.body, "category": r.category} for r in rows])


@bp.route("/medireach/consults", methods=["POST"])
def medireach_consults():
    user = current_user_required()
    if not user:
        return jsonify({"detail": "Not authenticated"}), 401
    db = get_db()
    data = request.get_json(force=True, silent=True) or {}
    req = ConsultRequest(
        user_id=user.id,
        notes=(data.get("notes") or "")[:2000],
        preferred_time=(data.get("preferred_time") or "")[:120],
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return jsonify({"id": req.id, "status": req.status, "notes": req.notes, "preferred_time": req.preferred_time})


@bp.route("/medireach/symptom-check", methods=["POST"])
def medireach_symptom():
    data = request.get_json(force=True, silent=True) or {}
    symptoms = data.get("symptoms") or []
    if not isinstance(symptoms, list):
        symptoms = []
    urgent = any(str(s).lower() in ("chest pain", "can't breathe", "bleeding") for s in symptoms)
    return jsonify(
        {
            "urgent": urgent,
            "message": (
                "Seek emergency care or call local emergency services if symptoms are severe."
                if urgent
                else "Consider booking a teleconsult for personalized guidance. This is not a diagnosis."
            ),
            "disclaimer": "Information only — not a substitute for a licensed clinician.",
        }
    )


@bp.route("/community/threads", methods=["GET"])
def community_threads():
    db = get_db()
    rows = db.query(ForumThread).order_by(ForumThread.id).all()
    return jsonify([{"id": r.id, "title": r.title, "tag": r.tag} for r in rows])


@bp.route("/community/threads/<int:thread_id>/posts", methods=["GET"])
def community_posts(thread_id):
    db = get_db()
    posts = db.query(ForumPost).filter(ForumPost.thread_id == thread_id).order_by(ForumPost.id).all()
    out = []
    for p in posts:
        author = db.get(User, p.author_id)
        out.append(
            {
                "id": p.id,
                "thread_id": p.thread_id,
                "body": p.body,
                "author_name": author.name if author else "?",
                "created_at": p.created_at.isoformat() if p.created_at else "",
            }
        )
    return jsonify(out)


@bp.route("/community/threads/<int:thread_id>/posts", methods=["POST"])
def community_add_post(thread_id):
    user = current_user_required()
    if not user:
        return jsonify({"detail": "Not authenticated"}), 401
    db = get_db()
    data = request.get_json(force=True, silent=True) or {}
    body = (data.get("body") or "").strip()
    if not body:
        return jsonify({"detail": "body required"}), 400
    post = ForumPost(thread_id=thread_id, author_id=user.id, body=body[:5000])
    db.add(post)
    db.commit()
    db.refresh(post)
    return jsonify(
        {
            "id": post.id,
            "thread_id": post.thread_id,
            "body": post.body,
            "author_name": user.name,
            "created_at": post.created_at.isoformat() if post.created_at else "",
        }
    )


@bp.route("/community/chat/<path:room_id>", methods=["GET"])
def community_chat_get(room_id):
    db = get_db()
    rows = (
        db.query(ChatMessage).filter(ChatMessage.room_id == room_id).order_by(ChatMessage.id.desc()).limit(50).all()
    )
    rows.reverse()
    out = []
    for m in rows:
        sender = db.get(User, m.sender_id)
        out.append(
            {
                "id": m.id,
                "room_id": m.room_id,
                "body": m.body,
                "sender_name": sender.name if sender else "?",
                "created_at": m.created_at.isoformat() if m.created_at else "",
            }
        )
    return jsonify(out)


@bp.route("/community/chat", methods=["POST"])
def community_chat_post():
    user = current_user_required()
    if not user:
        return jsonify({"detail": "Not authenticated"}), 401
    db = get_db()
    data = request.get_json(force=True, silent=True) or {}
    room_id = (data.get("room_id") or "").strip()[:64]
    body = (data.get("body") or "").strip()[:4000]
    if not room_id or not body:
        return jsonify({"detail": "room_id and body required"}), 400
    client_id = (data.get("client_id") or None)
    if client_id:
        client_id = str(client_id)[:64]
    msg = ChatMessage(sender_id=user.id, room_id=room_id, body=body, client_id=client_id)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return jsonify(
        {
            "id": msg.id,
            "room_id": msg.room_id,
            "body": msg.body,
            "sender_name": user.name,
            "created_at": msg.created_at.isoformat() if msg.created_at else "",
        }
    )


@bp.route("/sync/push", methods=["POST"])
def sync_push():
    user = current_user_required()
    if not user:
        return jsonify({"detail": "Not authenticated"}), 401
    data = request.get_json(force=True, silent=True) or {}
    cv = int(data.get("client_version") or 1)
    pending = data.get("pending_messages") or []
    if not isinstance(pending, list):
        pending = []
    return jsonify(
        {
            "accepted": True,
            "user_id": user.id,
            "server_watermark": cv + 1,
            "processed": len(pending),
        }
    )


@bp.route("/sync/status", methods=["GET"])
def sync_status():
    user = current_user_required()
    if not user:
        return jsonify({"detail": "Not authenticated"}), 401
    return jsonify({"online": True, "user_id": user.id, "message": "Use POST /sync/push for queued actions"})
