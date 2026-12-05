// tools-figures.js — базовые фигуры и текст: прямоугольник, круг,
// линии, стрелки, текст с редактированием по двойному клику.
'use strict';

function addRect() {
    var rect = new Konva.Rect({x: 100, y: 100, width: 100, height: 100, fill: '#eff6ff', stroke: '#2563eb', strokeWidth: 2, cornerRadius: 10, draggable: true});
    layer.add(rect); layer.draw();
}
function addCircle() {
    var circle = new Konva.Circle({x: 250, y: 250, radius: 50, fill: '#dcfce7', stroke: '#10b981', strokeWidth: 2, draggable: true});
    layer.add(circle); layer.draw();
}
function addCircleOutline() {
    var circle = new Konva.Circle({x: 300, y: 300, radius: 50, fill: 'transparent', stroke: '#2563eb', strokeWidth: 3, draggable: true});
    layer.add(circle); layer.draw();
}
function addText() {
    var textNode = new Konva.Text({x: 150, y: 300, text: 'Текст', fontSize: 20, fontFamily: 'Arial', fill: '#1e293b', draggable: true, width: 200});
    textNode.on('dblclick dbltap', () => enableTextEditing(textNode));
    layer.add(textNode); layer.draw();
}
function addLine() {
    var line = new Konva.Line({points: [50, 50, 200, 50], stroke: '#1e293b', strokeWidth: 2, draggable: true});
    layer.add(line); layer.draw();
}
function addArrow() {
    var arrow = new Konva.Arrow({points: [50, 50, 200, 50], stroke: '#1e293b', strokeWidth: 2, fill: '#1e293b', pointerLength: 10, pointerWidth: 10, draggable: true});
    layer.add(arrow); layer.draw();
}
function addTriangle() {
    var triangle = new Konva.Line({points: [100, 100, 200, 100, 150, 50], closed: true, fill: '#fef3c7', stroke: '#f59e0b', strokeWidth: 2, draggable: true});
    layer.add(triangle); layer.draw();
}
function addRhombus() {
    var rhombus = new Konva.Line({points: [150, 50, 200, 100, 150, 150, 100, 100], closed: true, fill: '#e0f2fe', stroke: '#0284c7', strokeWidth: 2, draggable: true});
    layer.add(rhombus); layer.draw();
}

// Редактирование обычного текста
function enableTextEditing(textNode) {
    textNode.hide(); transformer.nodes([]); hideProperties(); layer.draw();
    var textPosition = textNode.absolutePosition();
    var stageBox = stage.container().getBoundingClientRect();
    var areaPosition = { x: stageBox.left + textPosition.x, y: stageBox.top + textPosition.y };
    var textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.value = textNode.text();
    textarea.style.position = 'absolute'; textarea.style.top = areaPosition.y + 'px'; textarea.style.left = areaPosition.x + 'px';
    textarea.style.width = textNode.width() - textNode.padding() * 2 + 'px';
    textarea.style.height = textNode.height() - textNode.padding() * 2 + 5 + 'px';
    textarea.style.fontSize = textNode.fontSize() + 'px'; textarea.style.border = 'none'; textarea.style.padding = '0px'; textarea.style.margin = '0px';
    textarea.style.overflow = 'hidden'; textarea.style.background = 'none'; textarea.style.outline = 'none'; textarea.style.resize = 'none';
    textarea.style.lineHeight = textNode.lineHeight(); textarea.style.fontFamily = textNode.fontFamily(); textarea.style.transformOrigin = 'left top';
    textarea.style.textAlign = textNode.align(); textarea.style.color = textNode.fill(); textarea.style.zIndex = 1000;
    textarea.focus();
    textarea.addEventListener('blur', function () {
        textNode.text(textarea.value); textNode.show(); textarea.remove(); layer.draw();
    });
}