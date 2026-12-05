// init.js — создание сцены, клавиша Delete.
// Восстановление фигур и построение слайдов — в slides.js (restoreShapes,
// initSlides). Запуск сцены отложен таймером до загрузки всех скриптов.
'use strict';

function initKonva() {
    if (typeof Konva === 'undefined') return false;
    var container = document.getElementById('canvas-container');
    if (!container) return false;

    try {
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
                let target = e.target;
                const targetName = (target.name && target.name()) || '';
                const isCell = (targetName === 'cell-text' || targetName === 'cell-bg');

                if (!isCell && target.getParent() && target.getParent().getClassName() === 'Group') {
                    target = target.getParent();
                }

                // Фон проверяем по id — его создаёт renderSlide в slides.js
                if (target === stage ||
                    (target.id && target.id() === 'bg') ||
                    (target.getParent() && target.getParent().id() === 'grid-group')) {
                    transformer.nodes([]);
                    hideProperties();
                    layer.draw();
                    return;
                }

                if (isCell) {
                    transformer.nodes([]);
                    let cellNode = target;
                    if (targetName === 'cell-bg') {
                        const g = target.getParent();
                        const ri = target.getAttr('rowIndex');
                        const ci = target.getAttr('colIndex');
                        cellNode = null;
                        g.find('.cell-text').forEach(t => {
                            if (t.getAttr('rowIndex') === ri && t.getAttr('colIndex') === ci) cellNode = t;
                        });
                    }
                    if (cellNode) showCellProperties(cellNode);
                    layer.draw();
                    return;
                }

                if (target.getClassName() === 'Group') {
                    if (target.name() === 'fraction' || target.name() === 'table') {
                        transformer.nodes([target]);
                        showProperties(target);
                    } else {
                        transformer.nodes([]);
                        hideProperties();
                        target.draggable(true);
                    }
                } else {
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
