# extensions.py
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager
from flask_wtf.csrf import CSRFProtect

db = SQLAlchemy()
login_manager = LoginManager()
csrf = CSRFProtect()

login_manager.login_view = 'login'
login_manager.login_message = 'Пожалуйста, войдите в систему, чтобы просмотреть эту страницу.'
login_manager.login_message_category = 'error'
