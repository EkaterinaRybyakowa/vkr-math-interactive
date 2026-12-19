// slides.js — многослайдовость: ленивая отрисовка, миниатюры с превью,
// дублирование, перестановка, удаление. Тип слайда больше не выбирается:
// интерактив определяется добавленными элементами (вкладка «Интерактив»).
// Восстановление фигур: блок теста подгоняется под слайд, карточки
// и числовая прямая возвращают свой сохранённый масштаб.
'use strict';

const MAX_SLIDES = 50;

var thumbCache = [];
var dragSrcIndex = null;

var PREVIEW_W = 128;
var PREVIEW_H = 72;
var PREVIEW_K = PREVIEW_W / BASE_W;

// Применяет сохранённый масштаб к восстановленному объекту
function applySavedScale(node, shapeData) {
    if (shapeData.scaleX) node.scaleX(shapeData.scaleX);
    if (shapeData.scaleY) node.scaleY(shapeData.scaleY);
}

function normalizeSlides(content) {
    if (!content || typeof content !== 'object') {
        return { slides: [{ shapes: [], gridVisible: false, type: 'test', background: null }], current: 0 };
    }
    if (Array.isArray(content.slides) && content.slides.length) {
        const slides = content.slides.map(s => ({
            shapes: Array.isArray(s.shapes) ? s.shapes : [],
            gridVisible: !!s.gridVisible,
            type: 'test',
            // Фон слайда: цвет или картинка; у старых сохранений его нет
            background: (s && s.background) || null
        }));
        let current = typeof content.current === 'number' ? content.current : 0;
        if (current < 0 || current >= slides.length) current = 0;
        return { slides: slides, current: current };
    }
    // Старый однослайдовый формат (миграция 800×600 уже применена в core.js)
    return {
        slides: [{ shapes: content.shapes || [], gridVisible: !!content.gridVisible,
                   type: 'test', background: null }],
        current: 0
    };
}


// Собирает визуальную часть зоны ответа (рамка + подпись).
// Используется при восстановлении из JSON.
function buildDropZoneVisual(zone, width, height, title) {
    zone.add(new Konva.Rect({
        x: 0, y: 0,
        width: width || 200,
        height: height || 120,
        stroke: '#94a3b8', strokeWidth: 2,
        dash: [8, 4], cornerRadius: 10,
        fill: 'rgba(148, 163, 184, 0.08)'
    }));
    zone.add(new Konva.Text({
        x: 0, y: 0,
        width: width || 200,
        height: height || 120,
        text: title || 'Корзина',
        align: 'center', verticalAlign: 'middle',
        fontSize: 16, fill: '#94a3b8'
    }));
}

function restoreShapes(shapes, targetLayer) {
    shapes.forEach(function (shapeData) {
        let shape;

        if (shapeData.type === 'quiz') {
            var quizGroup = createQuizBlock(shapeData);
            targetLayer.add(quizGroup);
            // Гарантия: даже если блок сохранён увеличенным (растянут
            // вручную в старой версии редактора) — вписываем в слайд
            fitQuizToCanvas(quizGroup);
            return;
        } else if (shapeData.type === 'drop-zone') {
            // Зона ответа — интерактив «Перетаскивание»
            var zone = new Konva.Group({
                x: shapeData.x || 0,
                y: shapeData.y || 0,
                rotation: shapeData.rotation || 0,
                draggable: !SHOW_MODE,
                name: 'drop-zone',
                id: 'zone-' + Date.now() + '-' + Math.round(Math.random() * 1000)
            });
            zone.setAttr('title', shapeData.title || '');
            zone.setAttr('correctAnswer', shapeData.correctAnswer || '');
            zone.setAttr('checkType', shapeData.checkType || 'value');
            buildDropZoneVisual(zone, shapeData.width, shapeData.height, shapeData.title);
            targetLayer.add(zone);
            return;
                } else if (shapeData.type === 'user-image') {
            // Загруженная учителем картинка: без имени — иллюстрация,
            // с именем (label) — перетаскиваемая карточка
            const uimg = new window.Image();
            uimg.onload = function () {
                const node = new Konva.Image({
                    x: shapeData.x || 0, y: shapeData.y || 0,
                    image: uimg,
                    width: shapeData.width || 150,
                    height: shapeData.height || 150,
                    rotation: shapeData.rotation || 0,
                    name: 'user-image',
                    id: 'user-image-' + Date.now() + '-' + Math.round(Math.random() * 1000),
                    draggable: !SHOW_MODE || !!(shapeData.label || '').trim()
                });
                node.setAttr('src', shapeData.src || '');
                if (shapeData.label) node.setAttr('label', shapeData.label);
                targetLayer.add(node);
                targetLayer.draw();
            };
            uimg.onerror = function () { console.warn('Не удалось загрузить картинку: ' + shapeData.src); };
            uimg.src = shapeData.src || '';
            return;

        } else if (shapeData.type === 'number-line') {
            var nl = createCustomNumberLine(shapeData.start, shapeData.end, shapeData.x, shapeData.y);
            if (nl) applySavedScale(nl, shapeData);
            return;
        } else if (shapeData.type === 'image') {
            const w = shapeData.width || 128;
            const h = shapeData.height || 128;
            if (shapeData.imageName === 'apple') addApple(shapeData.x, shapeData.y, w, h, shapeData.rotation || 0);
            else if (shapeData.imageName === 'star') addStar(shapeData.x, shapeData.y, w, h, shapeData.rotation || 0);
            return;
        } else if (shapeData.type === 'number-card') {
            var nc = addNumberCard(shapeData.number, shapeData.x, shapeData.y);
            if (nc) applySavedScale(nc, shapeData);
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
            shape.draggable(!SHOW_MODE);
            shape.scaleX(1); shape.scaleY(1);
            targetLayer.add(shape);
        }
    });
}

function renderSlide(index) {
    if (slideLayers[index]) return slideLayers[index];

    var slide = slidesData[index];
    var l = new Konva.Layer();
    stage.add(l);
    l.add(new Konva.Rect({ x: 0, y: 0, width: BASE_W, height: BASE_H, fill: '#ffffff', id: 'bg' }));

    // Фон слайда: цвет — прямо на bg, картинка — отдельным узлом под контентом
    if (slide.background) applySlideBackground(l, slide.background);

    slideLayers[index] = l;

    var prevLayer = layer;
    layer = l;
    restoreShapes(slide.shapes || [], l);
    if (slide.gridVisible) drawGrid(l);
    layer = prevLayer;

    if (SHOW_MODE) {
        l.getChildren().forEach(function (node) {
            if (node.id() !== 'bg' && node.id() !== 'grid-group' && node.id() !== 'bg-image') node.draggable(false);
        });
    }

    return l;
}

// === МИНИАТЮРЫ ===

function drawPreviewShape(d, l) {
    var k = PREVIEW_K;
    var x = (d.x || 0) * k;
    var y = (d.y || 0) * k;
    var pts = function (arr) {
        return (arr || []).map(function (v) { return v * k; });
    };

    switch (d.type) {
        case 'quiz': {
            // Блок теста: рамка, строка вопроса, полоски вариантов
            var qCount = Math.min(6, parseInt(d.optionsCount, 10) || 4);
            l.add(new Konva.Rect({
                x: x, y: y, width: 440 * k, height: 280 * k,
                fill: d.style && d.style.bgColor ? d.style.bgColor : '#ffffff',
                stroke: (d.style && d.style.noBorder) ? null : '#334155',
                strokeWidth: 1.5 * k,
                cornerRadius: 8 * k
            }));
            l.add(new Konva.Text({
                x: x + 10 * k, y: y + 8 * k, width: 420 * k,
                text: (d.question || 'Вопрос').slice(0, 40),
                fontSize: 12 * k,
                fill: (d.style && d.style.questionColor) || '#1e293b'
            }));
            for (var qi = 0; qi < qCount; qi++) {
                l.add(new Konva.Rect({
                    x: x + 10 * k, y: y + (44 + qi * 52) * k,
                    width: 420 * k, height: 40 * k,
                    fill: '#f1f5f9', stroke: '#cbd5e1',
                    strokeWidth: 1 * k, cornerRadius: 5 * k
                }));
            }
            // Зелёные точки у правильных вариантов (одна или несколько)
            var ca = Array.isArray(d.correctAnswers) && d.correctAnswers.length
                ? d.correctAnswers : [typeof d.correctIndex === 'number' ? d.correctIndex : 0];
            ca.forEach(function (ci) {
                l.add(new Konva.Circle({
                    x: x + 430 * k,
                    y: y + (44 + ci * 52 + 20) * k,
                    radius: 6 * k, fill: '#22c55e'
                }));
            });
            break;
        }
        case 'drop-zone':
            // Зона ответа: пунктирная рамка с подписью
            l.add(new Konva.Rect({
                x: x, y: y,
                width: (d.width || 200) * k, height: (d.height || 120) * k,
                stroke: '#94a3b8', strokeWidth: 1 * k,
                dash: [4, 2], cornerRadius: 6 * k,
                fill: 'rgba(148, 163, 184, 0.08)'
            }));
            l.add(new Konva.Text({
                x: x, y: y,
                width: (d.width || 200) * k, height: (d.height || 120) * k,
                text: d.title || 'Корзина',
                align: 'center', verticalAlign: 'middle',
                fontSize: 10 * k, fill: '#94a3b8'
            }));
            break;
        case 'user-image':
            // Загруженная картинка: заглушка с рамкой (ради скорости
            // само изображение в миниатюру не загружаем)
            l.add(new Konva.Rect({
                x: x, y: y,
                width: (d.width || 150) * k, height: (d.height || 150) * k,
                fill: '#dbeafe', stroke: '#3b82f6', strokeWidth: 1 * k,
                cornerRadius: 4 * k
            }));
            l.add(new Konva.Text({
                x: x, y: y,
                width: (d.width || 150) * k, height: (d.height || 150) * k,
                text: '🖼', align: 'center', verticalAlign: 'middle',
                fontSize: 16 * k, fill: '#3b82f6'
            }));
            break;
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
        case 'number-card': {
            var ck = (d.scaleX || 1);
            l.add(new Konva.Rect({
                x: x, y: y, width: 70 * k * ck, height: 70 * k * ck,
                fill: '#fde68a', stroke: '#d97706', strokeWidth: 1 * k,
                cornerRadius: 6 * k
            }));
            l.add(new Konva.Text({
                x: x, y: y + 20 * k * ck, width: 70 * k * ck, align: 'center',
                text: String(d.number !== undefined ? d.number : ''),
                fontSize: 28 * k * ck, fill: '#1e293b'
            }));
            break;
        }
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
        case 'table': {
            var tw = (d.cols || 3) * 80, th = (d.rows || 3) * 40;
            l.add(new Konva.Rect({
                x: x, y: y, width: tw * k, height: th * k,
                fill: '#ffffff', stroke: '#334155', strokeWidth: 1.5 * k
            }));
            for (var ci2 = 1; ci2 < (d.cols || 3); ci2++) {
                l.add(new Konva.Line({
                    points: [x + ci2 * 80 * k, y, x + ci2 * 80 * k, y + th * k],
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
}

function buildPreview(shapes, gridOn, background) {
    var tempDiv = document.createElement('div');
    tempDiv.style.cssText = 'position:absolute;left:-9999px;top:0;';
    document.body.appendChild(tempDiv);

    var st = new Konva.Stage({ container: tempDiv, width: PREVIEW_W, height: PREVIEW_H });
    var l = new Konva.Layer();
    st.add(l);
    l.add(new Konva.Rect({
        x: 0, y: 0, width: PREVIEW_W, height: PREVIEW_H,
        fill: (background && background.type === 'color') ? background.value : '#ffffff'
    }));

    if (gridOn) {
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

        var preview = document.createElement('div');
        preview.className = 'slide-thumb-preview';
        var url = thumbCache[i];
        if (!url) {
            if (i === currentSlideIndex && slideLayers[i]) {
                url = slideLayers[i].toDataURL({ pixelRatio: PREVIEW_K });
            } else {
                url = buildPreview(s.shapes, s.gridVisible, s.background);
            }
            thumbCache[i] = url;
        }
        preview.style.backgroundImage = 'url(' + url + ')';
        div.appendChild(preview);

        var label = document.createElement('span');
        label.className = 'slide-thumb-label';
        label.textContent = 'Слайд ' + (i + 1);
        div.appendChild(label);

        var dup = document.createElement('button');
        dup.className = 'slide-thumb-dup';
        dup.textContent = '⧉';
        dup.title = 'Дублировать слайд';
        dup.addEventListener('click', function (e) {
            e.stopPropagation();
            duplicateSlide(i);
        });
        div.appendChild(dup);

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

function resetSlideLayers() {
    if (transformer && transformer.getLayer()) transformer.remove();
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
    showSlide(index + 1);
}

function moveSlide(from, to) {
    if (SHOW_MODE) return;
    if (!slidesData || from === to) return;
    if (from < 0 || from >= slidesData.length || to < 0 || to >= slidesData.length) return;

    var item = slidesData.splice(from, 1)[0];
    slidesData.splice(to, 0, item);

    resetSlideLayers();
    currentSlideIndex = to;
    showSlide(to);
}

function deleteSlide(index) {
    if (SHOW_MODE) return;
    if (!slidesData || index < 0 || index >= slidesData.length) return;

    var shapes = slidesData[index].shapes || [];

    if (slidesData.length === 1) {
        if (shapes.length === 0) return;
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
    showSlide(index < slidesData.length ? index : slidesData.length - 1);
}

function showSlide(index) {
    if (!slidesData || index < 0 || index >= slidesData.length) return;

    var oldLayer = slideLayers[currentSlideIndex];
    if (oldLayer && currentSlideIndex !== index) {
        slidesData[currentSlideIndex].shapes = collectShapesFromLayer(oldLayer);
        slidesData[currentSlideIndex].gridVisible = !!oldLayer.findOne('#grid-group');
        oldLayer.visible(false);
    }

    currentSlideIndex = index;
    var l = renderSlide(index);
    l.visible(true);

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

// === СОЗДАНИЕ СЛАЙДОВ ===

// Тип слайда больше не выбирается: все слайды создаются одинаковыми,
// интерактив задаётся добавленными элементами (вкладка «Интерактив»).
// В поле type пишем 'test' — для совместимости со старой логикой тестов.
function addSlide() {
    if (SHOW_MODE) return;
    if (!slidesData) return;
    if (slidesData.length >= MAX_SLIDES) { alert('Максимум 50 слайдов.'); return; }

    slidesData[currentSlideIndex].shapes = collectShapesFromLayer(layer);
    slidesData[currentSlideIndex].gridVisible = !!gridShape;

    slidesData.push({ shapes: [], gridVisible: false, type: 'test' });
    showSlide(slidesData.length - 1);
}

function initSlides() {
    var norm = normalizeSlides(migrateContent(SAVED_CONTENT));
    slidesData = norm.slides;

    showSlide(norm.current);

    if (!SHOW_MODE) {
        var btn = document.querySelector('.btn-new-slide');
        if (btn) btn.addEventListener('click', function () { addSlide(); });
    }
}
