// slides.js — многослайдовость: нормализация данных, ленивая отрисовка
// слайдов, переключение, миниатюры с превью, дублирование, перестановка
// и удаление слайдов.
'use strict';

const MAX_SLIDES = 50;

// Кэш миниатюр (dataURL). Отдельно от slidesData — чтобы не попадало
// в сохранение на сервер.
var thumbCache = [];
var dragSrcIndex = null;

// Размер миниатюры и масштаб к основному холсту (16:9)
var PREVIEW_W = 128;
var PREVIEW_H = 72;
var PREVIEW_K = PREVIEW_W / BASE_W;

function normalizeSlides(content) {
    if (!content || typeof content !== 'object') {
        return { slides: [{ shapes: [], gridVisible: false }], current: 0 };
    }
    if (Array.isArray(content.slides) && content.slides.length) {
        const slides = content.slides.map(s => ({
            shapes: Array.isArray(s.shapes) ? s.shapes : [],
            gridVisible: !!s.gridVisible
        }));
        let current = typeof content.current === 'number' ? content.current : 0;
        if (current < 0 || current >= slides.length) current = 0;
        return { slides: slides, current: current };
    }
    // Старый однослайдовый формат (миграция 800×600 уже применена в core.js)
    return { slides: [{ shapes: content.shapes || [], gridVisible: !!content.gridVisible }], current: 0 };
}

// Восстановление фигур из данных. Предполагает, что глобальный layer
// уже указывает на targetLayer (это делает renderSlide).
function restoreShapes(shapes, targetLayer) {
    shapes.forEach(function (shapeData) {
        let shape;

        if (shapeData.type === 'number-line') {
            createCustomNumberLine(shapeData.start, shapeData.end, shapeData.x, shapeData.y);
            return;
        } else if (shapeData.type === 'image') {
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
            targetLayer.add(textNode);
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
            shape.draggable(!SHOW_MODE); // в показе фигуры неподвижны
            shape.scaleX(1); shape.scaleY(1);
            targetLayer.add(shape);
        }
    });
}

// Слой слайда создаётся лениво — при первом показе.
function renderSlide(index) {
    if (slideLayers[index]) return slideLayers[index];

    var slide = slidesData[index];
    var l = new Konva.Layer();
    stage.add(l);
    l.add(new Konva.Rect({ x: 0, y: 0, width: BASE_W, height: BASE_H, fill: '#ffffff', id: 'bg' }));
    slideLayers[index] = l;

    // Подменяем глобальный layer на слой слайда — все конструкторы
    // (числовая прямая, дробь, таблица, карточки) пишут именно в него
    var prevLayer = layer;
    layer = l;
    restoreShapes(slide.shapes || [], l);
    if (slide.gridVisible) drawGrid(l);
    layer = prevLayer;

    // В режиме показа всё содержимое застывает
    if (SHOW_MODE) {
        l.getChildren().forEach(function (node) {
            if (node.id() !== 'bg' && node.id() !== 'grid-group') node.draggable(false);
        });
    }

    return l;
}

// === МИНИАТЮРЫ ===

// Отрисовка одной фигуры в миниатюре (масштаб k = PREVIEW_K).
// Сложные объекты (прямая, дробь, таблица, карточки, картинки) рисуем
// упрощённо — для миниатюры этого достаточно.
function drawPreviewShape(d, l) {
    var k = PREVIEW_K;
    var x = (d.x || 0) * k;
    var y = (d.y || 0) * k;
    var pts = function (arr) {
        return (arr || []).map(function (v) { return v * k; });
    };

    switch (d.type) {
        case 'rect':
            l.add(new Konva.Rect({
                x: x, y: y,
                width: (d.width || 100) * k, height: (d.height || 60) * k,
                fill: d.fill, stroke: d.stroke,
                strokeWidth: (d.strokeWidth || 0) * k
            }));
            break;
        case 'circle':
        case 'circle-outline':
            l.add(new Konva.Circle({
                x: x, y: y, radius: (d.radius || 40) * k,
                fill: d.fill, stroke: d.stroke,
                strokeWidth: (d.strokeWidth || 0) * k
            }));
            break;
        case 'text':
            l.add(new Konva.Text({
                x: x, y: y, text: d.text || '',
                fontSize: (d.fontSize || 20) * k, fill: d.fill,
                width: (d.width || 0) * k, align: d.align
            }));
            break;
        case 'math-symbol':
            l.add(new Konva.Text({
                x: x, y: y, text: d.symbol || '',
                fontSize: (d.fontSize || 36) * k, fill: d.fill || '#1e293b'
            }));
            break;
        case 'line':
        case 'freehand':
        case 'triangle':
        case 'rhombus':
            l.add(new Konva.Line({
                points: pts(d.points), stroke: d.stroke,
                strokeWidth: (d.strokeWidth || 2) * k,
                closed: !!d.closed, fill: d.fill
            }));
            break;
        case 'arrow':
            l.add(new Konva.Arrow({
                points: pts(d.points), stroke: d.stroke, fill: d.fill,
                strokeWidth: (d.strokeWidth || 2) * k,
                pointerLength: (d.pointerLength || 10) * k,
                pointerWidth: (d.pointerWidth || 10) * k
            }));
            break;
        case 'number-line':
            l.add(new Konva.Line({
                points: [x, y, x + 300 * k, y],
                stroke: '#334155', strokeWidth: 2 * k
            }));
            l.add(new Konva.Text({
                x: x - 8 * k, y: y + 4 * k, text: String(d.start !== undefined ? d.start : 0),
                fontSize: 12 * k, fill: '#334155'
            }));
            l.add(new Konva.Text({
                x: x + 292 * k, y: y + 4 * k, text: String(d.end !== undefined ? d.end : 10),
                fontSize: 12 * k, fill: '#334155'
            }));
            break;
        case 'number-card':
            l.add(new Konva.Rect({
                x: x, y: y, width: 70 * k, height: 70 * k,
                fill: '#fde68a', stroke: '#d97706', strokeWidth: 1 * k,
                cornerRadius: 6 * k
            }));
            l.add(new Konva.Text({
                x: x, y: y + 20 * k, width: 70 * k, align: 'center',
                text: String(d.number !== undefined ? d.number : ''),
                fontSize: 28 * k, fill: '#1e293b'
            }));
            break;
        case 'fraction':
            l.add(new Konva.Text({
                x: x, y: y, text: String(d.top !== undefined ? d.top : ''),
                fontSize: 30 * k, fill: '#1e293b', width: 60 * k, align: 'center'
            }));
            l.add(new Konva.Line({
                points: [x, y + 34 * k, x + 60 * k, y + 34 * k],
                stroke: '#1e293b', strokeWidth: 2 * k
            }));
            l.add(new Konva.Text({
                x: x, y: y + 38 * k, text: String(d.bottom !== undefined ? d.bottom : ''),
                fontSize: 30 * k, fill: '#1e293b', width: 60 * k, align: 'center'
            }));
            break;
        case 'image':
            l.add(new Konva.Rect({
                x: x, y: y,
                width: (d.width || 128) * k, height: (d.height || 128) * k,
                fill: '#dbeafe', stroke: '#3b82f6', strokeWidth: 1 * k,
                cornerRadius: 4 * k
            }));
            break;
        case 'table':
            var tw = (d.cols || 3) * 80, th = (d.rows || 3) * 40;
            l.add(new Konva.Rect({
                x: x, y: y, width: tw * k, height: th * k,
                fill: '#ffffff', stroke: '#334155', strokeWidth: 1.5 * k
            }));
            for (var ci = 1; ci < (d.cols || 3); ci++) {
                l.add(new Konva.Line({
                    points: [x + ci * 80 * k, y, x + ci * 80 * k, y + th * k],
                    stroke: '#cbd5e1', strokeWidth: 1 * k
                }));
            }
            for (var ri = 1; ri < (d.rows || 3); ri++) {
                l.add(new Konva.Line({
                    points: [x, y + ri * 40 * k, x + tw * k, y + ri * 40 * k],
                    stroke: '#cbd5e1', strokeWidth: 1 * k
                }));
            }
            break;
    }
}

// Упрощённое превью слайда на временном офскрин-стадии
function buildPreview(shapes, gridOn) {
    var tempDiv = document.createElement('div');
    tempDiv.style.cssText = 'position:absolute;left:-9999px;top:0;';
    document.body.appendChild(tempDiv);

    var st = new Konva.Stage({ container: tempDiv, width: PREVIEW_W, height: PREVIEW_H });
    var l = new Konva.Layer();
    st.add(l);
    l.add(new Konva.Rect({ x: 0, y: 0, width: PREVIEW_W, height: PREVIEW_H, fill: '#ffffff' }));

    if (gridOn) {
        // Клетки крупнее реальных — иначе в 128px сетка слилась бы в серость
        var g = new Konva.Group();
        for (var i = 0; i <= BASE_W; i += 80) {
            g.add(new Konva.Line({ points: [i * PREVIEW_K, 0, i * PREVIEW_K, PREVIEW_H], stroke: '#e2e8f0', strokeWidth: 0.5, listening: false }));
        }
        for (var j = 0; j <= BASE_H; j += 80) {
            g.add(new Konva.Line({ points: [0, j * PREVIEW_K, PREVIEW_W, j * PREVIEW_K], stroke: '#e2e8f0', strokeWidth: 0.5, listening: false }));
        }
        l.add(g);
    }

    (shapes || []).forEach(function (d) {
        try { drawPreviewShape(d, l); } catch (e) { /* битые данные не должны ломать миниатюру */ }
    });

    l.draw();
    var url = st.toDataURL();
    st.destroy();
    document.body.removeChild(tempDiv);
    return url;
}

function renderThumbnails() {
    var container = document.querySelector('.slide-thumbnails');
    if (!container) return;
    container.innerHTML = '';

    slidesData.forEach(function (s, i) {
        var div = document.createElement('div');
        div.className = 'slide-thumb' + (i === currentSlideIndex ? ' active' : '');
        div.draggable = true;

        // Картинка миниатюры: текущий слайд — точный снимок слоя,
        // остальные — упрощённое превью (кэшируется)
        var preview = document.createElement('div');
        preview.className = 'slide-thumb-preview';
        var url = thumbCache[i];
        if (!url) {
            if (i === currentSlideIndex && slideLayers[i]) {
                url = slideLayers[i].toDataURL({ pixelRatio: PREVIEW_K });
            } else {
                url = buildPreview(s.shapes, s.gridVisible);
            }
            thumbCache[i] = url;
        }
        preview.style.backgroundImage = 'url(' + url + ')';
        div.appendChild(preview);

        var label = document.createElement('span');
        label.className = 'slide-thumb-label';
        label.textContent = 'Слайд ' + (i + 1);
        div.appendChild(label);

        // Кнопка дублирования — видна при наведении на миниатюру
        var dup = document.createElement('button');
        dup.className = 'slide-thumb-dup';
        dup.textContent = '⧉';
        dup.title = 'Дублировать слайд';
        dup.addEventListener('click', function (e) {
            e.stopPropagation();
            duplicateSlide(i);
        });
        div.appendChild(dup);

        // Кнопка удаления — видна при наведении на миниатюру
        var del = document.createElement('button');
        del.className = 'slide-thumb-del';
        del.textContent = '✕';
        del.title = 'Удалить слайд';
        del.addEventListener('click', function (e) {
            e.stopPropagation();
            deleteSlide(i);
        });
        div.appendChild(del);

        div.addEventListener('click', function () { if (!SHOW_MODE) showSlide(i); });

        // Перетаскивание миниатюр (drag & drop)
        div.addEventListener('dragstart', function (e) {
            dragSrcIndex = i;
            e.dataTransfer.effectAllowed = 'move';
            try { e.dataTransfer.setData('text/plain', String(i)); } catch (err) {}
            div.classList.add('dragging');
        });
        div.addEventListener('dragend', function () {
            div.classList.remove('dragging');
        });
        div.addEventListener('dragover', function (e) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            div.classList.add('drag-over');
        });
        div.addEventListener('dragleave', function () {
            div.classList.remove('drag-over');
        });
        div.addEventListener('drop', function (e) {
            e.preventDefault();
            div.classList.remove('drag-over');
            if (dragSrcIndex === null || dragSrcIndex === i) return;
            moveSlide(dragSrcIndex, i);
            dragSrcIndex = null;
        });

        container.appendChild(div);
    });
}

// === ДУБЛИРОВАНИЕ, ПЕРЕСТАНОВКА, УДАЛЕНИЕ ===

// Общий сброс отрисованных слоёв: индексы сместились, поэтому старые
// слои больше не соответствуют данным. Пересоздаются лениво при показе.
function resetSlideLayers() {
    if (transformer && transformer.getLayer()) transformer.remove(); // спасаем трансформер
    slideLayers.forEach(function (l) {
        if (l) l.destroy();
    });
    slideLayers = [];
    thumbCache = [];
}

function duplicateSlide(index) {
    if (SHOW_MODE) return;
    if (!slidesData || index < 0 || index >= slidesData.length) return;
    if (slidesData.length >= MAX_SLIDES) { alert('Максимум 50 слайдов.'); return; }

    var copy = JSON.parse(JSON.stringify(slidesData[index]));
    slidesData.splice(index + 1, 0, copy);

    resetSlideLayers();
    showSlide(index + 1); // после оригинала открываем копию
}

function moveSlide(from, to) {
    if (SHOW_MODE) return;
    if (!slidesData || from === to) return;
    if (from < 0 || from >= slidesData.length || to < 0 || to >= slidesData.length) return;

    var item = slidesData.splice(from, 1)[0];
    slidesData.splice(to, 0, item);

    resetSlideLayers();
    currentSlideIndex = to;
    showSlide(to); // тот же слайд остаётся открытым на новом месте
}

function deleteSlide(index) {
    if (SHOW_MODE) return;
    if (!slidesData || index < 0 || index >= slidesData.length) return;

    var shapes = slidesData[index].shapes || [];

    // Последний слайд удалить нельзя — вместо этого очищаем его
    if (slidesData.length === 1) {
        if (shapes.length === 0) return; // удалять нечего
        if (confirm('Это последний слайд. Очистить его содержимое?')) {
            if (index === currentSlideIndex && layer) {
                layer.getChildren().slice().forEach(function (node) {
                    if (node.id() !== 'bg' && node.id() !== 'grid-group' && node !== transformer) node.destroy();
                });
                if (transformer) { transformer.nodes([]); hideProperties(); }
                layer.draw();
            }
            slidesData[index].shapes = [];
            slidesData[index].gridVisible = false;
            if (gridShape) { gridShape.destroy(); gridShape = null; }
            gridVisible = false;
            showSlide(index);
        }
        return;
    }

    // Непустой слайд — только с подтверждением
    if (shapes.length > 0) {
        var noun = shapes.length === 1 ? 'объект' :
                   (shapes.length < 5 ? 'объекта' : 'объектов');
        if (!confirm('В слайде ' + (index + 1) + ' есть ' + shapes.length + ' ' + noun +
                     '. Удалить слайд?')) {
            return;
        }
    }

    slidesData.splice(index, 1);

    resetSlideLayers();
    // Открываем слайд, вставший на место удалённого; если удалили
    // последний — предыдущий
    showSlide(index < slidesData.length ? index : slidesData.length - 1);
}

function showSlide(index) {
    if (!slidesData || index < 0 || index >= slidesData.length) return;

    // Фиксируем состояние уходящего слайда (включая несохранённые правки)
    var oldLayer = slideLayers[currentSlideIndex];
    if (oldLayer && currentSlideIndex !== index) {
        slidesData[currentSlideIndex].shapes = collectShapesFromLayer(oldLayer);
        slidesData[currentSlideIndex].gridVisible = !!oldLayer.findOne('#grid-group');
        oldLayer.visible(false);
    }

    currentSlideIndex = index;
    // Если слой слайда ещё не создан — создаём на месте
    var l = renderSlide(index);
    l.visible(true);

    // Синхронизируем глобальные переменные клеток под этот слайд
    gridVisible = slidesData[index].gridVisible;
    gridShape = l.findOne('#grid-group') || null;

    if (transformer) {
        transformer.moveTo(l);
        transformer.nodes([]);
        hideProperties();
    }
    layer = l;

    renderThumbnails();
    l.draw();
    fitStageToWindow();
}

function addSlide() {
    if (SHOW_MODE) return;
    if (!slidesData) return;
    if (slidesData.length >= MAX_SLIDES) { alert('Максимум 50 слайдов.'); return; }

    // Зафиксировать текущий слайд перед уходом
    slidesData[currentSlideIndex].shapes = collectShapesFromLayer(layer);
    slidesData[currentSlideIndex].gridVisible = !!gridShape;

    slidesData.push({ shapes: [], gridVisible: false });
    showSlide(slidesData.length - 1);
}

function initSlides() {
    var norm = normalizeSlides(migrateContent(SAVED_CONTENT));
    slidesData = norm.slides;

    // Ленивый старт: отрисовываем только активный слайд
    showSlide(norm.current);

    if (!SHOW_MODE) {
        var btn = document.querySelector('.btn-new-slide');
        if (btn) btn.addEventListener('click', addSlide);
    }
}
