from sqlalchemy.orm import Session
from models import Column, Card


SEED_COLUMNS = [
    {"title": "Backlog", "position": 0, "cards": [
        {"title": "User research interviews", "details": "Conduct 5 interviews with target users to validate product assumptions.", "priority": "high", "color": None, "position": 0},
        {"title": "API documentation", "details": "Write comprehensive docs for external developers using OpenAPI spec.", "priority": "medium", "color": "blue", "position": 1},
        {"title": "Performance audit", "details": "Run Lighthouse audits and identify the top 3 bottlenecks.", "priority": "low", "color": None, "position": 2},
    ]},
    {"title": "To Do", "position": 1, "cards": [
        {"title": "Redesign onboarding flow", "details": "Simplify 6-step onboarding to 3 steps based on drop-off data.", "priority": "high", "color": "yellow", "position": 0},
        {"title": "Set up CI/CD pipeline", "details": "Configure GitHub Actions for automated testing and deployment.", "priority": "medium", "color": None, "position": 1},
    ]},
    {"title": "In Progress", "position": 2, "cards": [
        {"title": "Authentication refactor", "details": "Migrate from session cookies to JWT tokens across all services.", "priority": "high", "color": "purple", "position": 0},
        {"title": "Dashboard analytics", "details": "Build real-time metrics using WebSocket connections.", "priority": "medium", "color": None, "position": 1},
    ]},
    {"title": "Review", "position": 3, "cards": [
        {"title": "Dark mode implementation", "details": "CSS custom properties approach, all components updated.", "priority": "medium", "color": "blue", "position": 0},
    ]},
    {"title": "Done", "position": 4, "cards": [
        {"title": "Database schema migration", "details": "PostgreSQL upgrade complete, all foreign keys verified.", "priority": "low", "color": None, "position": 0},
        {"title": "Mobile responsive fixes", "details": "Fixed 12 layout issues on iOS Safari and Android Chrome.", "priority": "low", "color": None, "position": 1},
    ]},
]


def seed_board(db: Session, user_id: int) -> None:
    for col_data in SEED_COLUMNS:
        col = Column(user_id=user_id, title=col_data["title"], position=col_data["position"])
        db.add(col)
        db.flush()
        for card_data in col_data["cards"]:
            card = Card(
                column_id=col.id,
                user_id=user_id,
                title=card_data["title"],
                details=card_data["details"],
                priority=card_data["priority"],
                color=card_data["color"],
                position=card_data["position"],
            )
            db.add(card)
    db.commit()
