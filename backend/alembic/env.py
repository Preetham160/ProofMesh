from alembic import context

from app.config import get_settings
from app.db.models import Base
from app.db.session import make_engine


def include_name(name, type_, _parent_names):
    # The FTS5 tables are created by hand in the migration; autogenerate must ignore them.
    return not (type_ == "table" and name.startswith("slices_fts"))


url = context.config.get_main_option("sqlalchemy.url") or get_settings().database_url
engine = make_engine(url)

with engine.connect() as connection:
    context.configure(
        connection=connection,
        target_metadata=Base.metadata,
        include_name=include_name,
        render_as_batch=True,
    )
    with context.begin_transaction():
        context.run_migrations()

engine.dispose()
