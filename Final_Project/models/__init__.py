# models/__init__.py
# Экспортируем все модели, чтобы можно было делать: from models import Teacher, Task
from .teacher import Teacher
from .task import Task
from .template import Template
from .activity import ActivityLog

__all__ = ['Teacher', 'Task', 'Template', 'ActivityLog']