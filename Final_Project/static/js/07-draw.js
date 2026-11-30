// 07-draw.js — рисование от руки (кисть)
'use strict';

var isDrawingMode = false;
var isDrawing = false;
var currentLine = null;
var drawEventsAttached = false;

function toggleDrawMode() {
    if (!stage) return;
    isDrawingMode = !isDrawingMode;

    var btn = document.getElementById('drawModeBtn');
    if (btn) {
        if (isDrawingMode) {
            btn.style.background = '#2563eb';
            btn.style.color = 'white';
        } else {
            btn.style.background = '';
            btn.style.color = '';
        }
    }

    if (isDrawingMode) {
        transformer.nodes([]);
        hideProperties();
    }

    // В режиме рисования запрещаем перетаскивание фигур,
    // иначе мышь начнёт тянуть объект под кистью
    layer.getChildren().forEach(function (node) {
        if (node.id() !== 'bg' && node.id() !== 'grid-group' && node !== transformer) {
            node.draggable(!isDrawingMode);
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

        var pos = stage.getPointerPosition();
        var color = document.getElementById('drawColor').value;
        var width = parseInt(document.getElementById('drawWidth').value) || 4;

        currentLine = new Konva.Line({
            points: [pos.x, pos.y],
            stroke: color,
            strokeWidth: width,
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
        var pos = stage.getPointerPosition();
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
            } else {
                currentLine.draggable(true);
                showProperties(currentLine);
            }
            currentLine = null;
            layer.draw();
        }
    });
}
