# routes.py
from flask import render_template, request, redirect, url_for, flash
from flask_login import login_user, logout_user, login_required, current_user
from extensions import db
from models import Teacher

def register_routes(app):

    @app.route('/')
    @login_required
    def index():
        # Пока просто отдаём шаблон. Позже здесь будем брать задания из БД.
        return render_template('index.html', teacher=current_user)

    # === РЕГИСТРАЦИЯ ===
    @app.route('/register', methods=['GET', 'POST'])
    def register():
        if current_user.is_authenticated:
            return redirect(url_for('index'))

        if request.method == 'POST':
            first_name = request.form.get('first_name', '').strip()
            last_name = request.form.get('last_name', '').strip()
            subject = request.form.get('subject', '').strip()
            login = request.form.get('login', '').strip()
            password = request.form.get('password', '')
            confirm = request.form.get('confirm_password', '')

            # Проверки
            if not all([first_name, last_name, subject, login, password]):
                flash('Заполните все поля.', 'error')
            elif password != confirm:
                flash('Пароли не совпадают.', 'error')
            elif len(password) < 4:
                flash('Пароль должен быть не короче 4 символов.', 'error')
            elif Teacher.query.filter_by(login=login).first():
                flash('Пользователь с таким логином уже существует.', 'error')
            else:
                # Создаём учителя
                teacher = Teacher(
                    first_name=first_name,
                    last_name=last_name,
                    subject=subject,
                    login=login
                )
                teacher.set_password(password)
                db.session.add(teacher)
                db.session.commit()
                flash('Регистрация успешна! Теперь вы можете войти.', 'success')
                return redirect(url_for('login'))

        return render_template('register.html')

    # === ВХОД ===
    @app.route('/login', methods=['GET', 'POST'])
    def login():
        if current_user.is_authenticated:
            return redirect(url_for('index'))

        if request.method == 'POST':
            login = request.form.get('login', '').strip()
            password = request.form.get('password', '')

            teacher = Teacher.query.filter_by(login=login).first()
            if teacher and teacher.check_password(password):
                login_user(teacher)
                flash(f'Добро пожаловать, {teacher.first_name}!', 'success')
                return redirect(url_for('index'))
            else:
                flash('Неверный логин или пароль.', 'error')

        return render_template('login.html')

    # === ВЫХОД ===
    @app.route('/logout')
    @login_required
    def logout():
        logout_user()
        flash('Вы вышли из системы.', 'success')
        return redirect(url_for('login'))