// properties.js — панель свойств объектов и ячеек таблицы, свойства
// зоны ответа, загруженных картинок и фона слайда.
// Панель есть только в редакторе; в режиме показа этот файл
// безопасно грузится, но подписки на элементы не создаются.
'use strict';

// Показывает поле ответа или выпадающий список картинок
// в зависимости от типа проверки зоны
function updateDzAnswerVisibility(checkType) {
    const isImageCheck = checkType === 'image';
    const answerRow = document.getElementById('dzAnswerRow');
    const imageRow = document.getElementById('dzAnswerImageRow');
    if (answerRow) answerRow.style.display = isImageCheck ? 'none' : '';
    if (imageRow) imageRow.style.display = isImageCheck ? '' : 'none';
}

// Заполняет выпадающий список «Правильная картинка»: встроенные
// apple/star + все именованные картинки текущего слоя.
// Список пересобирается каждый раз при выборе зоны — поэтому
// удаление картинки или её имени автоматически убирает её из списка.
function refreshDzImageOptions(zone) {
    const select = document.getElementById('dzAnswerImage');
    if (!select) return;
    let prev = zone ? (zone.getAttr('correctAnswer') || '') : select.value;

    // Старые сохранения хранили путь к файлу — переводим на имя картинки
    if (prev && prev.indexOf('/static/uploads') === 0 && layer) {
        const match = layer.find('.user-image').find(n => (n.getAttr('src') || '') === prev);
        if (match && match.getAttr('label')) prev = match.getAttr('label');
    }

    const seen = {};
    let html = '<option value="apple">Яблоко 🍎</option>' +
               '<option value="star">Звезда ⭐</option>';
    if (layer) {
        layer.find('.user-image').forEach(n => {
            const label = (n.getAttr('label') || '').trim();
            if (!label) return;
            const key = label.toLowerCase();
            if (seen[key]) return; // одинаковые имена не дублируем
            seen[key] = true;
            html += '<option value="' + label.replace(/"/g, '&quot;') + '">' + label + '</option>';
        });
    }
    select.innerHTML = html;

    select.value = prev;
    if (select.value !== prev) select.value = 'apple'; // ответа нет в списке
}

function showProperties(node) {
    const panel = document.getElementById('propertiesPanel');
    const textProps = document.getElementById('text-props');
    const shapeProps = document.getElementById('shape-props');
    const cellProps = document.getElementById('cell-props');
    const groupProps = document.getElementById('group-props');
    const quizProps = document.getElementById('quiz-props');
    const dzProps = document.getElementById('dropZoneProps');
    const userImageProps = document.getElementById('userImageProps');

    panel.classList.add('active');
    selectedObject = node;

    textProps.style.display = 'none';
    shapeProps.style.display = 'none';
    cellProps.style.display = 'none';
    if (groupProps) groupProps.style.display = 'none';
    if (quizProps) quizProps.style.display = 'none';
    if (dzProps) dzProps.style.display = 'none';
    if (userImageProps) userImageProps.style.display = 'none';
    const hint = document.getElementById('noSelectionHint');
    if (hint) hint.style.display = 'none';

    if (node.getClassName() === 'Text') {
        textProps.style.display = 'block';
        document.getElementById('propFontSize').value = node.fontSize();
        document.getElementById('propColor').value = node.fill();
        document.getElementById('propWidth').value = node.width();
        document.getElementById('propAlign').value = node.align();

        // Жирный / курсив (у ячеек таблицы — свои галочки в cell-props)
        const fstyle = node.fontStyle() || 'normal';
        document.getElementById('propBold').checked = fstyle.indexOf('bold') !== -1;
        document.getElementById('propItalic').checked = fstyle.indexOf('italic') !== -1;
    }
    else if (node.getClassName() === 'Rect' || node.getClassName() === 'Circle' || node.getClassName() === 'Line' || node.getClassName() === 'Arrow') {
        shapeProps.style.display = 'block';

        // Для замкнутых линий и фигур показываем заливку
        if (node.getClassName() === 'Line' || node.getClassName() === 'Arrow') {
            if (node.closed()) {
                document.getElementById('propFill').value = node.fill() || '#000000';
                document.getElementById('propFill').disabled = false;
            } else {
                document.getElementById('propFill').value = '#000000';
                document.getElementById('propFill').disabled = true; // У простой линии нет заливки
            }
            document.getElementById('propStroke').value = node.stroke() || '#000000';
        } else {
            document.getElementById('propFill').value = node.fill();
            document.getElementById('propStroke').value = node.stroke();
            document.getElementById('propFill').disabled = false;
        }
    }
    else if (node.getClassName() === 'Image') {
        // Загруженная учителем картинка: имя файла + имя-роль
        if (node.name && node.name() === 'user-image' && userImageProps) {
            userImageProps.style.display = 'block';
            document.getElementById('imgName').value = node.getAttr('label') || '';
            const src = node.getAttr('src') || '';
            document.getElementById('imgFileName').textContent = src.split('/').pop() || 'картинка';
        }
    }
    else if (node.getClassName() === 'Group') {
        // Составной объект: карточка, дробь, числовая прямая, зона ответа.
        // Растягивается за угловые точки трансформера, удаляется кнопкой ниже.
        if (node.name && node.name() === 'drop-zone') {
            // Свойства зоны ответа: название, правильный ответ, тип проверки
            if (dzProps) dzProps.style.display = 'block';
            const checkType = node.getAttr('checkType') || 'value';
            document.getElementById('dzTitle').value = node.getAttr('title') || '';
            document.getElementById('dzCheckType').value = checkType;
            updateDzAnswerVisibility(checkType);
            if (checkType === 'image') {
                refreshDzImageOptions(node);
            } else {
                document.getElementById('dzAnswer').value = node.getAttr('correctAnswer') || '';
            }
        } else {
            if (groupProps) groupProps.style.display = 'block';
        }
    }
}

// Свойства ячейки таблицы
function showCellProperties(node) {
    selectedObject = node;
    const panel = document.getElementById('propertiesPanel');
    const groupProps = document.getElementById('group-props');
    const quizProps = document.getElementById('quiz-props');
    const dzProps = document.getElementById('dropZoneProps');
    const userImageProps = document.getElementById('userImageProps');
    const hint = document.getElementById('noSelectionHint');
    document.getElementById('text-props').style.display = 'none';
    document.getElementById('shape-props').style.display = 'none';
    document.getElementById('cell-props').style.display = 'block';
    if (groupProps) groupProps.style.display = 'none';
    if (quizProps) quizProps.style.display = 'none';
    if (dzProps) dzProps.style.display = 'none';
    if (userImageProps) userImageProps.style.display = 'none';
    if (hint) hint.style.display = 'none';
    panel.classList.add('active');

    document.getElementById('cellFontSize').value = node.fontSize();
    document.getElementById('cellColor').value = node.fill();

    const style = node.fontStyle() || 'normal';
    document.getElementById('cellBold').checked = style.indexOf('bold') !== -1;
    document.getElementById('cellItalic').checked = style.indexOf('italic') !== -1;

    const bgFill = node.getAttr('cellBgFill') || 'transparent';
    document.getElementById('cellBg').value = bgFill === 'transparent' ? '#ffffff' : bgFill;
    document.getElementById('cellNoBg').checked = bgFill === 'transparent';
}

function isCellSelected() {
    return selectedObject && selectedObject.name && selectedObject.name() === 'cell-text';
}

function hideProperties() {
    document.getElementById('propertiesPanel').classList.remove('active');
    document.getElementById('cell-props').style.display = 'none';
    const groupProps = document.getElementById('group-props');
    if (groupProps) groupProps.style.display = 'none';
    const quizProps = document.getElementById('quiz-props');
    if (quizProps) quizProps.style.display = 'none';
    const dzProps = document.getElementById('dropZoneProps');
    if (dzProps) dzProps.style.display = 'none';
    const userImageProps = document.getElementById('userImageProps');
    if (userImageProps) userImageProps.style.display = 'none';
    const hint = document.getElementById('noSelectionHint');
    if (hint) hint.style.display = '';
    selectedObject = null;
}

function deleteSelected() {
    if (selectedObject) {
        if (isCellSelected()) {
            // Ячейку не удаляем (сломается сетка) — очищаем её текст
            selectedObject.text('');
        } else {
            selectedObject.destroy();
        }
        transformer.nodes([]);
        hideProperties();
        layer.draw();
        if (typeof renderThumbnails === 'function') renderThumbnails();
    }
}

// --- Обработчики изменений (панель свойств есть только в редакторе) ---
// В режиме показа панели нет, поэтому всё подписываем только если она существует
if (document.getElementById('propertiesPanel')) {

    // --- Обработчики изменения свойств текста ---
    document.getElementById('propFontSize').addEventListener('input', function(e) {
        if (selectedObject && selectedObject.getClassName() === 'Text' && !isCellSelected()) {
            selectedObject.fontSize(parseInt(e.target.value) || 20);
            layer.draw();
        }
    });
    document.getElementById('propColor').addEventListener('input', function(e) {
        if (selectedObject && selectedObject.getClassName() === 'Text' && !isCellSelected()) {
            selectedObject.fill(e.target.value);
            layer.draw();
        }
    });
    document.getElementById('propWidth').addEventListener('input', function(e) {
        if (selectedObject && selectedObject.getClassName() === 'Text' && !isCellSelected()) {
            selectedObject.width(parseInt(e.target.value) || 200);
            layer.draw();
        }
    });
    document.getElementById('propAlign').addEventListener('change', function(e) {
        if (selectedObject && selectedObject.getClassName() === 'Text' && !isCellSelected()) {
            selectedObject.align(e.target.value);
            layer.draw();
        }
    });

    // --- Жирный / курсив для обычного текста ---
    document.getElementById('propBold').addEventListener('change', updateTextStyle);
    document.getElementById('propItalic').addEventListener('change', updateTextStyle);

    function updateTextStyle() {
        if (!selectedObject || selectedObject.getClassName() !== 'Text' || isCellSelected()) return;
        const bold = document.getElementById('propBold').checked;
        const italic = document.getElementById('propItalic').checked;
        let style = 'normal';
        if (bold && italic) style = 'bold italic';
        else if (bold) style = 'bold';
        else if (italic) style = 'italic';
        selectedObject.fontStyle(style);
        layer.draw();
    }

    document.getElementById('propFill').addEventListener('input', function(e) {
        if (selectedObject) {
            if (selectedObject.getClassName() === 'Rect' || selectedObject.getClassName() === 'Circle') {
                selectedObject.fill(e.target.value);
            } else if (selectedObject.getClassName() === 'Line' && selectedObject.closed()) {
                selectedObject.fill(e.target.value);
            }
            layer.draw();
        }
    });
    document.getElementById('propStroke').addEventListener('input', function(e) {
        if (selectedObject && (selectedObject.getClassName() === 'Rect' || selectedObject.getClassName() === 'Circle' || selectedObject.getClassName() === 'Line' || selectedObject.getClassName() === 'Arrow')) {
            selectedObject.stroke(e.target.value);
            layer.draw();
        }
    });

    // --- Обработчики свойств ячейки ---
    document.getElementById('cellFontSize').addEventListener('input', function(e) {
        if (isCellSelected()) {
            selectedObject.fontSize(parseInt(e.target.value) || 20);
            layer.draw();
        }
    });
    document.getElementById('cellColor').addEventListener('input', function(e) {
        if (isCellSelected()) {
            selectedObject.fill(e.target.value);
            layer.draw();
        }
    });
    document.getElementById('cellBold').addEventListener('change', updateCellStyle);
    document.getElementById('cellItalic').addEventListener('change', updateCellStyle);
    document.getElementById('cellBg').addEventListener('input', applyCellBg);
    document.getElementById('cellNoBg').addEventListener('change', applyCellBg);

    function updateCellStyle() {
        if (!isCellSelected()) return;
        const bold = document.getElementById('cellBold').checked;
        const italic = document.getElementById('cellItalic').checked;
        let style = 'normal';
        if (bold && italic) style = 'bold italic';
        else if (bold) style = 'bold';
        else if (italic) style = 'italic';
        selectedObject.fontStyle(style);
        layer.draw();
    }

    function applyCellBg() {
        if (!isCellSelected()) return;
        const noBg = document.getElementById('cellNoBg').checked;
        const color = document.getElementById('cellBg').value;
        const fill = noBg ? 'transparent' : color;
        selectedObject.setAttr('cellBgFill', fill);

        // Обновляем прямоугольник-подложку этой ячейки
        const g = selectedObject.getParent();
        const ri = selectedObject.getAttr('rowIndex');
        const ci = selectedObject.getAttr('colIndex');
        g.find('.cell-bg').forEach(bgRect => {
            if (bgRect.getAttr('rowIndex') === ri && bgRect.getAttr('colIndex') === ci) {
                bgRect.fill(fill);
            }
        });
        layer.draw();
    }

    // ============================================================
    // === ЗОНА ОТВЕТА (интерактив «Перетаскивание») ===
    // ============================================================

    // Обновление свойств зоны при вводе в поля панели
    function updateDropZoneProps() {
        if (!selectedObject || !selectedObject.name || selectedObject.name() !== 'drop-zone') return;
        const checkType = document.getElementById('dzCheckType').value;
        // При проверке по картинке ответ берём из выпадающего списка,
        // в остальных случаях — из текстового поля
        const answer = checkType === 'image'
            ? document.getElementById('dzAnswerImage').value
            : document.getElementById('dzAnswer').value;
        updateDzAnswerVisibility(checkType);

        selectedObject.setAttr('title', document.getElementById('dzTitle').value);
        selectedObject.setAttr('correctAnswer', answer);
        selectedObject.setAttr('checkType', checkType);
        // Подпись на самой зоне
        const label = selectedObject.findOne('Text');
        if (label) {
            label.text(selectedObject.getAttr('title') || 'Корзина');
            layer.draw();
        }
        if (typeof renderThumbnails === 'function') renderThumbnails();
    }

    const dzTitle = document.getElementById('dzTitle');
    const dzAnswer = document.getElementById('dzAnswer');
    const dzAnswerImage = document.getElementById('dzAnswerImage');
    const dzCheckType = document.getElementById('dzCheckType');
    if (dzTitle) dzTitle.addEventListener('input', updateDropZoneProps);
    if (dzAnswer) dzAnswer.addEventListener('input', updateDropZoneProps);
    if (dzAnswerImage) dzAnswerImage.addEventListener('change', updateDropZoneProps);
    if (dzCheckType) dzCheckType.addEventListener('change', updateDropZoneProps);

    // Создание зоны ответа на холсте
    function addDropZone() {
        const W = 200, H = 120;
        const group = new Konva.Group({
            x: 120 + Math.round(Math.random() * 80),
            y: 120 + Math.round(Math.random() * 80),
            draggable: true,
            name: 'drop-zone',
            id: 'zone-' + Date.now()
        });
        group.setAttr('title', 'Корзина');
        group.setAttr('correctAnswer', '');
        group.setAttr('checkType', 'value');

        group.add(new Konva.Rect({
            x: 0, y: 0, width: W, height: H,
            stroke: '#94a3b8', strokeWidth: 2,
            dash: [8, 4], cornerRadius: 10,
            fill: 'rgba(148, 163, 184, 0.08)'
        }));
        group.add(new Konva.Text({
            x: 0, y: 0, width: W, height: H,
            text: 'Корзина',
            align: 'center', verticalAlign: 'middle',
            fontSize: 16, fill: '#94a3b8'
        }));

        layer.add(group);
        layer.draw();
        if (typeof renderThumbnails === 'function') renderThumbnails();
        if (typeof showProperties === 'function') showProperties(group);
    }

    const addDropZoneBtn = document.getElementById('addDropZoneBtn');
    if (addDropZoneBtn) addDropZoneBtn.addEventListener('click', addDropZone);

    // ============================================================
    // === ЗАГРУЖЕННЫЕ КАРТИНКИ И ФОН СЛАЙДА ===
    // ============================================================

    // Имя картинки: непустое имя делает её перетаскиваемой карточкой
    const imgName = document.getElementById('imgName');
    if (imgName) imgName.addEventListener('input', function () {
        if (!selectedObject || !selectedObject.name || selectedObject.name() !== 'user-image') return;
        selectedObject.setAttr('label', imgName.value.trim());
    });

    // Кнопка загрузки иллюстрации
    const uploadImageBtn = document.getElementById('uploadImageBtn');
    if (uploadImageBtn) uploadImageBtn.addEventListener('click', function () {
        if (typeof uploadUserImage === 'function') uploadUserImage();
    });

    // Фон слайда: цвет, картинка, сброс
    const bgColor = document.getElementById('bgColor');
    if (bgColor) bgColor.addEventListener('input', function (e) {
        if (typeof setSlideBackgroundColor === 'function') setSlideBackgroundColor(e.target.value);
    });
    const bgUploadBtn = document.getElementById('bgUploadBtn');
    if (bgUploadBtn) bgUploadBtn.addEventListener('click', function () {
        if (typeof uploadSlideBackground === 'function') uploadSlideBackground();
    });
    const bgResetBtn = document.getElementById('bgResetBtn');
    if (bgResetBtn) bgResetBtn.addEventListener('click', function () {
        if (typeof resetSlideBackground === 'function') resetSlideBackground();
    });
}
