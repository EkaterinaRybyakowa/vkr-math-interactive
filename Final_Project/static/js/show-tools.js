// show-tools.js — поведение инструментов показа: Ластик, Отменить,
// Вернуть, Очистить всё. Кнопки объявлены в шаблоне показа (HTML),
// внешний вид задаёт CSS — здесь только логика.
//
// Ластик относится к инструментам рисования: порисовал — стёр.
// Ластик и кисточка взаимоисключающие: включили один — подсветка
// другого гаснет. Пока ластик активен, рисование и соединение
// не реагируют на касания.
//
// Ластик стирает ТОЛЬКО нарисованное ребёнком: карандашные штрихи
// (name: 'freehand') и зафиксированные линии соединения. Содержимое
// задания (фигуры, картинки учителя) не трогает.
//
// Отмена/повтор: общая история действий показа. draw.js и
// show-connect.js регистрируют действия через window.showHistoryPush.
// При смене слайда история очищается (в show-connect.js).
'use strict';

(function () {
    'use strict';

    // Скрипт грузится и в редакторе: там показ-панелей нет — выходим
    if (!window.SHOW_MODE) return;

    var eraserMode = false;
    var erasing = false;
    var undoBtn = null, redoBtn = null, eraserBtn = null, clearBtn = null, drawBtn = null;

    // Флаг для draw.js и show-connect.js: пока ластик активен,
    // рисование и соединение не реагируют на касания
    window.showEraserMode = function () { return eraserMode; };

    // === ИСТОРИЯ ДЕЙСТВИЙ ===
    var undoStack = [];
    var redoStack = [];
    var MAX_HISTORY = 50;

    window.showHistoryPush = function (action) {
        if (!action || typeof action.undo !== 'function' || typeof action.redo !== 'function') return;
        undoStack.push(action);
        if (undoStack.length > MAX_HISTORY) undoStack.shift();
        redoStack.length = 0;
        updateHistoryButtons();
    };

    window.showHistoryClear = function () {
        undoStack.length = 0;
        redoStack.length = 0;
        updateHistoryButtons();
    };

    window.showHistoryUndo = function () {
        if (!undoStack.length) return;
        var action = undoStack.pop();
        redoStack.push(action);
        action.undo();
        updateHistoryButtons();
    };

    window.showHistoryRedo = function () {
        if (!redoStack.length) return;
        var action = redoStack.pop();
        undoStack.push(action);
        action.redo();
        updateHistoryButtons();
    };

    function updateHistoryButtons() {
        if (undoBtn) undoBtn.disabled = !undoStack.length;
        if (redoBtn) redoBtn.disabled = !redoStack.length;
    }

    // === ЛАСТИК ===
    // Ищет под указателем: сначала линии соединения (их слой не
    // слушает события — проверяем геометрически), затем штрихи
    function eraseAt() {
        if (!(window.Konva && Konva.stages && Konva.stages.length)) return;
        var st = Konva.stages[0];
        var p = st.getPointerPosition();
        if (!p) return;

        if (typeof window.connectEraseAt === 'function' && window.connectEraseAt(p)) return;

        var hit = st.getIntersection(p);
        if (hit && hit.name && hit.name() === 'freehand') eraseNode(hit);
    }

    function eraseNode(node) {
        var homeLayer = node.getLayer();
        node.remove();
        if (homeLayer) homeLayer.batchDraw();

        if (typeof window.showHistoryPush === 'function') {
            window.showHistoryPush({
                undo: function () {
                    homeLayer.add(node);
                    homeLayer.batchDraw();
                },
                redo: function () {
                    node.remove();
                    if (homeLayer) homeLayer.batchDraw();
                }
            });
        }
    }

    function bindEraser() {
        if (!(window.Konva && Konva.stages && Konva.stages.length)) {
            setTimeout(bindEraser, 200);
            return;
        }
        var st = Konva.stages[0];

        function down() { if (!eraserMode) return; erasing = true; eraseAt(); }
        function move() { if (!eraserMode || !erasing) return; eraseAt(); }
        function up() { erasing = false; }

        if (window.PointerEvent) {
            st.on('pointerdown', down);
            st.on('pointermove', move);
            st.on('pointerup pointercancel', up);
        } else {
            st.on('mousedown touchstart', down);
            st.on('mousemove touchmove', move);
            st.on('mouseup touchend', up);
        }
    }

    // === ОЧИСТИТЬ ВСЁ ===
    // Убирает все штрихи и линии соединения на слайде одним действием;
    // одна «Отмена» возвращает всё на место
    function clearEverything() {
        if (!(window.Konva && Konva.stages && Konva.stages.length)) return;
        var st = Konva.stages[0];
        var strokes = [];

        st.getLayers().forEach(function (l) {
            l.getChildren().slice().forEach(function (n) {
                if (n.name && n.name() === 'freehand') strokes.push({ node: n, layer: l });
            });
        });
        strokes.forEach(function (s) { s.node.remove(); });
        st.batchDraw();

        var connectRemoved = (typeof window.connectClearDrawnLines === 'function')
            ? window.connectClearDrawnLines() : null;

        if (!strokes.length && (!connectRemoved || !connectRemoved.length)) return;

        if (typeof window.showHistoryPush === 'function') {
            window.showHistoryPush({
                undo: function () {
                    strokes.forEach(function (s) { s.layer.add(s.node); });
                    st.batchDraw();
                    if (connectRemoved && typeof window.connectRestoreLines === 'function') {
                        window.connectRestoreLines(connectRemoved);
                    }
                },
                redo: function () {
                    strokes.forEach(function (s) { s.node.remove(); });
                    st.batchDraw();
                    if (connectRemoved && typeof window.connectRemoveLines === 'function') {
                        window.connectRemoveLines(connectRemoved);
                    }
                }
            });
        }
    }

    // === ПОДКЛЮЧЕНИЕ КНОПОК ===
    function applyEraserVisual() {
        if (!eraserBtn) return;
        // Активный ластик подсвечен классом .active из CSS
        eraserBtn.classList.toggle('active', eraserMode);
        if (window.Konva && Konva.stages && Konva.stages.length) {
            Konva.stages[0].container().style.cursor = eraserMode ? 'crosshair' : 'default';
        }
    }

    function buildPanel() {
        if (undoBtn) return;

        undoBtn = document.getElementById('showUndoBtn');
        redoBtn = document.getElementById('showRedoBtn');
        clearBtn = document.getElementById('showClearAllBtn');
        eraserBtn = document.getElementById('showEraserBtn');
        drawBtn = document.getElementById('showDrawBtn');

        // Панели могли ещё не отрисоваться — ждём хотя бы историю
        if (!undoBtn) {
            setTimeout(buildPanel, 200);
            return;
        }

        if (undoBtn) undoBtn.addEventListener('click', function () { window.showHistoryUndo(); });
        if (redoBtn) redoBtn.addEventListener('click', function () { window.showHistoryRedo(); });
        if (clearBtn) clearBtn.addEventListener('click', clearEverything);

        if (eraserBtn) {
            eraserBtn.addEventListener('click', function () {
                eraserMode = !eraserMode;
                // Включили ластик — выключаем кисточку штатным
                // переключателем: гаснет её подсветка и режим рисования
                if (eraserMode && typeof isDrawingMode !== 'undefined' && isDrawingMode &&
                    typeof toggleDrawMode === 'function') {
                    toggleDrawMode();
                }
                applyEraserVisual();
            });
        }

        if (drawBtn) {
            // Нажали «Рисовать» — ластик гаснет. Слушатель снимает
            // ластик до того, как кисточка включится
            drawBtn.addEventListener('click', function () {
                if (eraserMode) {
                    eraserMode = false;
                    erasing = false;
                    applyEraserVisual();
                }
            });
        }

        updateHistoryButtons();
        bindEraser();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', buildPanel);
    } else {
        buildPanel();
    }
})();
