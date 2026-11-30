// 05-save.js — сохранение в базу, очистка, уведомление
'use strict';

function saveCanvas() {
    const shapes = [];
    layer.getChildren().forEach(node => {
        if (node === transformer || node.id() === 'bg' || node.id() === 'grid-group') return;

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
            // Храним число как текст — так сохраняются дроби (3,5) и отрицательные
            if (texts.length > 0) basicData.number = texts[0].text();
        } else if (node.id() && String(node.id()).startsWith('fraction-')) {
            basicData.type = 'fraction';
            let topNode = node.findOne('.frac-top'); let bottomNode = node.findOne('.frac-bottom');
            if (topNode) basicData.top = parseInt(topNode.text()); if (bottomNode) basicData.bottom = parseInt(bottomNode.text());
            basicData.scaleX = sx; basicData.scaleY = sy;
        } else if (node.id() && String(node.id()).startsWith('table-')) {
            basicData.type = 'table';
            basicData.scaleX = sx; basicData.scaleY = sy;

            const cellNodes = node.find('.cell-text');

            // Размеры считаем по атрибутам ячеек (getAttr, а не свойства!)
            basicData.rows = 0; basicData.cols = 0;
            cellNodes.forEach(cell => {
                const ri = cell.getAttr('rowIndex') || 0;
                const ci = cell.getAttr('colIndex') || 0;
                if (ri + 1 > basicData.rows) basicData.rows = ri + 1;
                if (ci + 1 > basicData.cols) basicData.cols = ci + 1;
            });

            // Матрица ячеек с текстом и стилями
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
            basicData.type = 'image'; basicData.imageName = node.name(); basicData.width = node.width() * sx; basicData.height = node.height() * sy;
        } else if (node.getClassName() === 'Text' && node.name() === 'math-symbol') {
            basicData.type = 'math-symbol'; basicData.symbol = node.text(); basicData.fontSize = node.fontSize() * sx;
            // Цвет и выравнивание символа — иначе после перезагрузки он станет чёрным
            basicData.fill = node.fill(); basicData.align = node.align();
        } else if (node.getClassName() === 'Rect') {
            basicData.width = node.width() * sx; basicData.height = node.height() * sy;
            basicData.fill = node.fill(); basicData.stroke = node.stroke(); basicData.strokeWidth = node.strokeWidth(); basicData.cornerRadius = node.cornerRadius();
        } else if (node.getClassName() === 'Circle') {
            basicData.radius = node.radius() * sx; basicData.fill = node.fill(); basicData.stroke = node.stroke(); basicData.strokeWidth = node.strokeWidth();
        } else if (node.getClassName() === 'Text') {
            basicData.text = node.text(); basicData.fontSize = node.fontSize() * sx; basicData.fontFamily = node.fontFamily();
            basicData.fill = node.fill(); basicData.width = node.width() * sx; basicData.align = node.align();
        } else if (node.name() === 'freehand') {
            // Нарисованные от руки линии — до общей ветки Line, иначе потеряют признак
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

    const payload = { content: { shapes: shapes, gridVisible: !!gridShape, version: 8 } };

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
    .then(data => { if (data.success) showToast('Сохранено!'); else alert('Ошибка: ' + (data.error || 'неизвестная ошибка')); })
    .catch(error => { console.error(error); alert('Ошибка: ' + error.message); });
}

function clearCanvas() {
    if (confirm('Вы уверены, что хотите удалить всё с холста?')) {
        layer.getChildren().slice().forEach(node => {
            if (node.id() !== 'bg' && node.id() !== 'grid-group' && node !== transformer) node.destroy();
        });
        transformer.nodes([]); hideProperties(); layer.draw();
    }
}

function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message || 'Сохранено!';
    toast.classList.add('show');
    setTimeout(() => { toast.classList.remove('show'); }, 3000);
}
