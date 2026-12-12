// properties.js — панель свойств объектов и ячеек таблицы.
// Панель есть только в редакторе; в режиме показа этот файл
// безопасно грузится, но подписки на элементы не создаются.
'use strict';

function showProperties(node) {
    const panel = document.getElementById('propertiesPanel');
    const textProps = document.getElementById('text-props');
    const shapeProps = document.getElementById('shape-props');
    const cellProps = document.getElementById('cell-props');

    panel.classList.add('active');
    selectedObject = node;
    cellProps.style.display = 'none';

    if (node.getClassName() === 'Text') {
        textProps.style.display = 'block';
        shapeProps.style.display = 'none';
        document.getElementById('propFontSize').value = node.fontSize();
        document.getElementById('propColor').value = node.fill();
        document.getElementById('propWidth').value = node.width();
        document.getElementById('propAlign').value = node.align();
    }
    else if (node.getClassName() === 'Rect' || node.getClassName() === 'Circle' || node.getClassName() === 'Line' || node.getClassName() === 'Arrow') {
        textProps.style.display = 'none';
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
    } else {
        textProps.style.display = 'none';
        shapeProps.style.display = 'none';
    }
}

// Свойства ячейки таблицы
function showCellProperties(node) {
    selectedObject = node;
    const panel = document.getElementById('propertiesPanel');
    document.getElementById('text-props').style.display = 'none';
    document.getElementById('shape-props').style.display = 'none';
    document.getElementById('cell-props').style.display = 'block';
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
}
