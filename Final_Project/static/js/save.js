// save.js — сериализация слоя, сохранение ВСЕХ слайдов в базу,
// очистка текущего слайда, запуск показа, всплывающее уведомление.
'use strict';

// Собирает данные фигур слоя. Пропускает фон, сетку и трансформер.
function collectShapesFromLayer(targetLayer) {
    const shapes = [];
    targetLayer.getChildren().forEach(node => {
        if (node === transformer || node.id() === 'bg' || node.id() === 'grid-group' || node.id() === 'bg-image') return;

        // Блок теста — сериализуем целиком через quiz.js
        if (node.name && node.name() === 'quiz-block') {
            shapes.push(serializeQuiz(node));
            return;
        }

        // Зона ответа — интерактив «Перетаскивание»
        if (node.name && node.name() === 'drop-zone') {
            const zrect = node.findOne('Rect');
            shapes.push({
                type: 'drop-zone',
                x: node.x(), y: node.y(), rotation: node.rotation(),
                width: zrect ? zrect.width() * node.scaleX() : 200,
                height: zrect ? zrect.height() * node.scaleY() : 120,
                title: node.getAttr('title') || '',
                correctAnswer: node.getAttr('correctAnswer') || '',
                checkType: node.getAttr('checkType') || 'value'
            });
            return;
        }

        const basicData = {
            type: node.getClassName().toLowerCase(),
            x: node.x(), y: node.y(), rotation: node.rotation(),
        };

        let sx = node.scaleX(); let sy = node.scaleY();

        if (node.id() && String(node.id()).startsWith('number-line-')) {
            basicData.type = 'number-line';
            let texts = node.find('Text');
            if (texts.length > 0) {
                basicData.start = parseInt(texts[0].text());
                basicData.end = parseInt(texts[texts.length - 1].text());
            }
        } else if (node.id() && String(node.id()).startsWith('number-card-')) {
            basicData.type = 'number-card';
            let texts = node.find('Text');
            if (texts.length > 0) basicData.number = texts[0].text();
            // Масштаб карточки (растягивание трансформером) — сохраняем,
            // иначе в показе карточка вернётся к исходному размеру
            basicData.scaleX = sx; basicData.scaleY = sy;
        } else if (node.id() && String(node.id()).startsWith('fraction-')) {
            basicData.type = 'fraction';
            let topNode = node.findOne('.frac-top'); let bottomNode = node.findOne('.frac-bottom');
            if (topNode) basicData.top = parseInt(topNode.text());
            if (bottomNode) basicData.bottom = parseInt(bottomNode.text());
            basicData.scaleX = sx; basicData.scaleY = sy;
        } else if (node.id() && String(node.id()).startsWith('table-')) {
            basicData.type = 'table';
            basicData.scaleX = sx; basicData.scaleY = sy;

            const cellNodes = node.find('.cell-text');

            basicData.rows = 0; basicData.cols = 0;
            cellNodes.forEach(cell => {
                const ri = cell.getAttr('rowIndex') || 0;
                const ci = cell.getAttr('colIndex') || 0;
                if (ri + 1 > basicData.rows) basicData.rows = ri + 1;
                if (ci + 1 > basicData.cols) basicData.cols = ci + 1;
            });

            let cells = [];
            for (let ri = 0; ri < basicData.rows; ri++) {
                cells.push([]);
                for (let ci = 0; ci < basicData.cols; ci++) cells[ri].push('');
            }
            cellNodes.forEach(cell => {
                const ri = cell.getAttr('rowIndex');
                const ci = cell.getAttr('colIndex');
                if (ri !== undefined && ci !== undefined) {
                    cells[ri][ci] = {
                        t: cell.text(),
                        fs: cell.fontSize(),
                        fill: cell.fill(),
                        style: cell.fontStyle(),
                        bg: cell.getAttr('cellBgFill') || 'transparent'
                    };
                }
            });
            basicData.cells = cells;
        } else if (node.getClassName() === 'Image') {
            const isUser = node.name() === 'user-image';
            basicData.type = isUser ? 'user-image' : 'image';
            basicData.imageName = node.name();
            basicData.width = node.width() * sx; basicData.height = node.height() * sy;
            if (isUser) {
                basicData.src = node.getAttr('src') || '';
                const lbl = (node.getAttr('label') || '').trim();
                if (lbl) basicData.label = lbl;
            }
        } else if (node.getClassName() === 'Text' && node.name() === 'math-symbol') {
            basicData.type = 'math-symbol'; basicData.symbol = node.text(); basicData.fontSize = node.fontSize() * sx;
            basicData.fill = node.fill(); basicData.align = node.align();
        } else if (node.getClassName() === 'Rect') {
            basicData.width = node.width() * sx; basicData.height = node.height() * sy;
            basicData.fill = node.fill(); basicData.stroke = node.stroke(); basicData.strokeWidth = node.strokeWidth();
        } else if (node.getClassName() === 'Circle') {
            basicData.radius = node.radius() * sx; basicData.fill = node.fill(); basicData.stroke = node.stroke(); basicData.strokeWidth = node.strokeWidth();
        } else if (node.getClassName() === 'Text') {
            basicData.text = node.text(); basicData.fontSize = node.fontSize() * sx;
            basicData.fill = node.fill(); basicData.width = node.width() * sx; basicData.align = node.align();
        } else if (node.name() === 'freehand') {
            basicData.type = 'freehand';
            basicData.points = node.points().map(p => p * sx);
            basicData.stroke = node.stroke();
            basicData.strokeWidth = node.strokeWidth();
        } else if (node.getClassName() === 'Line') {
            basicData.points = node.points().map(p => p * sx); basicData.stroke = node.stroke(); basicData.strokeWidth = node.strokeWidth();
            if (node.closed()) {
                basicData.closed = true;
                basicData.fill = node.fill();
            }
        } else if (node.getClassName() === 'Arrow') {
            basicData.points = node.points().map(p => p * sx); basicData.stroke = node.stroke(); basicData.strokeWidth = node.strokeWidth(); basicData.fill = node.fill();
        }
        shapes.push(basicData);
    });
    return shapes;
}

function saveCanvas(afterSave) {
    if (!slidesData) { if (afterSave) afterSave(); return; }

    // Фиксируем текущий слайд, затем отправляем весь проект
    slidesData[currentSlideIndex].shapes = collectShapesFromLayer(layer);
    slidesData[currentSlideIndex].gridVisible = !!gridShape;

    // version проставляет сервер — клиент не отправляет версию
    const payload = { content: { current: currentSlideIndex, slides: slidesData } };

    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';

    fetch(window.SAVE_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': csrfToken
        },
        body: JSON.stringify(payload)
    })
    .then(response => {
        if (!response.ok) throw new Error('Ошибка сервера: ' + response.status);
        return response.json();
    })
    .then(data => {
        if (data.success) {
            showToast('Сохранено!');
            if (afterSave) afterSave();
        } else {
            alert('Ошибка: ' + (data.error || 'неизвестная ошибка'));
        }
    })
    .catch(error => { console.error(error); alert('Ошибка: ' + error.message); });
}

// Запуск показа: открываем модальное окно выбора стартового слайда.
// Сохранение происходит после выбора — чтобы показ увидел свежие правки.
function startShow() {
    var modal = document.getElementById('showStartModal');
    if (!modal) { // страховка: если модалки нет, запускаем с первого
        saveCanvas(function () {
            window.location.href = window.SHOW_URL + '?slide=1';
        });
        return;
    }

    var currentBtn = document.getElementById('showStartCurrent');
    var hint = document.getElementById('showStartCurrentHint');

    // Если слайд один, оба пункта ведут на первый — пункт «с текущего» прячем
    if (slidesData && slidesData.length > 1 && currentBtn) {
        currentBtn.style.display = '';
        if (hint) hint.textContent = 'Слайд ' + (currentSlideIndex + 1) + ' из ' + slidesData.length;
    } else if (currentBtn) {
        currentBtn.style.display = 'none';
    }

    modal.style.display = 'flex';
}

function closeShowStartModal() {
    var modal = document.getElementById('showStartModal');
    if (modal) modal.style.display = 'none';
}

// Общий запуск: сохранить проект и перейти в показ с нужного слайда
function launchShow(slideNumber) {
    closeShowStartModal();
    saveCanvas(function () {
        window.location.href = window.SHOW_URL + '?slide=' + slideNumber;
    });
}

// «С текущего слайда» — берём индекс активного слайда в момент клика
function launchShowCurrent() {
    launchShow(currentSlideIndex + 1);
}

// Очищает ТЕКУЩИЙ слайд
function clearCanvas() {
    if (confirm('Вы уверены, что хотите удалить всё с этого слайда?')) {
        layer.getChildren().slice().forEach(node => {
            if (node.id() !== 'bg' && node.id() !== 'grid-group' && node !== transformer) node.destroy();
        });
        transformer.nodes([]); hideProperties(); layer.draw();
        slidesData[currentSlideIndex].shapes = [];
    }
}

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message || 'Сохранено!';
    toast.classList.add('show');
    setTimeout(() => { toast.classList.remove('show'); }, 3000);
}
