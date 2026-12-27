// init.js — создание сцены, клавиша Delete.
// Восстановление фигур и построение слайдов — в slides.js (restoreShapes,
// initSlides). Запуск сцены отложен таймером до загрузки всех скриптов.
'use strict';


function initKonva() {
    if (typeof Konva === 'undefined') return false;
    var container = document.getElementById('canvas-container');
    if (!container) return false;

    try {
        // Перетаскивание на интерактивной доске: палец/стилус могут
        // «съехать» с объекта в момент drag — захват pointer-событий
        // не даёт браузеру прервать перетаскивание
        Konva.capturePointerEventsEnabled = true;

        stage = new Konva.Stage({
            container: 'canvas-container',
            width: BASE_W,
            height: BASE_H
        });

        initSlides(); // создаёт слои слайдов и показывает активный

        if (!SHOW_MODE) {
            // Трансформер нужен только в редакторе — в показе выделения нет
            transformer = new Konva.Transformer({
                rotateEnabled: true, borderStroke: '#2563eb', anchorStroke: '#2563eb',
                anchorFill: '#ffffff', anchorSize: 8
            });
            layer.add(transformer);

            // Обработчик выделения — только для редактора
            stage.on('click tap', function (e) {
                if (isDrawingMode) return;
                var target = e.target;

                // Пустое место, фон слайда, сетка — снять выделение
                if (target === stage ||
                    (target.id && target.id() === 'bg') ||
                    (target.getParent() && target.getParent().id && target.getParent().id() === 'grid-group')) {
                    transformer.nodes([]);
                    hideProperties();
                    layer.draw();
                    return;
                }

                // Ячейки таблицы — свойства ячейки, без трансформера
                var targetName = (target.name && target.name()) || '';
                if (targetName === 'cell-text' || targetName === 'cell-bg') {
                    transformer.nodes([]);
                    var cellNode = null;
                    if (targetName === 'cell-bg') {
                        var tg = target.getParent();
                        var ri = target.getAttr('rowIndex');
                        var ci = target.getAttr('colIndex');
                        tg.find('.cell-text').forEach(function (t) {
                            if (t.getAttr('rowIndex') === ri && t.getAttr('colIndex') === ci) cellNode = t;
                        });
                    } else {
                        cellNode = target;
                    }
                    if (cellNode) showCellProperties(cellNode);
                    layer.draw();
                    return;
                }

                // Поднимаемся до ВЕРХНЕЙ группы: клик по рамке карточки или
                // по линии прямой должен выделять весь составной объект.
                // У верхнего узла родитель — слой, а не группа, поэтому
                // цикл останавливается ровно на нужном уровне.
                while (target.getParent() && target.getParent().getClassName() === 'Group') {
                    target = target.getParent();
                }

                if (target.getClassName && target.getClassName() === 'Group') {
                    if (target.name() === 'quiz-block') {
                        // У блока теста свой обработчик в quiz.js
                        // (с cancelBubble — сюда клик просто не доходит)
                        return;
                    }
                    // Любая составная группа: карточка, прямая, дробь,
                    // таблица — выделяем целиком
                    transformer.nodes([target]);
                    showProperties(target);
                } else {
                    // Простая фигура или текст
                    transformer.nodes([target]);
                    showProperties(target);
                }
                layer.draw();
            });
        }

        // Вписываем холст в окно и следим за изменениями размеров
        fitStageToWindow();
        window.addEventListener('resize', fitStageToWindow);
        document.addEventListener('fullscreenchange', function () {
            setTimeout(fitStageToWindow, 100);
        });

        return true;
    } catch (e) {
        console.error(e);
        return false;
    }
}

// Таймер гарантирует: к первому тику все скрипты из шаблона уже выполнены
checkInterval = setInterval(function() {
    if (initKonva()) clearInterval(checkInterval);
}, 100);

// Обработка клавиши Delete / Backspace — только в редакторе
window.addEventListener('keydown', function(e) {
    if (SHOW_MODE) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'INPUT') return;
        const activeObject = transformer.nodes()[0];
        if (activeObject) {
            activeObject.destroy(); transformer.nodes([]); hideProperties(); layer.draw(); e.preventDefault();
        }
    }
});
