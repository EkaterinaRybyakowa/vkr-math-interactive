// draw.js — рисование от руки (кисть). Работает и в редакторе,
// и в режиме показа: в показе штрих остаётся на слайде, но не
// выделяется и не перетаскивается.
// Зависит от: core.js (stage, layer, transformer, SHOW_MODE),
// properties.js (hideProperties, showProperties).
'use strict';

var isDrawingMode = false;
var isDrawing = false;
var currentLine = null;
var drawEventsAttached = false;

// В редакторе и в режиме показа разные элементы управления кистью —
// берём те, которые реально есть на странице
function getDrawColor() {
    var el = document.getElementById('showDrawColor') || document.getElementById('drawColor');
    return el ? el.value : '#1e293b';
}

function getDrawWidth() {
    var el = document.getElementById('showDrawWidth') || document.getElementById('drawWidth');
    return el ? (parseInt(el.value) || 4) : 4;
}

// Координаты указателя в системе холста — с учётом масштаба сцены
// (сцена масштабируется и в редакторе, и в показе)
function getPointerPos() {
    if (stage.getRelativePointerPosition) return stage.getRelativePointerPosition();
    return stage.getPointerPosition();
}

function toggleDrawMode() {
    if (!stage) return;
    isDrawingMode = !isDrawingMode;

    // Подсвечиваем кнопку рисования — в редакторе и в показе это разные кнопки
    var btn = document.getElementById('drawModeBtn');
    var showBtn = document.getElementById('showDrawBtn');
    [btn, showBtn].forEach(function (b) {
        if (b) {
            if (isDrawingMode) {
                b.style.background = '#2563eb';
                b.style.color = 'white';
                b.classList.add('active');
            } else {
                b.style.background = '';
                b.style.color = '';
                b.classList.remove('active');
            }
        }
    });

    if (isDrawingMode) {
        if (transformer) transformer.nodes([]);
        if (!SHOW_MODE) hideProperties();
    }

    // В режиме рисования запрещаем перетаскивание фигур,
    // иначе мышь начнёт тянуть объект под кистью
    layer.getChildren().forEach(function (node) {
        if (node.id() !== 'bg' && node.id() !== 'grid-group' && node !== transformer) {
            node.draggable(!isDrawingMode && !SHOW_MODE);
        }
    });

    attachDrawEvents();
    stage.container().style.cursor = isDrawingMode ? 'crosshair' : 'default';
    layer.draw();
}

function attachDrawEvents() {
    if (drawEventsAttached || !stage) return;
    drawEventsAttached = true;

    // Начало штриха
    stage.on('mousedown touchstart', function () {
        if (!isDrawingMode) return;
        isDrawing = true;

        var pos = getPointerPos();
        if (!pos) return;

        currentLine = new Konva.Line({
            points: [pos.x, pos.y],
            stroke: getDrawColor(),
            strokeWidth: getDrawWidth(),
            lineCap: 'round',
            lineJoin: 'round',
            draggable: false,
            name: 'freehand'
        });
        layer.add(currentLine);
        layer.batchDraw();
    });

    // Ведение линии
    stage.on('mousemove touchmove', function () {
        if (!isDrawing || !currentLine) return;
        var pos = getPointerPos();
        if (!pos) return;
        var pts = currentLine.points();
        pts.push(pos.x, pos.y);
        currentLine.points(pts);
        layer.batchDraw();
    });

    // Конец штриха
    stage.on('mouseup touchend', function () {
        if (!isDrawing) return;
        isDrawing = false;
        if (currentLine) {
            // Одинокая точка без движения — не оставляем мусор
            if (currentLine.points().length < 4) {
                currentLine.destroy();
            } else if (!SHOW_MODE) {
                // В редакторе законченный штрих можно двигать и менять;
                // в показе всё застывает — рисование поверх остаётся
                currentLine.draggable(true);
                showProperties(currentLine);
            }
            currentLine = null;
            layer.draw();
        }
    });
}