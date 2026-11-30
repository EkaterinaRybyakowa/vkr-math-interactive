// 03-tools.js — фигуры, текст, карточки, дроби, картинки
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

function addNumberCard(number, posX, posY) {
    const value = String(number);
    // Подбираем размер шрифта: для длинных чисел карточка остаётся читаемой
    let fontSize = 28;
    if (value.length >= 4) fontSize = 20;
    if (value.length >= 6) fontSize = 16;
    if (value.length >= 8) fontSize = 12;

    numberCardCounter++;
    var group = new Konva.Group({ x: posX || 150, y: posY || 150, draggable: true, id: 'number-card-' + numberCardCounter, name: 'number-card' });
    group.add(new Konva.Rect({x: 0, y: 0, width: 60, height: 60, fill: '#eff6ff', stroke: '#2563eb', strokeWidth: 2, cornerRadius: 10}));
    group.add(new Konva.Text({x: 0, y: (60 - fontSize) / 2, width: 60, height: 60, text: value, fontSize: fontSize, fontFamily: 'Arial', fill: '#2563eb', align: 'center', fontStyle: 'bold'}));
    layer.add(group); layer.draw();
}
function addMathSymbol(symbol, posX, posY) {
    var textNode = new Konva.Text({x: posX || 200, y: posY || 200, text: symbol, fontSize: 36, fontFamily: 'Arial', fill: '#1e293b', draggable: true, name: 'math-symbol'});
    layer.add(textNode); layer.draw();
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

// Дробь
function createFraction(topVal, bottomVal, posX, posY, scaleX, scaleY) {
    let top = topVal !== undefined ? topVal : 1;
    let bottom = bottomVal !== undefined ? bottomVal : 2;
    numberCardCounter++;
    var group = new Konva.Group({ x: posX || 250, y: posY || 250, draggable: true, id: 'fraction-' + numberCardCounter, name: 'fraction', scaleX: scaleX || 1, scaleY: scaleY || 1 });
    group.add(new Konva.Text({x: 0, y: -5, width: 50, text: top.toString(), fontSize: 24, fontFamily: 'Arial', fill: '#1e293b', align: 'center', name: 'frac-top'}));
    group.add(new Konva.Line({points: [5, 25, 45, 25], stroke: '#1e293b', strokeWidth: 2}));
    group.add(new Konva.Text({x: 0, y: 30, width: 50, text: bottom.toString(), fontSize: 24, fontFamily: 'Arial', fill: '#1e293b', align: 'center', name: 'frac-bottom'}));
    layer.add(group); layer.draw();
    if (posX === undefined) { transformer.nodes([group]); layer.draw(); }
}

// Картинки: добавлены необязательные параметры размеров и поворота —
// при восстановлении из сохранения они передаются, при клике по кнопке — подставляется дефолт
function addApple(x, y, width, height, rotation) {
    var svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="80" height="80"><circle cx="50" cy="55" r="40" fill="#ef4444" /><path d="M50 15 Q55 5 65 10" stroke="#10b981" stroke-width="5" fill="none"/><ellipse cx="65" cy="10" rx="10" ry="5" fill="#10b981" transform="rotate(-30 65 10)"/></svg>`;
    addImageFromSVG(svg, 'apple', x, y, width, height, rotation);
}
function addStar(x, y, width, height, rotation) {
    var svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="80" height="80"><polygon points="50,5 61,35 95,35 68,55 78,85 50,65 22,85 32,55 5,35 39,35" fill="#f59e0b" /></svg>`;
    addImageFromSVG(svg, 'star', x, y, width, height, rotation);
}
function addImageFromSVG(svgString, name, x, y, width, height, rotation) {
    var w = width || 80; var h = height || 80;
    var imageObj = new Image(); var blob = new Blob([svgString], {type: 'image/svg+xml'}); var url = URL.createObjectURL(blob);
    imageObj.onload = function() {
        var konvaImage = new Konva.Image({ x: x || 100, y: y || 100, image: imageObj, width: w, height: h, rotation: rotation || 0, draggable: true, name: name });
        layer.add(konvaImage); layer.draw(); URL.revokeObjectURL(url);
    };
    imageObj.src = url;
}
