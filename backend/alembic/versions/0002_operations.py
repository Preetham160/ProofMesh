"""operation traces, and how a live page was read

Revision ID: 0002
Revises: 0001
"""
import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "operations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(), server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("actor", sa.String(length=16), nullable=False),
        sa.Column("request", sa.JSON(), nullable=False),
        sa.Column("steps", sa.JSON(), nullable=False),
        sa.Column("outcome", sa.String(length=32), nullable=False),
        sa.Column("summary", sa.JSON(), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_operations")),
    )
    op.create_index(op.f("ix_operations_kind"), "operations", ["kind"])
    op.add_column("documents", sa.Column("fetched_by", sa.String(length=32), nullable=True))
    op.add_column("documents", sa.Column("markup_inspected", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("documents", "markup_inspected")
    op.drop_column("documents", "fetched_by")
    op.drop_index(op.f("ix_operations_kind"), table_name="operations")
    op.drop_table("operations")
