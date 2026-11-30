// 01-init.js — сцена, восстановление, миграция координат, обработчики клика, сетка
'use strict';

var stage = null;
var layer = null;
var transformer = null;
var checkInterval = null;
var selectedObject = null;

var gridVisible = false;
var gridShape = null;
var numberLineCounter = 0;
var numberCardCounter = 0;

const SAVED_CONTENT = window.SAVED_CONTENT || null;
const SHOW_MODE = window.SHOW_MODE || false;

// Новый формат холста — 16:9, как в PowerPoint
const BASE_W = 1280;
const BASE_H = 720;

// Старый формат (800×600) и коэффициенты миграции.
// Позиции растягиваются по обеим осям, размеры фигур — равномерно по высоте,
// чтобы круги и тексты не искажались
const OLD_W = 800;
const OLD_H = 600;
const KX = BASE_W / OLD_W; // 1.6 — по горизонтали
const KY = BASE_H / OLD_H; // 1.2 — по вертикали
const KS = KY;             // единый масштаб для размеров

// === МИГРАЦИЯ СТАРЫХ ЗАДАНИЙ ===
// Задания, сохранённые до перехода на 16:9, не имеют поля version.
// Для них при загрузке пересчитываются координаты и размеры.

function migrateShapeData(src) {
    const d = JSON.parse(JSON.stringify(src));

    // Позиция растягивается по обеим осям
    if (typeof d.x === 'number') d.x *= KX;
    if (typeof d.y === 'number') d.y *= KY;

    // Размеры и толщины — равномерно
    ['width', 'height', 'radius', 'fontSize', 'strokeWidth',
     'innerRadius', 'outerRadius', 'pointerLength', 'pointerWidth',
     'cornerRadius'].forEach(function (k) {
        if (typeof d[k] === 'number') d[k] *= KS;
    });

    // Точки линий и рисования: чередование x и y
    if (Array.isArray(d.points)) {
        d.points = d.points.map(function (v, i) {
            return typeof v === 'number' ? v * (i % 2 === 0 ? KX : KY) : v;
        });
    }

    return d;
}

function migrateContent(content) {
    if (!content || typeof content !== 'object') return content;
    if (content.version && content.version >= 2) return content; // уже новый формат

    const migrated = JSON.parse(JSON.stringify(content));
    migrated.version = 2;
    migrated.shapes = (migrated.shapes || []).map(migrateShapeData);
    return migrated;
}

// В режиме показа холст вписывается в окно единым масштабом «с покрытием»:
// на экране 16:9 он заполняет экран ровно, без полей и без искажений.
// В редакторе холст вписывается в доступное место единым масштабом —
// без прокруток и без пустых полей.
function fitStageToWindow() {
    if (!stage || !layer) return;

    if (!SHOW_MODE) {
        var wrapper = document.querySelector('.canvas-wrapper');
        var availW = BASE_W, availH = BASE_H;
        if (wrapper) {
            availW = Math.max(wrapper.clientWidth - 32, 100);
            availH = Math.max(wrapper.clientHeight - 32, 100);
        }
        var k = Math.min(availW / BASE_W, availH / BASE_H);
        stage.width(BASE_W * k);
        stage.height(BASE_H * k);
        stage.scale({ x: k, y: k });
        layer.draw();
        return;
    }

    var availWs = Math.max(window.innerWidth, 100);
    var availHs = Math.max(window.innerHeight, 100);

    // Единый масштаб по наибольшей стороне: холст целиком закрывает экран
    var kShow = Math.max(availWs / BASE_W, availHs / BASE_H);
    stage.width(BASE_W * kShow);
    stage.height(BASE_H * kShow);
    stage.scale({ x: kShow, y: kShow });
    layer.draw();
}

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

        layer = new Konva.Layer();
        stage.add(layer);

        var bg = new Konva.Rect({
            x: 0, y: 0, width: BASE_W, height: BASE_H, fill: '#ffffff', id: 'bg'
        });
        layer.add(bg);

        if (!SHOW_MODE) {
            // Трансформер нужен только в редакторе — в показе выделения нет
            transformer = new Konva.Transformer({
                rotateEnabled: true, borderStroke: '#2563eb', anchorStroke: '#2563eb',
                anchorFill: '#ffffff', anchorSize: 8
            });
            layer.add(transformer);

            // Обработчик выделения — только для редактора
            stage.on('click tap', function (e) {
                if (isDrawingMode) return; // в режиме кисти клики не выделяют объекты
                let target = e.target;
                const targetName = (target.name && target.name()) || '';
                const isCell = (targetName === 'cell-text' || targetName === 'cell-bg');

                // Клик по ячейке таблицы НЕ «поднимаем» до всей таблицы
                if (!isCell && target.getParent() && target.getParent().getClassName() === 'Group') {
                    target = target.getParent();
                }

                if (target === stage || target === bg || (target.getParent() && target.getParent().id() === 'grid-group')) {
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

        // Восстановление (со миграцией старого формата, если он нужен)
        const content = migrateContent(SAVED_CONTENT);

        if (content && content.shapes) {
            content.shapes.forEach(function(shapeData) {
                let shape;

                if (shapeData.type === 'number-line') {
                    createCustomNumberLine(shapeData.start, shapeData.end, shapeData.x, shapeData.y);
                    return;
                } else if (shapeData.type === 'image') {
                    // Передаём сохранённые размеры и поворот — иначе картинка вернётся к дефолту
                    const w = shapeData.width || 128;
                    const h = shapeData.height || 128;
                    if (shapeData.imageName === 'apple') addApple(shapeData.x, shapeData.y, w, h, shapeData.rotation || 0);
                    else if (shapeData.imageName === 'star') addStar(shapeData.x, shapeData.y, w, h, shapeData.rotation || 0);
                    return;
                } else if (shapeData.type === 'number-card') {
                    addNumberCard(shapeData.number, shapeData.x, shapeData.y);
                    return;
                } else if (shapeData.type === 'math-symbol') {
                    var textNode = new Konva.Text({
                        x: shapeData.x, y: shapeData.y, text: shapeData.symbol,
                        fontSize: shapeData.fontSize || 36, fontFamily: 'Arial',
                        fill: shapeData.fill || '#1e293b',
                        draggable: true, rotation: shapeData.rotation || 0, name: 'math-symbol'
                    });
                    if (shapeData.align) textNode.align(shapeData.align);
                    layer.add(textNode);
                    return;
                } else if (shapeData.type === 'fraction') {
                    createFraction(shapeData.top, shapeData.bottom, shapeData.x, shapeData.y, shapeData.scaleX, shapeData.scaleY);
                    return;
                } else if (shapeData.type === 'table') {
                    createTable(shapeData.x, shapeData.y, shapeData.scaleX, shapeData.scaleY, shapeData.cells, shapeData.rows, shapeData.cols, false);
                    return;
                } else if (shapeData.type === 'rect') {
                    shape = new Konva.Rect(shapeData);
                } else if (shapeData.type === 'circle') {
                    shape = new Konva.Circle(shapeData);
                } else if (shapeData.type === 'text') {
                    shape = new Konva.Text(shapeData);
                    shape.on('dblclick dbltap', () => enableTextEditing(shape));
                } else if (shapeData.type === 'freehand') {
                    shape = new Konva.Line(shapeData);
                    shape.name('freehand');
                } else if (shapeData.type === 'line') {
                    shape = new Konva.Line(shapeData);
                } else if (shapeData.type === 'arrow') {
                    shape = new Konva.Arrow(shapeData);
                } else if (shapeData.type === 'triangle') {
                    shape = new Konva.Line(shapeData);
                } else if (shapeData.type === 'rhombus') {
                    shape = new Konva.Line(shapeData);
                } else if (shapeData.type === 'circle-outline') {
                    shape = new Konva.Circle(shapeData);
                }

                if (shape) {
                    shape.draggable(true);
                    shape.scaleX(1); shape.scaleY(1);
                    layer.add(shape);
                }
            });
        }

        if (content && content.gridVisible) {
            gridVisible = true;
            drawGrid();
        }

        // В режиме показа всё содержимое застывает:
        // ничего нельзя двигать, выделение отключено
        if (SHOW_MODE) {
            layer.getChildren().forEach(function (node) {
                if (node.id() !== 'bg' && node.id() !== 'grid-group') {
                    node.draggable(false);
                }
            });
        }

        // Вписываем холст в окно и следим за изменениями размеров.
        // Задержка после fullscreenchange — чтобы браузер успел применить
        // новые размеры окна до замера.
        fitStageToWindow();
        window.addEventListener('resize', fitStageToWindow);
        document.addEventListener('fullscreenchange', function () {
            setTimeout(fitStageToWindow, 100);
        });

        layer.draw();
        return true;
    } catch (e) {
        console.error(e);
        return false;
    }
}

checkInterval = setInterval(function() {
    if (initKonva()) clearInterval(checkInterval);
}, 100);

// Сетка на весь холст 16:9
function drawGrid() {
    gridShape = new Konva.Group({ id: 'grid-group', listening: false });
    for (var i = 0; i <= BASE_W; i += 20) { gridShape.add(new Konva.Line({ points: [i, 0, i, BASE_H], stroke: '#cbd5e1', strokeWidth: 1, listening: false })); }
    for (var j = 0; j <= BASE_H; j += 20) { gridShape.add(new Konva.Line({ points: [0, j, BASE_W, j], stroke: '#cbd5e1', strokeWidth: 1, listening: false })); }
    layer.add(gridShape); gridShape.moveToBottom(); var bg = layer.findOne('#bg'); if (bg) bg.moveToBottom();
    if (transformer) transformer.moveToTop();
}
function toggleGrid() {
    gridVisible = !gridVisible;
    if (gridVisible) drawGrid();
    else { if (gridShape) { gridShape.destroy(); gridShape = null; } }
    layer.draw();
}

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
