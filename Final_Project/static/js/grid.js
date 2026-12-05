// grid.js — клетчатая сетка на весь холст 16:9.
// drawGrid может принять целевой слой (для отрисовки неактивного слайда),
// по умолчанию рисует в активный.
'use strict';

function drawGrid(targetLayer) {
    var l = targetLayer || layer;
    var g = new Konva.Group({ id: 'grid-group', listening: false });
    for (var i = 0; i <= BASE_W; i += 20) { g.add(new Konva.Line({ points: [i, 0, i, BASE_H], stroke: '#cbd5e1', strokeWidth: 1, listening: false })); }
    for (var j = 0; j <= BASE_H; j += 20) { g.add(new Konva.Line({ points: [0, j, BASE_W, j], stroke: '#cbd5e1', strokeWidth: 1, listening: false })); }
    l.add(g); g.moveToBottom();
    var bg = l.findOne('#bg'); if (bg) bg.moveToBottom();
    if (l === layer) {
        gridShape = g;
        if (transformer) transformer.moveToTop();
    }
}

function toggleGrid() {
    gridVisible = !gridVisible;
    if (gridVisible) drawGrid(layer);
    else { if (gridShape) { gridShape.destroy(); gridShape = null; } }
    if (slidesData) slidesData[currentSlideIndex].gridVisible = gridVisible;
    layer.draw();
}
