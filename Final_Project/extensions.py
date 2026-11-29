# extensions.py
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

# extensions.py
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager

db = SQLAlchemy()
login_manager = LoginManager()

# Если пользователь не вошёл, его будет перекидывать на страницу 'login'
login_manager.login_view = 'login'
login_manager.login_message = 'Пожалуйста, войдите в систему, чтобы просмотреть эту страницу.'
login_manager.login_message_category = 'error'