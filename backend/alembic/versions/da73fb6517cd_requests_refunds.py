"""Structured family requests and recoverable refunds."""
from alembic import op
import sqlalchemy as sa

revision = 'da73fb6517cd'
down_revision = 'b71a43c20f90'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('refunds', sa.Column('idempotency_key', sa.String(100)))
    op.create_unique_constraint('uq_refund_request','refunds',['organization_id','idempotency_key'])
    op.add_column('appeals', sa.Column('kind', sa.String(30), nullable=False, server_default='message'))
    op.add_column('appeals', sa.Column('result', sa.Text(), nullable=False, server_default=''))
    for field, table in [('student_id','students'),('group_id','groups')]:
        op.add_column('appeals', sa.Column(field, sa.Uuid(), sa.ForeignKey(table+'.id')))
    op.add_column('appeals', sa.Column('requested_on', sa.Date()))


def downgrade():
    for field in ['requested_on','group_id','student_id','kind','result']:
        op.drop_column('appeals', field)
    op.drop_constraint('uq_refund_request','refunds',type_='unique')
    op.drop_column('refunds','idempotency_key')
