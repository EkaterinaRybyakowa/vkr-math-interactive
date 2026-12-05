# models/template.py
from datetime import datetime
from extensions import db


class Template(db.Model):
    __tablename__ = 'templates'

    id = db.Column(db.Integer, primary_key=True)
    # NULL = общий шаблон от разработчика
    teacher_id = db.Column(db.Integer, db.ForeignKey('teachers.id'), nullable=True)
    title = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text)
    content = db.Column(db.JSON, default=dict)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def __repr__(self):
        return f'<Template {self.title}>'
