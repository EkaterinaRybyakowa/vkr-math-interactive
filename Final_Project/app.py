# app.py
from flask import Flask, render_template
from config import Config
from extensions import db, login_manager
from db_init import init_db


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    db.init_app(app)
    login_manager.init_app(app)

    # Импортируем модели
    from models import Teacher, Task, Template, ActivityLog

    # Загрузчик пользователя для Flask-Login
    @login_manager.user_loader
    def load_user(user_id):
        return db.session.get(Teacher, int(user_id))

    # Инициализация базы
    if not init_db(app):
        raise RuntimeError("Не удалось инициализировать базу данных.")

    # === МАРШРУТЫ ===

    # Временно: импортируем маршруты из отдельного файла (создадим ниже)
    from routes import register_routes
    register_routes(app)

    return app


if __name__ == '__main__':
    app = create_app()
    app.run(debug=True, host='127.0.0.1', port=5000)