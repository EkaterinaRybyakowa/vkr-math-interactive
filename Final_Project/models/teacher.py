# models/teacher.py
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash
from flask_login import UserMixin
from extensions import db

class Teacher(UserMixin, db.Model):
    __tablename__ = 'teachers'

    id = db.Column(db.Integer, primary_key=True)
    first_name = db.Column(db.String(100), nullable=False)
    last_name = db.Column(db.String(100), nullable=False)
    subject = db.Column(db.String(100), nullable=False)
    login = db.Column(db.String(50), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    tasks = db.relationship('Task', backref='teacher', lazy=True, cascade='all, delete-orphan')
    templates = db.relationship('Template', backref='teacher', lazy=True, cascade='all, delete-orphan')
    activities = db.relationship('ActivityLog', backref='teacher', lazy=True, cascade='all, delete-orphan')

    def set_password(self, password):
        """Хеширует и сохраняет пароль."""
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        """Проверяет, совпадает ли введённый пароль с хешем."""
        return check_password_hash(self.password_hash, password)

    def __repr__(self):
        return f'<Teacher {self.last_name} {self.first_name}>'
