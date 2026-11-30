// 06-modals.js — модальные окна: дробь, таблица, прямая, карточка с числом
'use strict';

// --- Дробь / целое число ---
function showFractionModal() {
    const modal = document.createElement('div');
    modal.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000;';
    modal.innerHTML = `
        <div style="background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.2); width: 300px;">
            <h3 style="margin-top: 0; color: #1e293b; margin-bottom: 15px; text-align: center;">Создание числа</h3>
            <div style="display: flex; gap: 10px; margin-bottom: 15px;">
                <button type="button" onclick="switchFractionMode('whole')" id="btn-mode-whole" style="flex: 1; padding: 8px; background: #f1f5f9; color: #1e293b; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Целое</button>
                <button type="button" onclick="switchFractionMode('fraction')" id="btn-mode-fraction" style="flex: 1; padding: 8px; background: #2563eb; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Дробь</button>
            </div>
            <div id="fraction-fields">
                <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Числитель (сверху)</label>
                <input type="number" id="fracTop" value="1" style="width: 100%; padding: 8px; margin-bottom: 15px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box;">
                <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Знаменатель (снизу)</label>
                <input type="number" id="fracBottom" value="2" style="width: 100%; padding: 8px; margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box;">
            </div>
            <div id="whole-fields" style="display: none;">
                <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Целое число</label>
                <input type="number" id="wholeNumber" value="5" style="width: 100%; padding: 8px; margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box;">
            </div>
            <div style="display: flex; gap: 10px;">
                <button onclick="createNumberObject(); this.closest('div').parentElement.parentElement.remove();" style="flex: 1; padding: 10px; background: #2563eb; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Создать</button>
                <button onclick="this.closest('div').parentElement.parentElement.remove()" style="flex: 1; padding: 10px; background: #f1f5f9; color: #1e293b; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Отмена</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function switchFractionMode(mode) {
    const btnWhole = document.getElementById('btn-mode-whole');
    const btnFrac = document.getElementById('btn-mode-fraction');
    const fieldsFrac = document.getElementById('fraction-fields');
    const fieldsWhole = document.getElementById('whole-fields');
    if (mode === 'whole') {
        btnWhole.style.background = '#2563eb'; btnWhole.style.color = 'white';
        btnFrac.style.background = '#f1f5f9'; btnFrac.style.color = '#1e293b';
        fieldsFrac.style.display = 'none'; fieldsWhole.style.display = 'block';
    } else {
        btnFrac.style.background = '#2563eb'; btnFrac.style.color = 'white';
        btnWhole.style.background = '#f1f5f9'; btnWhole.style.color = '#1e293b';
        fieldsFrac.style.display = 'block'; fieldsWhole.style.display = 'none';
    }
}

function createNumberObject() {
    const isWhole = document.getElementById('btn-mode-whole').style.background === 'rgb(37, 99, 235)';
    if (isWhole) {
        let val = parseInt(document.getElementById('wholeNumber').value) || 5;
        addMathSymbol(val.toString(), 250, 250);
    } else {
        let top = parseInt(document.getElementById('fracTop').value) || 1;
        let bottom = parseInt(document.getElementById('fracBottom').value) || 2;
        createFraction(top, bottom, 250, 250);
    }
}

// --- Таблица ---
function showTableModal() {
    const modal = document.createElement('div');
    modal.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000;';
    modal.innerHTML = `
        <div style="background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.2); width: 300px;">
            <h3 style="margin-top: 0; color: #1e293b; margin-bottom: 15px; text-align: center;">Новая таблица</h3>
            <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Количество строк</label>
            <input type="number" id="tableRows" value="3" min="1" max="10" style="width: 100%; padding: 8px; margin-bottom: 15px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box;">
            <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Количество столбцов</label>
            <input type="number" id="tableCols" value="3" min="1" max="10" style="width: 100%; padding: 8px; margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box;">
            <div style="display: flex; gap: 10px;">
                <button onclick="createTableFromModal(); this.closest('div').parentElement.parentElement.remove();" style="flex: 1; padding: 10px; background: #2563eb; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Создать</button>
                <button onclick="this.closest('div').parentElement.parentElement.remove()" style="flex: 1; padding: 10px; background: #f1f5f9; color: #1e293b; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Отмена</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// --- Числовая прямая ---
function showNumberLineModal() {
    const modal = document.createElement('div');
    modal.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000;';
    modal.innerHTML = `
        <div style="background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.2); width: 300px;">
            <h3 style="margin-top: 0; color: #1e293b; margin-bottom: 15px; text-align: center;">Числовая прямая</h3>
            <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Начало</label>
            <input type="number" id="lineStart" value="0" style="width: 100%; padding: 8px; margin-bottom: 15px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box;">
            <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Конец</label>
            <input type="number" id="lineEnd" value="10" style="width: 100%; padding: 8px; margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box;">
            <div style="display: flex; gap: 10px;">
                <button onclick="createCustomNumberLine(); this.closest('div').parentElement.parentElement.remove();" style="flex: 1; padding: 10px; background: #2563eb; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Создать</button>
                <button onclick="this.closest('div').parentElement.parentElement.remove()" style="flex: 1; padding: 10px; background: #f1f5f9; color: #1e293b; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Отмена</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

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

// --- Карточка с произвольным числом ---
function showNumberCardModal() {
    const modal = document.createElement('div');
    modal.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000;';
    modal.innerHTML = `
        <div style="background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.2); width: 300px;">
            <h3 style="margin-top: 0; color: #1e293b; margin-bottom: 15px; text-align: center;">Карточка с числом</h3>
            <label style="display: block; margin-bottom: 5px; color: #64748b; font-size: 14px;">Введите число</label>
            <input type="text" id="customCardNumber" value="" inputmode="numeric"
                   style="width: 100%; padding: 8px; margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 6px; box-sizing: border-box; font-size: 16px;"
                   onkeydown="if(event.key === 'Enter') { createNumberCardFromModal(); this.closest('div').parentElement.parentElement.remove(); }">
            <div style="display: flex; gap: 10px;">
                <button onclick="createNumberCardFromModal(); this.closest('div').parentElement.parentElement.remove();" style="flex: 1; padding: 10px; background: #2563eb; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Создать</button>
                <button onclick="this.closest('div').parentElement.parentElement.remove()" style="flex: 1; padding: 10px; background: #f1f5f9; color: #1e293b; border: none; border-radius: 6px; cursor: pointer; font-weight: bold;">Отмена</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('customCardNumber').focus();
}

function createNumberCardFromModal() {
    const input = document.getElementById('customCardNumber');
    if (!input) return;
    const value = String(input.value).trim().replace(',', '.');
    if (value === '' || isNaN(Number(value))) {
        alert('Введите число, например 12 или 3,5');
        return;
    }
    addNumberCard(value, 150, 150);
}
