# db_init.py
import os

import psycopg2
from psycopg2 import sql
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
from sqlalchemy import inspect, text

from config import Config
from extensions import db


def ensure_database_exists():
    # Облачная база (Supabase) уже существует — проверка не нужна
    if os.getenv("DATABASE_URL"):
        return True

    print(f"Проверка базы данных '{Config.DB_NAME}'...")

    try:
        conn = psycopg2.connect(
            host=Config.DB_HOST,
            port=Config.DB_PORT,
            user=Config.DB_USER,
            password=Config.DB_PASS,
            dbname="postgres",
        )
        conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
        cur = conn.cursor()

        cur.execute("SELECT 1 FROM pg_database WHERE datname = %s;", (Config.DB_NAME,))
        exists = cur.fetchone() is not None

        if exists:
            print(f"  База '{Config.DB_NAME}' уже существует.")
        else:
            print(f"  База '{Config.DB_NAME}' не найдена. Создаю...")
            cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(Config.DB_NAME)))
            print(f"  База '{Config.DB_NAME}' создана.")

        cur.close()
        conn.close()
        return True

    except Exception as e:
        print(f"  Ошибка при работе с базой: {e}")
        return False


def ensure_tables_exist(app):
    """Создаёт таблицы через SQLAlchemy и проверяет, что они есть."""
    print("Проверка таблиц...")

    with app.app_context():
        try:
            db.create_all()
        except Exception as e:
            print(f"  Ошибка при создании таблиц: {e}")
            return False

        inspector = inspect(db.engine)
        existing = inspector.get_table_names()
        expected = ["activity_log", "tasks", "teachers", "templates"]

        all_ok = True
        for table in expected:
            if table in existing:
                print(f"  Таблица '{table}' — есть.")
            else:
                print(f"  Таблица '{table}' — НЕТ.")
                all_ok = False

        return all_ok


def verify_connection(app):
    """Проверяет, что SQLAlchemy может выполнить запрос."""
    with app.app_context():
        try:
            db.session.execute(text("SELECT 1"))
            print(f"  Подключение к '{Config.DB_NAME}' работает.")
            return True
        except Exception as e:
            print(f"  Ошибка подключения: {e}")
            return False
        finally:
            db.session.remove()


def init_db(app):
    """Полная инициализация. Возвращает True, если всё успешно."""
    print("=" * 50)
    print("Инициализация базы данных")
    print("=" * 50)

    if not ensure_database_exists():
        print("Инициализация прервана.")
        return False

    if not ensure_tables_exist(app):
        print("Инициализация прервана.")
        return False

    if not verify_connection(app):
        print("Инициализация прервана.")
        return False

    print("=" * 50)
    print("Готово: база и таблицы в порядке.")
    print("=" * 50)
    return True