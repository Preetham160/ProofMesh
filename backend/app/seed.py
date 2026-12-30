"""Indexes the demonstration corpus so a running API has something to search."""

from sqlalchemy.orm import Session

from app.bench.scenarios import load_scenarios
from app.config import get_settings
from app.db.migrate import upgrade
from app.db.session import make_engine
from app.engine.index import add_document


def seed(database_url: str) -> int:
    upgrade(database_url)
    engine = make_engine(database_url)
    scenarios = load_scenarios("dev")
    with Session(engine) as session:
        for scenario in scenarios:
            add_document(session, scenario.url, scenario.html, "corpus")
        session.commit()
    engine.dispose()
    return len(scenarios)


if __name__ == "__main__":
    print(f"Indexed {seed(get_settings().database_url)} demonstration pages.")
