// table.js — таблица: создание с сеткой и ячейками, редактирование
// содержимого ячеек по двойному клику.
// Зависит от: core.js (layer, transformer, numberCardCounter),
// properties.js (showCellProperties), tools-figures.js (enableTextEditing не нужен,
// но редактирование использует stage и selectedObject).
'use strict';

function createTableFromModal() {
    let rows = parseInt(document.getElementById('tableRows').value) || 3;
    let cols = parseInt(document.getElementById('tableCols').value) || 3;
    rows = Math.max(1, Math.min(10, rows));
    cols = Math.max(1, Math.min(10, cols));
    createTable(200, 200, 1, 1, null, rows, cols, true);
}

function createTable(posX, posY, scaleX, scaleY, cellsData, rows, cols, selectAfter) {
    rows = rows || 3;
    cols = cols || 3;
    numberCardCounter++;
    var group = new Konva.Group({ x: posX || 200, y: posY || 200, draggable: true, id: 'table-' + numberCardCounter, name: 'table', scaleX: scaleX || 1, scaleY: scaleY || 1 });

    var cellSize = 80;

    // Сетка
    for (var i = 0; i <= rows; i++) {
        group.add(new Konva.Line({ points: [0, i * cellSize, cols * cellSize, i * cellSize], stroke: '#1e293b', strokeWidth: 2 }));
    }
    for (var j = 0; j <= cols; j++) {
        group.add(new Konva.Line({ points: [j * cellSize, 0, j * cellSize, rows * cellSize], stroke: '#1e293b', strokeWidth: 2 }));
    }

    // Ячейки: подложка + текст
    for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
            (function (r, c) {
                var raw = (cellsData && cellsData[r] && cellsData[r][c]) ? cellsData[r][c] : null;
                var t = '', fs = 20, fill = '#1e293b', fstyle = 'normal', bgFill = 'transparent';
                if (raw) {
                    if (typeof raw === 'object') {
                        t = raw.t || '';
                        fs = raw.fs || 20;
                        fill = raw.fill || '#1e293b';
                        fstyle = raw.style || 'normal';
                        bgFill = raw.bg || 'transparent';
                    } else {
                        t = raw; // старый формат (просто строка)
                    }
                }

                var cellBg = new Konva.Rect({
                    x: c * cellSize, y: r * cellSize,
                    width: cellSize, height: cellSize,
                    fill: bgFill, name: 'cell-bg',
                    rowIndex: r, colIndex: c
                });
                group.add(cellBg);

                var textNode = new Konva.Text({
                    x: c * cellSize, y: r * cellSize + 25,
                    width: cellSize, height: cellSize,
                    text: t, fontSize: fs, fontFamily: 'Arial', fill: fill,
                    fontStyle: fstyle, align: 'center',
                    name: 'cell-text',
                    rowIndex: r, colIndex: c,
                    cellBgFill: bgFill
                });
                textNode.on('dblclick dbltap', function () { enableCellEditing(textNode, cellSize); });
                cellBg.on('dblclick dbltap', function () { enableCellEditing(textNode, cellSize); });
                group.add(textNode);
            })(r, c);
        }
    }

    layer.add(group); layer.draw();
    if (selectAfter) { transformer.nodes([group]); layer.draw(); }
}

function enableCellEditing(textNode, cellSize) {
    transformer.nodes([]);
    selectedObject = textNode;
    showCellProperties(textNode);
    layer.draw();

    var textPosition = textNode.absolutePosition();
    var stageBox = stage.container().getBoundingClientRect();
    var areaPosition = { x: stageBox.left + textPosition.x, y: stageBox.top + textPosition.y };

    var style = textNode.fontStyle() || 'normal';

    var textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.value = textNode.text();
    textarea.style.position = 'absolute';
    textarea.style.top = areaPosition.y + 'px';
    textarea.style.left = areaPosition.x + 'px';
    textarea.style.width = cellSize + 'px';
    textarea.style.height = cellSize + 'px';
    textarea.style.fontSize = textNode.fontSize() + 'px';
    textarea.style.color = textNode.fill();
    textarea.style.fontWeight = style.indexOf('bold') !== -1 ? 'bold' : 'normal';
    textarea.style.fontStyle = style.indexOf('italic') !== -1 ? 'italic' : 'normal';
    textarea.style.fontFamily = textNode.fontFamily();
    textarea.style.textAlign = 'center';
    textarea.style.lineHeight = (cellSize / textNode.fontSize() * 0.9) + '';
    textarea.style.border = '2px solid #2563eb';
    textarea.style.padding = '5px';
    textarea.style.margin = '0px';
    textarea.style.overflow = 'hidden';
    textarea.style.background = 'white';
    textarea.style.outline = 'none';
    textarea.style.resize = 'none';
    textarea.style.boxSizing = 'border-box';
    textarea.style.zIndex = 1000;
    textarea.focus();

    textarea.addEventListener('blur', function () {
        textNode.text(textarea.value);
        textarea.remove();
        layer.draw();
    });
    textarea.addEventListener('keydown', function (e) {
        if (e.keyCode === 13 && !e.shiftKey) {
            textNode.text(textarea.value);
            textarea.remove();
            layer.draw();
        }
    });
}