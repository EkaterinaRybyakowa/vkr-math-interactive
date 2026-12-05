// tools-images.js — картинки из SVG: яблоко, звезда, универсальная
// вставка SVG-строки.
'use strict';

// Добавлены необязательные параметры размеров и поворота —
// при восстановлении из сохранения они передаются,
// при клике по кнопке — подставляется дефолт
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