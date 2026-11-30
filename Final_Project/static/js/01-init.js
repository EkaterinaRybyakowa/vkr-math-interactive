// 01-init.js — сцена, восстановление, обработчики клика, сетка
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

function initKonva() {
    if (typeof Konva === 'undefined') return false;
    var container = document.getElementById('canvas-container');
    if (!container) return false;

    try {
        stage = new Konva.Stage({
            container: 'canvas-container',
            width: 800,
            height: 600
        });

        layer = new Konva.Layer();
        stage.add(layer);

        var bg = new Konva.Rect({
            x: 0, y: 0, width: 800, height: 600, fill: '#ffffff', id: 'bg'
        });
        layer.add(bg);

        transformer = new Konva.Transformer({
            rotateEnabled: true, borderStroke: '#2563eb', anchorStroke: '#2563eb',
            anchorFill: '#ffffff', anchorSize: 8
        });
        layer.add(transformer);

        // Обработчик выделения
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

        // Восстановление
        if (SAVED_CONTENT && SAVED_CONTENT.shapes) {
            SAVED_CONTENT.shapes.forEach(function(shapeData) {
                let shape;

                if (shapeData.type === 'number-line') {
                    createCustomNumberLine(shapeData.start, shapeData.end, shapeData.x, shapeData.y);
                    return;
                } else if (shapeData.type === 'image') {
                    // Передаём сохранённые размеры и поворот — иначе картинка вернётся к дефолту 80×80
                    const w = shapeData.width || 80;
                    const h = shapeData.height || 80;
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

        if (SAVED_CONTENT && SAVED_CONTENT.gridVisible) {
            gridVisible = true;
            drawGrid();
        }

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

// Сетка
function drawGrid() {
    gridShape = new Konva.Group({ id: 'grid-group', listening: false });
    for (var i = 0; i <= 800; i += 20) { gridShape.add(new Konva.Line({ points: [i, 0, i, 600], stroke: '#cbd5e1', strokeWidth: 1, listening: false })); }
    for (var j = 0; j <= 600; j += 20) { gridShape.add(new Konva.Line({ points: [0, j, 800, j], stroke: '#cbd5e1', strokeWidth: 1, listening: false })); }
    layer.add(gridShape); gridShape.moveToBottom(); var bg = layer.findOne('#bg'); if (bg) bg.moveToBottom(); transformer.moveToTop();
}
function toggleGrid() {
    gridVisible = !gridVisible;
    if (gridVisible) drawGrid();
    else { if (gridShape) { gridShape.destroy(); gridShape = null; } }
    layer.draw();
}

// Обработка клавиши Delete / Backspace
window.addEventListener('keydown', function(e) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'INPUT') return;
        const activeObject = transformer.nodes()[0];
        if (activeObject) {
            activeObject.destroy(); transformer.nodes([]); hideProperties(); layer.draw(); e.preventDefault();
        }
    }
});
