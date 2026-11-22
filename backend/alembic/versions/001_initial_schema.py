"""initial schema

Revision ID: 001_initial_schema
Revises: 
Create Date: 2026-11-22 18:00:00.000000

"""
from alembic import op
import sqlalchemy as sa

revision = '001_initial_schema'
down_revision = None
branch_labels = None
depends_on = None

def upgrade() -> None:
    # 1. companies
    op.create_table(
        'companies',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('timezone', sa.String(100), nullable=False, server_default='America/Chicago')
    )

    # 2. teams
    op.create_table(
        'teams',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('company_id', sa.String(50), sa.ForeignKey('companies.id'), nullable=False),
        sa.Column('name', sa.String(255), nullable=False)
    )

    # 3. users
    op.create_table(
        'users',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('email', sa.String(255), unique=True, nullable=False),
        sa.Column('role', sa.String(50), nullable=False)
    )

    # 4. team_memberships
    op.create_table(
        'team_memberships',
        sa.Column('id', sa.Integer, primary_key=True, autoincrement=True),
        sa.Column('user_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('team_id', sa.String(50), sa.ForeignKey('teams.id'), nullable=False)
    )
    op.create_index('idx_user_team', 'team_memberships', ['user_id', 'team_id'], unique=True)

    # 5. measurables
    op.create_table(
        'measurables',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('team_id', sa.String(50), sa.ForeignKey('teams.id'), nullable=False),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('owner_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('unit', sa.String(50), nullable=False, server_default='count'),
        sa.Column('goal', sa.JSON, nullable=False)
    )

    # 6. scores
    op.create_table(
        'scores',
        sa.Column('id', sa.Integer, primary_key=True, autoincrement=True),
        sa.Column('measurable_id', sa.String(50), sa.ForeignKey('measurables.id'), nullable=False),
        sa.Column('week_start', sa.Date, nullable=False),
        sa.Column('value', sa.Float, nullable=False),
        sa.Column('updated_at', sa.DateTime, nullable=True)
    )
    op.create_index('idx_measurable_week', 'scores', ['measurable_id', 'week_start'], unique=True)

    # 7. rocks
    op.create_table(
        'rocks',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('team_id', sa.String(50), sa.ForeignKey('teams.id'), nullable=False),
        sa.Column('title', sa.String(255), nullable=False),
        sa.Column('owner_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('quarter', sa.String(20), nullable=False),
        sa.Column('status', sa.String(50), nullable=False, server_default='on_track')
    )

    # 8. milestones
    op.create_table(
        'milestones',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('rock_id', sa.String(50), sa.ForeignKey('rocks.id'), nullable=False),
        sa.Column('title', sa.String(255), nullable=False),
        sa.Column('due_date', sa.Date, nullable=False),
        sa.Column('done', sa.Boolean, nullable=False, server_default='false')
    )

    # 9. issues
    op.create_table(
        'issues',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('team_id', sa.String(50), sa.ForeignKey('teams.id'), nullable=False),
        sa.Column('title', sa.String(255), nullable=False),
        sa.Column('owner_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('priority', sa.Integer, nullable=True),
        sa.Column('created_at', sa.DateTime, nullable=False),
        sa.Column('solved_at', sa.DateTime, nullable=True),
        sa.Column('resolution_note', sa.Text, nullable=True),
        sa.Column('measurable_id', sa.String(50), sa.ForeignKey('measurables.id'), nullable=True),
        sa.Column('week_start', sa.Date, nullable=True)
    )
    # Unique partial index: strictly 1 unsolved issue per (measurable_id, week_start)
    op.create_index(
        'idx_unsolved_measurable_issue',
        'issues',
        ['measurable_id', 'week_start'],
        unique=True,
        postgresql_where=sa.text('solved_at IS NULL AND measurable_id IS NOT NULL')
    )

    # 10. todos
    op.create_table(
        'todos',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('team_id', sa.String(50), sa.ForeignKey('teams.id'), nullable=False),
        sa.Column('title', sa.String(255), nullable=False),
        sa.Column('owner_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('due_date', sa.Date, nullable=False),
        sa.Column('done_at', sa.DateTime, nullable=True),
        sa.Column('source_issue_id', sa.String(50), sa.ForeignKey('issues.id'), nullable=True),
        sa.Column('created_at', sa.DateTime, nullable=False)
    )

    # 11. meetings
    op.create_table(
        'meetings',
        sa.Column('id', sa.String(50), primary_key=True),
        sa.Column('team_id', sa.String(50), sa.ForeignKey('teams.id'), nullable=False),
        sa.Column('facilitator_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('current_section', sa.String(50), nullable=False, server_default='scorecard'),
        sa.Column('started_at', sa.DateTime, nullable=False),
        sa.Column('section_started_at', sa.DateTime, nullable=True),
        sa.Column('ended_at', sa.DateTime, nullable=True)
    )

    # 12. meeting_attendees
    op.create_table(
        'meeting_attendees',
        sa.Column('id', sa.Integer, primary_key=True, autoincrement=True),
        sa.Column('meeting_id', sa.String(50), sa.ForeignKey('meetings.id'), nullable=False),
        sa.Column('user_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False)
    )
    op.create_index('idx_meeting_user', 'meeting_attendees', ['meeting_id', 'user_id'], unique=True)

    # 13. meeting_ratings
    op.create_table(
        'meeting_ratings',
        sa.Column('id', sa.Integer, primary_key=True, autoincrement=True),
        sa.Column('meeting_id', sa.String(50), sa.ForeignKey('meetings.id'), nullable=False),
        sa.Column('user_id', sa.String(50), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('rating', sa.Integer, nullable=False)
    )
    op.create_index('idx_meeting_rating_user', 'meeting_ratings', ['meeting_id', 'user_id'], unique=True)

def downgrade() -> None:
    op.drop_table('meeting_ratings')
    op.drop_table('meeting_attendees')
    op.drop_table('meetings')
    op.drop_table('todos')
    op.drop_table('issues')
    op.drop_table('milestones')
    op.drop_table('rocks')
    op.drop_table('scores')
    op.drop_table('measurables')
    op.drop_table('team_memberships')
    op.drop_table('users')
    op.drop_table('teams')
    op.drop_table('companies')
