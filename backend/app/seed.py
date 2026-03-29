from decimal import Decimal

from sqlalchemy.orm import Session

from app.models import ForumThread, Gig, HealthTip, LessonPack, Listing, Quiz, User
from app.security import hash_password


def seed_if_empty(db: Session) -> None:
    if db.query(LessonPack).first():
        return

    demo = User(
        phone="+251900000000",
        name="Demo Seller",
        locale="am",
        hashed_password=hash_password("demo1234"),
    )
    db.add(demo)
    db.flush()

    lp = LessonPack(
        title="Mathematics — Grade 10 (intro)",
        subject="Mathematics",
        grade="10",
        summary="Algebra basics for offline study.",
        offline_ready=True,
    )
    db.add(lp)
    db.flush()

    db.add_all(
        [
            Quiz(
                lesson_pack_id=lp.id,
                question="What is 7 + 5?",
                choices_json=["10", "11", "12", "13"],
                correct_index=2,
            ),
            Quiz(
                lesson_pack_id=lp.id,
                question="Solve: 2x = 8. What is x?",
                choices_json=["2", "3", "4", "6"],
                correct_index=2,
            ),
        ]
    )

    db.add_all(
        [
            Listing(
                seller_id=demo.id,
                title="Teff flour (5 kg)",
                description="Stone-ground, from Bale.",
                price_etb=Decimal("450.00"),
                category="produce",
                region="Addis Ababa",
            ),
            Listing(
                seller_id=demo.id,
                title="Handwoven basket",
                description="Medium size, natural grass.",
                price_etb=Decimal("280.00"),
                category="crafts",
                region="Hawassa",
            ),
        ]
    )

    db.add_all(
        [
            Gig(
                title="Plumbing repair — half day",
                skill="Plumbing",
                budget_etb=Decimal("1200.00"),
                region="Addis Ababa",
                description="Fix kitchen leak. Tools provided.",
            ),
            Gig(
                title="Harvest help — 2 days",
                skill="Agriculture",
                budget_etb=Decimal("800.00"),
                region="Oromia",
                description="Manual harvest assistance.",
            ),
        ]
    )

    db.add_all(
        [
            HealthTip(
                title="Hydration in dry season",
                body="Drink clean water regularly; rest in shade during peak heat.",
                category="wellness",
            ),
            HealthTip(
                title="Child vaccination",
                body="Keep a simple calendar for vaccine dates; ask your health center for the schedule.",
                category="prevention",
            ),
        ]
    )

    db.add_all(
        [
            ForumThread(title="Maize storage tips", tag="crops"),
            ForumThread(title="National exam study group", tag="education"),
        ]
    )

    db.commit()
