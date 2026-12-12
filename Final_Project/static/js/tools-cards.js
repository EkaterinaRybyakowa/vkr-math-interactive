// tools-cards.js — учебные объекты: числовые карточки, математические
// символы, дроби.
'use strict';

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

// Числовая прямая. Вызывается из модалки (без аргументов — берёт поля ввода)
// и из восстановления слайда в init.js (с готовыми start/end/x/y).
function createCustomNumberLine(start, end, x, y) {
    var isManual = (start === undefined && end === undefined);
    if (start === undefined) start = parseInt(document.getElementById('lineStart').value) || 0;
    if (end === undefined) end = parseInt(document.getElementById('lineEnd').value) || 10;
    if (start >= end) { if (isManual) alert('Конец должен быть больше начала!'); return; }
    numberLineCounter++;
    var group = new Konva.Group({ x: x || 100, y: y || 400, draggable: true, id: 'number-line-' + numberLineCounter, resizeEnabled: false });
    var lineWidth = 600; var step = lineWidth / (end - start);
    group.add(new Konva.Line({ points: [0, 0, lineWidth, 0], stroke: '#1e293b', strokeWidth: 2 }));
    group.add(new Konva.Line({ points: [lineWidth, 0, lineWidth - 10, -5, lineWidth - 10, 5], closed: true, fill: '#1e293b', stroke: '#1e293b' }));
    for (var i = start; i <= end; i++) {
        var tickX = (i - start) * step;
        group.add(new Konva.Line({ points: [tickX, -10, tickX, 10], stroke: '#1e293b', strokeWidth: 2 }));
        group.add(new Konva.Text({ x: tickX - 5, y: 15, text: i.toString(), fontSize: 14, fontFamily: 'Arial', fill: '#1e293b' }));
    }
    layer.add(group); layer.draw();
}
