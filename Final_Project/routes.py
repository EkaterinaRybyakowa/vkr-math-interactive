# routes.py
from flask import render_template, request, redirect, url_for, flash, jsonify
from flask_login import login_user, logout_user, login_required, current_user
from extensions import db
from models import Teacher, Task, Template, ActivityLog
from datetime import datetime, timedelta
import json
import os
import uuid

MONTH_NAMES = ['янв', 'фев', 'мар', 'апр', 'май', 'июн',
               'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']


def _collect_activity(teacher_id):
    """Считает активность учителя за все периоды.

    Один запрос к базе за весь год, группировка по периодам — в Python.
    Возвращает словарь {период: {'labels': [...], 'values': [...]}}.
    """
    now = datetime.utcnow()
    year_ago = now - timedelta(days=365)

    rows = db.session.query(ActivityLog.created_at).filter(
        ActivityLog.teacher_id == teacher_id,
        ActivityLog.created_at >= year_ago
    ).all()
    timestamps = [row[0] for row in rows]

    activity = {}

    # --- 7 дней: по дням ---
    labels, values = [], []
    for i in range(6, -1, -1):
        d = (now - timedelta(days=i)).date()
        labels.append(d.strftime('%d.%m'))
        values.append(sum(1 for t in timestamps if t.date() == d))
    activity['7'] = {'labels': labels, 'values': values}

    # --- 30 дней: по неделям ---
    labels = ['1 нед', '2 нед', '3 нед', '4 нед']
    values = []
    for week_offset in range(3, -1, -1):
        start = now - timedelta(days=(week_offset + 1) * 7)
        end = now - timedelta(days=week_offset * 7)
        values.append(sum(1 for t in timestamps if start <= t < end))
    activity['30'] = {'labels': labels, 'values': values}

    # --- 90 / 180 / 365 дней: по месяцам ---
    for key, months_count in (('90', 3), ('180', 6), ('365', 12)):
        month_starts = []
        y, m = now.year, now.month
        for _ in range(months_count):
            month_starts.append((y, m))
            m -= 1
            if m == 0:
                m = 12
                y -= 1
        month_starts.reverse()

        labels, values = [], []
        for idx, (my, mm) in enumerate(month_starts):
            start = datetime(my, mm, 1)
            if idx == months_count - 1:
                end = now  # текущий месяц считаем по настоящий момент
            else:
                ny, nm = (my + 1, 1) if mm == 12 else (my, mm + 1)
                end = datetime(ny, nm, 1)
            values.append(sum(1 for t in timestamps if start <= t < end))
            labels.append(MONTH_NAMES[mm - 1])
        activity[key] = {'labels': labels, 'values': values}

    return activity


def _strip_quiz_answers(content):
    """Убирает правильные ответы из блоков теста (correctIndex и
    correctAnswers). Вызывается перед отдачей контента в режим показа,
    чтобы правильный ответ нельзя было подсмотреть в исходном коде
    страницы. Изменяет только копию данных в памяти запроса — база
    не трогается."""
    try:
        data = json.loads(content) if isinstance(content, str) else content
    except (ValueError, TypeError):
        return content
    if not isinstance(data, dict):
        return content
    for slide in data.get('slides', []):
        if not isinstance(slide, dict):
            continue
        for shape in slide.get('shapes', []):
            if isinstance(shape, dict) and shape.get('type') == 'quiz':
                shape.pop('correctIndex', None)
                shape.pop('correctAnswers', None)
    return data


def register_routes(app):

    # === ГЛАВНАЯ (ПРОФИЛЬ) ===
    @app.route('/')
    @login_required
    def index():
        search_query = request.args.get('q', '').strip()
        sort_by = request.args.get('sort', 'date_desc')

        tasks_query = Task.query.filter_by(teacher_id=current_user.id)
        templates_query = Template.query.filter_by(teacher_id=current_user.id)

        if search_query:
            tasks_query = tasks_query.filter(Task.title.ilike(f'%{search_query}%'))
            templates_query = templates_query.filter(Template.title.ilike(f'%{search_query}%'))

        if sort_by == 'date_desc':
            tasks_query = tasks_query.order_by(Task.created_at.desc())
            templates_query = templates_query.order_by(Template.created_at.desc())
        elif sort_by == 'date_asc':
            tasks_query = tasks_query.order_by(Task.created_at.asc())
            templates_query = templates_query.order_by(Template.created_at.asc())
        elif sort_by == 'title_asc':
            tasks_query = tasks_query.order_by(Task.title.asc())
            templates_query = templates_query.order_by(Template.title.asc())
        elif sort_by == 'title_desc':
            tasks_query = tasks_query.order_by(Task.title.desc())
            templates_query = templates_query.order_by(Template.title.desc())

        tasks = tasks_query.all()
        templates = templates_query.all()

        activity_data = _collect_activity(current_user.id)

        return render_template('index.html', teacher=current_user, tasks=tasks,
                               templates=templates, activity_data=activity_data,
                               search_query=search_query, sort_by=sort_by)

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

            if not all([first_name, last_name, subject, login, password]):
                flash('Заполните все поля.', 'error')
            elif password != confirm:
                flash('Пароли не совпадают.', 'error')
            elif len(password) < 4:
                flash('Пароль должен быть не короче 4 символов.', 'error')
            elif Teacher.query.filter_by(login=login).first():
                flash('Пользователь с таким логином уже существует.', 'error')
            else:
                teacher = Teacher(first_name=first_name, last_name=last_name,
                                  subject=subject, login=login)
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
    @app.route('/logout', methods=['POST'])
    @login_required
    def logout():
        logout_user()
        flash('Вы вышли из системы.', 'success')
        return redirect(url_for('login'))

    # === СОЗДАНИЕ ЗАДАНИЯ ===
    @app.route('/task/create', methods=['POST'])
    @login_required
    def create_task():
        title = request.form.get('title', '').strip()
        description = request.form.get('description', '').strip()

        if not title:
            flash('Название задания не может быть пустым.', 'error')
            return redirect(url_for('index'))

        task = Task(teacher_id=current_user.id, title=title,
                    description=description, content={})
        db.session.add(task)
        db.session.add(ActivityLog(teacher_id=current_user.id, action_type='create_task'))
        db.session.commit()

        flash('Задание успешно создано!', 'success')
        return redirect(url_for('index'))

    # === РЕДАКТИРОВАНИЕ ЗАДАНИЯ (название и описание) ===
    @app.route('/task/<int:task_id>/edit-info', methods=['GET', 'POST'])
    @login_required
    def edit_task_info(task_id):
        task = Task.query.filter_by(id=task_id, teacher_id=current_user.id).first()
        if not task:
            flash('Задание не найдено.', 'error')
            return redirect(url_for('index'))

        if request.method == 'POST':
            task.title = request.form.get('title', '').strip()
            task.description = request.form.get('description', '').strip()
            if not task.title:
                flash('Название не может быть пустым.', 'error')
            else:
                db.session.commit()
                flash('Задание обновлено.', 'success')
                return redirect(url_for('index'))

        return render_template('edit_task.html', task=task)

    # === СОХРАНИТЬ КАК ШАБЛОН ===
    @app.route('/task/<int:task_id>/save-as-template', methods=['POST'])
    @login_required
    def save_as_template(task_id):
        task = Task.query.filter_by(id=task_id, teacher_id=current_user.id).first()
        if not task:
            flash('Задание не найдено.', 'error')
            return redirect(url_for('index'))

        template = Template(teacher_id=current_user.id,
                            title=f"{task.title} (шаблон)",
                            description=task.description,
                            content=task.content)
        db.session.add(template)
        db.session.add(ActivityLog(teacher_id=current_user.id, action_type='save_template'))
        db.session.commit()

        flash('Задание сохранено как шаблон!', 'success')
        return redirect(url_for('index'))

    # === УДАЛЕНИЕ ЗАДАНИЯ ===
    @app.route('/task/<int:task_id>/delete', methods=['POST'])
    @login_required
    def delete_task(task_id):
        task = Task.query.filter_by(id=task_id, teacher_id=current_user.id).first()
        if task:
            db.session.delete(task)
            db.session.commit()
            flash('Задание удалено.', 'success')
        else:
            flash('Задание не найдено.', 'error')
        return redirect(url_for('index'))

    # === УДАЛЕНИЕ ШАБЛОНА ===
    @app.route('/template/<int:template_id>/delete', methods=['POST'])
    @login_required
    def delete_template(template_id):
        template = Template.query.filter_by(id=template_id, teacher_id=current_user.id).first()
        if template:
            db.session.delete(template)
            db.session.commit()
            flash('Шаблон удалён.', 'success')
        else:
            flash('Шаблон не найден.', 'error')
        return redirect(url_for('index'))

    # === РЕДАКТОР ЗАДАНИЯ ===
    @app.route('/task/<int:task_id>/edit')
    @login_required
    def editor(task_id):
        task = Task.query.filter_by(id=task_id, teacher_id=current_user.id).first()
        if not task:
            flash('Задание не найдено.', 'error')
            return redirect(url_for('index'))
        return render_template('editor.html', task=task)

    # === РЕЖИМ ПОКАЗА (только холст, без панелей инструментов) ===
    @app.route('/task/<int:task_id>/show')
    @login_required
    def show_task(task_id):
        task = Task.query.filter_by(id=task_id, teacher_id=current_user.id).first()
        if not task:
            flash('Задание не найдено.', 'error')
            return redirect(url_for('index'))

        # Стартовый слайд: ?slide=N (с 1). Без параметра — с первого
        start_slide = request.args.get('slide', default=None, type=int)
        if start_slide is not None and (start_slide < 1 or start_slide > 50):
            start_slide = None

        # Убираем правильные ответы из контента: в показе они не нужны,
        # проверка идёт на сервере через /check. task.content —
        # простой dict, изменение не попадёт в базу без commit.
        task.content = _strip_quiz_answers(task.content)

        # Тот же шаблон редактора, но с флагом: панели не рендерятся,
        # холст разворачивается на весь экран как слайд
        return render_template('editor.html', task=task, show_mode=True,
                               start_slide=start_slide)

    # === ПРОВЕРКА ОТВЕТА ТЕСТА (серверная проверка) ===
    # Один маршрут, один декоратор: два @app.route на одной функции
    # регистрируют два эндпоинта с одинаковым именем — Flask падает
    # с AssertionError на старте.
    @app.route('/task/<int:task_id>/check', methods=['POST'])
    @login_required
    def check_answer(task_id):
        task = Task.query.get_or_404(task_id)
        data = request.get_json(silent=True) or {}
        try:
            slide = int(data.get('slide', 0))
            quiz_id = str(data.get('quiz_id', ''))
        except (TypeError, ValueError):
            return jsonify(error='bad request'), 400

        raw = data.get('option', None)
        # content может быть dict (JSON-колонка SQLAlchemy) или строкой —
        # обрабатываем оба случая
        if isinstance(task.content, dict):
            content = task.content
        else:
            try:
                content = json.loads(task.content) if task.content else {}
            except (TypeError, ValueError):
                return jsonify(error='bad content'), 500

        slides = content.get('slides', [])
        if slide < 0 or slide >= len(slides):
            return jsonify(error='bad slide'), 400

        for shape in slides[slide].get('shapes', []):
            if not isinstance(shape, dict) or shape.get('type') != 'quiz':
                continue
            if str(shape.get('quizId')) != quiz_id:
                continue

            show_correct = bool(shape.get('showCorrect'))

            if shape.get('multi'):
                # Множественный выбор: точное совпадение набора
                try:
                    correct = sorted(set(int(i) for i in shape.get('correctAnswers', []) or []))
                except (TypeError, ValueError):
                    correct = []
                if not correct:
                    correct = [int(shape.get('correctIndex', 0))]

                if not isinstance(raw, list):
                    return jsonify(correct=False,
                                   correct_answers=correct if show_correct else None)
                try:
                    selected = sorted(set(int(i) for i in raw))
                except (TypeError, ValueError):
                    return jsonify(correct=False,
                                   correct_answers=correct if show_correct else None)

                return jsonify(correct=(selected == correct),
                               correct_answers=correct if show_correct else None)

            # Одиночный выбор
            idx = int(shape.get('correctIndex', 0))
            try:
                sel = int(raw)
            except (TypeError, ValueError):
                return jsonify(correct=False, correct_index=idx if show_correct else None)
            return jsonify(correct=(sel == idx),
                           correct_index=idx if show_correct else None)

        return jsonify(error='quiz not found'), 404

    # === СОХРАНЕНИЕ ХОЛСТА (AJAX) ===
    @app.route('/task/<int:task_id>/save-content', methods=['POST'])
    @login_required
    def save_content(task_id):
        task = Task.query.filter_by(id=task_id, teacher_id=current_user.id).first()
        if not task:
            return {"error": "Задание не найдено"}, 404

        # Ограничение размера запроса (1 МБ)
        if request.content_length and request.content_length > 1_000_000:
            return {"error": "Слишком большие данные"}, 413

        # silent=True: битый JSON вернёт None вместо исключения
        data = request.get_json(silent=True)
        if not data or 'content' not in data:
            return {"error": "Нет данных для сохранения"}, 400

        content = data['content']

        # Валидация структуры сохраняемого контента
        if not isinstance(content, dict):
            return {"error": "Неверный формат данных"}, 400

        # Старый однослайдовый формат (только shapes) нормализуем в новый:
        # в базе всё хранится как список слайдов
        if 'slides' not in content and 'shapes' in content:
            content = {
                'version': 2,
                'current': 0,
                'slides': [{'shapes': content['shapes'],
                            'gridVisible': bool(content.get('gridVisible'))}]
            }

        if 'slides' not in content:
            return {"error": "Отсутствует список слайдов"}, 400

        slides = content['slides']
        if not isinstance(slides, list) or not slides:
            return {"error": "Неверный формат слайдов"}, 400
        if len(slides) > 50:
            return {"error": "Слишком много слайдов"}, 400

        for slide in slides:
            if not isinstance(slide, dict) or not isinstance(slide.get('shapes', []), list):
                return {"error": "Неверный формат слайда"}, 400
            if len(slide['shapes']) > 1000:
                return {"error": "Слишком много фигур на слайде"}, 400

        # Метка версии формата холста (16:9). Сервер — единственный источник
        # версии: клиент её не отправляет (см. save.js).
        content['version'] = 2
        content.setdefault('current', 0)

        task.content = content
        db.session.commit()

        return {"success": True, "message": "Сохранено"}

    # === ЗАГРУЗКА КАРТИНОК (иллюстрации и фоны слайдов) ===
    UPLOAD_FOLDER = os.path.join('static', 'uploads')
    ALLOWED_UPLOAD_EXT = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
    MAX_UPLOAD_SIZE = 2 * 1024 * 1024  # 2 МБ

    @app.route('/upload_image', methods=['POST'])
    @login_required
    def upload_image():
        file = request.files.get('file')
        if not file or not file.filename:
            return jsonify({'success': False, 'error': 'Файл не выбран'}), 400

        ext = file.filename.rsplit('.', 1)[-1].lower() if '.' in file.filename else ''
        if ext not in ALLOWED_UPLOAD_EXT:
            return jsonify({'success': False,
                            'error': 'Разрешены только изображения: PNG, JPG, GIF, WEBP'}), 400

        file_bytes = file.read()
        if len(file_bytes) > MAX_UPLOAD_SIZE:
            return jsonify({'success': False, 'error': 'Файл больше 2 МБ'}), 400

        os.makedirs(UPLOAD_FOLDER, exist_ok=True)
        filename = 'user_{u}_{ts}_{rnd}.{ext}'.format(
            u=current_user.id,
            ts=datetime.now().strftime('%Y%m%d%H%M%S'),
            rnd=uuid.uuid4().hex[:8],
            ext=ext
        )
        with open(os.path.join(UPLOAD_FOLDER, filename), 'wb') as f:
            f.write(file_bytes)

        return jsonify({'success': True, 'url': '/static/uploads/' + filename})
