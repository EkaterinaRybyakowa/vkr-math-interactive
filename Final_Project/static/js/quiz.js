// quiz.js — интерактивный тест: блок вопроса с вариантами ответа.
// Два режима:
//   — одиночный выбор (радио): клик по варианту сразу проверяется;
//   — множественный выбор (checkbox): ученик отмечает все верные
//     варианты и нажимает «Проверить»; зачитывается точное совпадение
//     набора ответов.
// Редактор: модальное окно (2–6 вариантов, отметка правильных),
// зелёные галочки на холсте у правильных вариантов, правка в свойствах.
// Оформление: фон, рамка (можно убрать), цвет и размер шрифта вопроса,
// выравнивание, правка вопроса двойным кликом. Блок не вылезает за слайд.
// Проверка ответа — на сервере (POST на CHECK_URL).
'use strict';

var QUIZ_W = 440;
var QUIZ_OPT_H = 44;
var QUIZ_OPT_GAP = 8;
var QUIZ_PAD = 16;

var selectedQuiz = null;   // выбранный в редакторе блок теста
var quizAnswered = {};     // 'quizId:slide' → true (заблокировано до сброса)

// Стили по умолчанию
var QUIZ_DEFAULT_STYLE = {
    bgColor: '#ffffff',
    borderColor: '#334155',
    noBorder: false,
    questionColor: '#1e293b',
    questionAlign: 'left',
    questionFontSize: 20
};

// Нормализация списка правильных вариантов: числа, без дублей,
// в границах [0, count-1], по возрастанию
function normalizeCorrectAnswers(arr, count) {
    var seen = {};
    var res = [];
    (arr || []).forEach(function (i) {
        i = parseInt(i, 10);
        if (isNaN(i) || i < 0 || i >= count || seen[i]) return;
        seen[i] = true;
        res.push(i);
    });
    res.sort(function (a, b) { return a - b; });
    return res;
}

// === СОЗДАНИЕ БЛОКА ===

function createQuizBlock(data) {
    var count = Math.min(6, Math.max(2, parseInt(data.optionsCount, 10) || 4));
    var options = (data.options || []).slice(0, count);
    while (options.length < count) options.push('');

    var quizId = String(data.quizId || ('q' + Date.now() + Math.floor(Math.random() * 1000)));
    var multi = !!data.multi;

    var correctIndex = typeof data.correctIndex === 'number'
        ? Math.min(Math.max(data.correctIndex, 0), count - 1) : 0;
    var correctAnswers = normalizeCorrectAnswers(
        data.correctAnswers && data.correctAnswers.length ? data.correctAnswers : [correctIndex],
        count
    );
    if (!correctAnswers.length) correctAnswers = [0];

    // Стили оформления (с защитой от старых сохранений без стилей)
    var st = (typeof data.style === 'object' && data.style) ? data.style : {};
    var style = {
        bgColor: st.bgColor || QUIZ_DEFAULT_STYLE.bgColor,
        borderColor: st.borderColor || QUIZ_DEFAULT_STYLE.borderColor,
        noBorder: !!st.noBorder,
        questionColor: st.questionColor || QUIZ_DEFAULT_STYLE.questionColor,
        questionAlign: ['left', 'center', 'right'].indexOf(st.questionAlign) >= 0
            ? st.questionAlign : QUIZ_DEFAULT_STYLE.questionAlign,
        questionFontSize: Math.min(48, Math.max(12, parseInt(st.questionFontSize, 10) || QUIZ_DEFAULT_STYLE.questionFontSize))
    };

    var g = new Konva.Group({
        x: data.x !== undefined ? data.x : 40,
        y: data.y !== undefined ? data.y : 40,
        rotation: data.rotation || 0,
        draggable: !SHOW_MODE,
        name: 'quiz-block',
        id: 'quiz-' + quizId
    });
    if (data.scaleX) { g.scaleX(data.scaleX); g.scaleY(data.scaleY); }
    g.setAttr('style', style);
    g.setAttr('multi', multi);
    g.setAttr('correctAnswers', correctAnswers);
    g.setAttr('correctIndex', correctAnswers[0]);

    var bg = new Konva.Rect({
        x: 0, y: 0, width: QUIZ_W, height: 300,
        fill: style.bgColor,
        stroke: style.noBorder ? null : style.borderColor,
        strokeWidth: style.noBorder ? 0 : 2,
        cornerRadius: 12, id: 'quiz-bg'
    });
    g.add(bg);

    var qText = new Konva.Text({
        x: QUIZ_PAD, y: 14,
        width: QUIZ_W - QUIZ_PAD * 2,
        text: data.question || 'Вопрос',
        fontSize: style.questionFontSize,
        fontStyle: 'bold',
        fill: style.questionColor,
        align: style.questionAlign,
        name: 'quiz-question'
    });
    g.add(qText);

    // В редакторе вопрос редактируется двойным кликом по тексту
    if (!SHOW_MODE) {
        qText.on('dblclick dbltap', function () {
            var newText = prompt('Текст вопроса:', qText.text());
            if (newText === null) return; // отмена
            qText.text(newText.trim() || 'Вопрос');
            relayoutQuiz(g);
            renderThumbnails();
        });
    }

    var yTop = 14 + Math.max(28, qText.height()) + 12;
    for (var i = 0; i < count; i++) {
        var oy = yTop + i * (QUIZ_OPT_H + QUIZ_OPT_GAP);
        g.add(new Konva.Rect({
            x: QUIZ_PAD, y: oy,
            width: QUIZ_W - QUIZ_PAD * 2, height: QUIZ_OPT_H,
            fill: '#f1f5f9', stroke: '#cbd5e1', strokeWidth: 1.5,
            cornerRadius: 8, name: 'quiz-option', optionIndex: i
        }));
        g.add(new Konva.Text({
            x: QUIZ_PAD + 14, y: oy,
            width: QUIZ_W - QUIZ_PAD * 2 - 28, height: QUIZ_OPT_H,
            verticalAlign: 'middle', text: options[i],
            fontSize: 17, fill: '#1e293b',
            name: 'quiz-option-text', optionIndex: i, listening: false
        }));
    }

    var bodyH = yTop + count * QUIZ_OPT_H + (count - 1) * QUIZ_OPT_GAP;

    g.setAttr('quizId', quizId);
    g.setAttr('optionsCount', count);
    g.setAttr('showCorrect', !!data.showCorrect);

    if (SHOW_MODE) {
        var rowY = bodyH + 10;

        var status = new Konva.Text({
            x: QUIZ_PAD, y: rowY, width: 240, height: 34,
            verticalAlign: 'middle', text: '', fontSize: 16,
            fontStyle: 'bold', fill: '#16a34a',
            name: 'quiz-status', listening: false, visible: false
        });
        g.add(status);

        // Кнопки строки действий: в multi-режиме — «Проверить» + «Сбросить»
        var makeBtn = function (x, w, label, nameStr) {
            var btn = new Konva.Group({ x: x, y: rowY, name: nameStr });
            btn.add(new Konva.Rect({
                width: w, height: 34, fill: '#f1f5f9',
                stroke: '#cbd5e1', strokeWidth: 1.5, cornerRadius: 8
            }));
            btn.add(new Konva.Text({
                width: w, height: 34, align: 'center',
                verticalAlign: 'middle', text: label,
                fontSize: 14, fill: '#334155', listening: false
            }));
            return btn;
        };

        if (multi) {
            var checkBtn = makeBtn(QUIZ_W - QUIZ_PAD - 290, 130, 'Проверить', 'quiz-check');
            checkBtn.on('click tap', function () { multiCheckQuiz(g); });
            g.add(checkBtn);
            var reset2 = makeBtn(QUIZ_W - QUIZ_PAD - 150, 150, '↺ Сбросить', 'quiz-reset');
            reset2.on('click tap', function () { resetQuiz(g); });
            g.add(reset2);
        } else {
            var reset1 = makeBtn(QUIZ_W - QUIZ_PAD - 150, 150, '↺ Сбросить', 'quiz-reset');
            reset1.on('click tap', function () { resetQuiz(g); });
            g.add(reset1);
        }

        bg.height(bodyH + 10 + 44);
        attachQuizHandlers(g);
    } else {
        bg.height(bodyH + 10);

        // Зелёные галочки у правильных вариантов — только в редакторе
        var badges = new Konva.Group({
            x: QUIZ_W - QUIZ_PAD - 30, y: 0,
            name: 'quiz-correct-badges', listening: false
        });
        g.add(badges);
        updateCorrectBadges(g);

        // Клик по блоку выделяет его и открывает свойства.
        // cancelBubble — не пускаем событие до сцены, иначе общий
        // обработчик «клик по пустому месту» снимет выделение.
        g.on('mousedown touchstart', function (e) {
            if (SHOW_MODE) return;
            e.cancelBubble = true;
            if (transformer) transformer.nodes([g]);
            showQuizProperties(g);
        });
        g.on('click tap', function (e) {
            if (SHOW_MODE) return;
            e.cancelBubble = true;
        });

        // Не даём перетащить блок за пределы слайда
        g.on('dragend', function () { fitQuizToCanvas(g); });
    }

    fitQuizToCanvas(g);
    return g;
}

// === АВТОПОДГОНКА РАЗМЕРА И ПОЗИЦИИ ===

function fitQuizToCanvas(g) {
    var bg = g.findOne('#quiz-bg');
    if (!bg) return;

    var totalH = bg.height() * g.scaleY();
    var maxH = BASE_H - 20;
    if (totalH > maxH) {
        var k = maxH / bg.height();
        g.scaleY(k);
        g.scaleX(Math.min(g.scaleX(), k));
        totalH = bg.height() * g.scaleY();
    }

    var totalW = QUIZ_W * g.scaleX();
    if (totalW > BASE_W - 16) {
        var kw = (BASE_W - 16) / QUIZ_W;
        g.scaleX(kw);
        g.scaleY(Math.min(g.scaleY(), kw));
        totalH = bg.height() * g.scaleY();
    }

    if (g.x() + totalW > BASE_W - 8) g.x(Math.max(0, BASE_W - 8 - totalW));
    if (g.y() + totalH > BASE_H - 8) g.y(Math.max(0, BASE_H - 8 - totalH));
    if (g.y() < 0) g.y(0);

    if (g.getLayer()) g.getLayer().batchDraw();
}

// === ПОВЕДЕНИЕ В ПОКАЗЕ ===

function attachQuizHandlers(g) {
    g.find('.quiz-option').forEach(function (rect) {
        rect.on('click tap', function () {
            if (g.getAttr('multi')) toggleQuizSelection(g, rect.getAttr('optionIndex'));
            else answerQuiz(g, rect.getAttr('optionIndex'));
        });
    });
}

function setOptionStyle(g, idx, kind) {
    g.find('.quiz-option').forEach(function (rect) {
        if (rect.getAttr('optionIndex') !== idx) return;
        if (kind === 'correct') { rect.fill('#bbf7d0'); rect.stroke('#22c55e'); }
        else if (kind === 'wrong') { rect.fill('#fecaca'); rect.stroke('#ef4444'); }
        else if (kind === 'selected') { rect.fill('#dbeafe'); rect.stroke('#2563eb'); }
        else { rect.fill('#f1f5f9'); rect.stroke('#cbd5e1'); }
    });
    if (g.getLayer()) g.getLayer().batchDraw();
}

function setQuizStatus(g, text, color) {
    var s = g.findOne('.quiz-status');
    if (!s) return;
    s.text(text);
    s.fill(color);
    s.visible(true);
}

function optionRect(g, idx) {
    return g.find('.quiz-option').filter(function (r) {
        return r.getAttr('optionIndex') === idx;
    })[0];
}

function getSelectedOptions(g) {
    return (g.getAttr('selected') || []).slice();
}

function setSelectedOptions(g, arr) {
    g.setAttr('selected', arr);
}

// multi: клик по варианту — отметить/снять отметку
function toggleQuizSelection(g, idx) {
    if (!SHOW_MODE) return;
    var key = g.getAttr('quizId') + ':' + currentSlideIndex;
    if (quizAnswered[key]) return;

    var sel = getSelectedOptions(g);
    var pos = sel.indexOf(idx);
    if (pos >= 0) { sel.splice(pos, 1); setOptionStyle(g, idx, 'default'); }
    else { sel.push(idx); setOptionStyle(g, idx, 'selected'); }
    setSelectedOptions(g, sel);
}

// multi: отправка набора ответов на сервер
function multiCheckQuiz(g) {
    if (!SHOW_MODE) return;
    var key = g.getAttr('quizId') + ':' + currentSlideIndex;
    if (quizAnswered[key]) return;

    var sel = getSelectedOptions(g);
    if (!sel.length) {
        setQuizStatus(g, 'Отметьте хотя бы один вариант', '#dc2626');
        return;
    }

    var showCorrect = !!g.getAttr('showCorrect');

    var csrf = document.querySelector('meta[name="csrf-token"]');
    fetch(window.CHECK_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': csrf ? csrf.content : ''
        },
        body: JSON.stringify({
            slide: currentSlideIndex,
            quiz_id: g.getAttr('quizId'),
            option: sel.slice().sort(function (a, b) { return a - b; })
        })
    })
    .then(function (r) { return r.json(); })
    .then(function (data) {
        if (data.error) { console.error(data.error); return; }
        if (data.correct) {
            // Зелёным — всё, что отмечено (это и есть верный набор)
            sel.forEach(function (i) { setOptionStyle(g, i, 'correct'); });
            setQuizStatus(g, 'Верно!', '#16a34a');
            quizAnswered[key] = true;
        } else {
            // Красным — неверные отметки ученика (лишние и пропущенные
            // верные покажем, только если включён показ правильного)
            sel.forEach(function (i) { setOptionStyle(g, i, 'wrong'); });
            if (showCorrect) {
                (data.correct_answers || []).forEach(function (i) {
                    setOptionStyle(g, i, 'correct');
                });
                setQuizStatus(g, 'Неверно', '#dc2626');
                quizAnswered[key] = true;
            } else {
                setQuizStatus(g, 'Неверно. Попробуйте ещё!', '#dc2626');
            }
        }
    })
    .catch(function (e) { console.error(e); });
}

// single: клик по варианту — сразу проверка
function answerQuiz(g, idx) {
    if (!SHOW_MODE) return;
    var key = g.getAttr('quizId') + ':' + currentSlideIndex;
    if (quizAnswered[key]) return;

    var showCorrect = !!g.getAttr('showCorrect');

    var csrf = document.querySelector('meta[name="csrf-token"]');
    fetch(window.CHECK_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': csrf ? csrf.content : ''
        },
        body: JSON.stringify({
            slide: currentSlideIndex,
            quiz_id: g.getAttr('quizId'),
            option: idx
        })
    })
    .then(function (r) { return r.json(); })
    .then(function (data) {
        if (data.error) { console.error(data.error); return; }
        if (data.correct) {
            setOptionStyle(g, idx, 'correct');
            setQuizStatus(g, 'Верно!', '#16a34a');
            quizAnswered[key] = true;
        } else {
            setOptionStyle(g, idx, 'wrong');
            if (showCorrect) {
                if (typeof data.correct_index === 'number' && data.correct_index >= 0) {
                    setOptionStyle(g, data.correct_index, 'correct');
                }
                setQuizStatus(g, 'Неверно', '#dc2626');
                quizAnswered[key] = true;
            } else {
                setQuizStatus(g, 'Неверно. Попробуйте ещё!', '#dc2626');
            }
        }
    })
    .catch(function (e) { console.error(e); });
}

function resetQuiz(g) {
    for (var i = 0; i < g.getAttr('optionsCount'); i++) setOptionStyle(g, i, 'default');
    setSelectedOptions(g, []);
    var s = g.findOne('.quiz-status');
    if (s) { s.text(''); s.visible(false); }
    delete quizAnswered[g.getAttr('quizId') + ':' + currentSlideIndex];
    if (g.getLayer()) g.getLayer().batchDraw();
}

// === СЕРИАЛИЗАЦИЯ ===

function serializeQuiz(g) {
    var q = g.findOne('.quiz-question');
    var count = g.getAttr('optionsCount');
    var options = [];
    g.find('.quiz-option-text').forEach(function (t) {
        options[t.getAttr('optionIndex')] = t.text();
    });
    while (options.length < count) options.push('');
    return {
        type: 'quiz',
        x: g.x(), y: g.y(), rotation: g.rotation(),
        scaleX: g.scaleX(), scaleY: g.scaleY(),
        quizId: g.getAttr('quizId'),
        multi: !!g.getAttr('multi'),
        correctIndex: g.getAttr('correctIndex'),
        correctAnswers: (g.getAttr('correctAnswers') || []).slice(),
        optionsCount: count,
        showCorrect: !!g.getAttr('showCorrect'),
        style: g.getAttr('style') || QUIZ_DEFAULT_STYLE,
        question: q ? q.text() : '',
        options: options
    };
}

// === РАСЧЁТ ГЕОМЕТРИИ ===

function quizOptionsTop(g) {
    var q = g.findOne('.quiz-question');
    return 14 + Math.max(28, q ? q.height() : 28) + 12;
}

// Перестраиваем зелёные галочки: одна на каждый правильный вариант
function updateCorrectBadges(g) {
    var box = g.findOne('.quiz-correct-badges');
    if (!box) return;
    box.destroyChildren();

    var yTop = quizOptionsTop(g);
    (g.getAttr('correctAnswers') || []).forEach(function (idx) {
        var badge = new Konva.Group({
            y: yTop + idx * (QUIZ_OPT_H + QUIZ_OPT_GAP) + (QUIZ_OPT_H - 26) / 2
        });
        badge.add(new Konva.Circle({ x: 13, y: 13, radius: 13, fill: '#22c55e' }));
        badge.add(new Konva.Text({
            x: 0, y: 0, width: 26, height: 26,
            align: 'center', verticalAlign: 'middle',
            text: '✓', fontSize: 16, fontStyle: 'bold',
            fill: '#ffffff'
        }));
        box.add(badge);
    });
    if (g.getLayer()) g.getLayer().batchDraw();
}

function relayoutQuiz(g) {
    var q = g.findOne('.quiz-question');
    var bg = g.findOne('#quiz-bg');
    if (!q || !bg) return;

    var count = g.getAttr('optionsCount');
    var yTop = quizOptionsTop(g);

    g.find('.quiz-option').forEach(function (r) {
        r.y(yTop + r.getAttr('optionIndex') * (QUIZ_OPT_H + QUIZ_OPT_GAP));
    });
    g.find('.quiz-option-text').forEach(function (t) {
        t.y(yTop + t.getAttr('optionIndex') * (QUIZ_OPT_H + QUIZ_OPT_GAP));
    });

    updateCorrectBadges(g);

    var bodyH = yTop + count * QUIZ_OPT_H + (count - 1) * QUIZ_OPT_GAP;
    g.find('.quiz-check').forEach(function (b) { b.y(bodyH + 10); });
    g.find('.quiz-reset').forEach(function (b) { b.y(bodyH + 10); });
    var st = g.findOne('.quiz-status');
    if (st) st.y(bodyH + 10);
    bg.height(bodyH + 10 + 44);

    fitQuizToCanvas(g);
}

// === ПАНЕЛЬ СВОЙСТВ (редактор) — строится динамически ===

function showQuizProperties(g) {
    ['text-props', 'shape-props', 'cell-props'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
    var hint = document.getElementById('noSelectionHint');
    if (hint) hint.style.display = 'none';
    var section = document.getElementById('quiz-props');
    if (!section) return;

    var propsTab = document.querySelector('.tools-tab[data-tab="tab-props"]');
    if (propsTab && !propsTab.classList.contains('active')) propsTab.click();

    section.style.display = 'block';
    selectedQuiz = g;

    var container = document.getElementById('quizPropsFields');
    if (!container) return;

    var count = g.getAttr('optionsCount');
    var multi = !!g.getAttr('multi');
    var q = g.findOne('.quiz-question');
    var style = g.getAttr('style') || QUIZ_DEFAULT_STYLE;
    var correctSet = {};
    (g.getAttr('correctAnswers') || []).forEach(function (i) { correctSet[i] = true; });
    var options = [];
    g.find('.quiz-option-text').forEach(function (t) {
        options[t.getAttr('optionIndex')] = t.text();
    });

    var html = '';

    // 1. ВОПРОС
    html += '<div class="prop-row">';
    html += '<label>Вопрос (двойной клик — правка на холсте)</label>';
    html += '<input type="text" id="quizQuestionInput" value="' + escapeAttr(q ? q.text() : '') + '">';
    html += '</div>';

    // 2. РЕЖИМ ОТВЕТА
    html += '<div class="prop-row">';
    html += '<label><input type="checkbox" id="quizMulti"' + (multi ? ' checked' : '') + '>';
    html += ' Несколько правильных ответов</label>';
    html += '</div>';

    // 3. ВАРИАНТЫ ОТВЕТА — галочки правильных (одна или несколько)
    html += '<div class="prop-row"><strong>Варианты ответа</strong></div>';
    for (var i = 0; i < count; i++) {
        html += '<div class="prop-row">';
        html += '<label><input type="checkbox" class="quizCorrectCheck" data-idx="' + i + '"';
        if (correctSet[i]) html += ' checked';
        html += '> Правильный вариант</label>';
        html += '<input type="text" class="quiz-opt-input" data-idx="' + i + '" value="' + escapeAttr(options[i] || '') + '" placeholder="Вариант ' + (i + 1) + '">';
        html += '</div>';
    }

    // 4. ПОВЕДЕНИЕ ПРИ ОШИБКЕ
    html += '<div class="prop-row">';
    html += '<label><input type="checkbox" id="quizShowCorrect"';
    if (g.getAttr('showCorrect')) html += ' checked';
    html += '> Показывать правильный ответ при ошибке</label>';
    html += '</div>';
    html += '<p style="font-size: 12px; color: #64748b; margin: 4px 0 8px;">';
    if (g.getAttr('showCorrect')) {
        html += 'При ошибке: верные варианты подсветятся зелёным, блок заблокируется до «Сбросить».';
    } else {
        html += 'При ошибке: ученик увидит «Попробуйте ещё» и сможет проверять снова, пока не найдёт верный набор.';
    }
    html += '</p>';

    // 5. ОФОРМЛЕНИЕ
    html += '<div class="prop-row"><strong>Оформление</strong></div>';
    html += '<div class="prop-row">';
    html += '<label>Фон блока</label>';
    html += '<input type="color" id="quizBgColor" value="' + escapeAttr(style.bgColor) + '">';
    html += '</div>';
    html += '<div class="prop-row">';
    html += '<label>Цвет рамки</label>';
    html += '<input type="color" id="quizBorderColor" value="' + escapeAttr(style.borderColor) + '"' + (style.noBorder ? ' disabled' : '') + '>';
    html += '</div>';
    html += '<div class="prop-row">';
    html += '<label><input type="checkbox" id="quizNoBorder"' + (style.noBorder ? ' checked' : '') + '> Без рамки</label>';
    html += '</div>';
    html += '<div class="prop-row">';
    html += '<label>Цвет шрифта вопроса</label>';
    html += '<input type="color" id="quizQuestionColor" value="' + escapeAttr(style.questionColor) + '">';
    html += '</div>';
    html += '<div class="prop-row">';
    html += '<label>Размер шрифта вопроса</label>';
    html += '<input type="number" id="quizQuestionFontSize" value="' + style.questionFontSize + '" min="12" max="48">';
    html += '</div>';
    html += '<div class="prop-row">';
    html += '<label>Выравнивание вопроса</label>';
    html += '<select id="quizQuestionAlign">';
    html += '<option value="left"' + (style.questionAlign === 'left' ? ' selected' : '') + '>Лево</option>';
    html += '<option value="center"' + (style.questionAlign === 'center' ? ' selected' : '') + '>Центр</option>';
    html += '<option value="right"' + (style.questionAlign === 'right' ? ' selected' : '') + '>Право</option>';
    html += '</select>';
    html += '</div>';

    container.innerHTML = html;

    // === Слушатели ===

    // В single-режиме отмечена ровно одна галочка: клик по другой
    // снимает остальные. В multi — свободно несколько.
    container.querySelectorAll('.quizCorrectCheck').forEach(function (cb) {
        cb.addEventListener('change', function () {
            if (!selectedQuiz) return;
            var idx = Number(cb.dataset.idx);
            if (!cb.checked) {
                // Снятие отметки: в single нельзя оставить пусто
                if (!selectedQuiz.getAttr('multi')) {
                    cb.checked = true;
                    return;
                }
            } else if (!selectedQuiz.getAttr('multi')) {
                container.querySelectorAll('.quizCorrectCheck').forEach(function (other) {
                    if (other !== cb) other.checked = false;
                });
            }
            var arr = [];
            container.querySelectorAll('.quizCorrectCheck:checked').forEach(function (x) {
                arr.push(Number(x.dataset.idx));
            });
            if (!arr.length) arr = [idx];
            selectedQuiz.setAttr('correctAnswers', normalizeCorrectAnswers(arr, selectedQuiz.getAttr('optionsCount')));
            selectedQuiz.setAttr('correctIndex', selectedQuiz.getAttr('correctAnswers')[0]);
            updateCorrectBadges(selectedQuiz);
        });
    });

    document.getElementById('quizQuestionInput').addEventListener('input', function () {
        if (!selectedQuiz) return;
        var qq = selectedQuiz.findOne('.quiz-question');
        if (qq) { qq.text(this.value); relayoutQuiz(selectedQuiz); }
    });

    container.querySelectorAll('.quiz-opt-input').forEach(function (inp) {
        inp.addEventListener('input', function () {
            if (!selectedQuiz) return;
            var idx = Number(inp.dataset.idx);
            var t = selectedQuiz.find('.quiz-option-text').filter(function (n) {
                return n.getAttr('optionIndex') === idx;
            })[0];
            if (t) t.text(inp.value);
            if (selectedQuiz.getLayer()) selectedQuiz.getLayer().batchDraw();
        });
    });

    var mInp = document.getElementById('quizMulti');
    if (mInp) mInp.addEventListener('change', function () {
        if (!selectedQuiz) return;
        selectedQuiz.setAttr('multi', mInp.checked);
        // При переходе к single оставляем первый отмеченный
        if (!mInp.checked) {
            var arr = selectedQuiz.getAttr('correctAnswers') || [0];
            selectedQuiz.setAttr('correctAnswers', [arr[0]]);
            selectedQuiz.setAttr('correctIndex', arr[0]);
            updateCorrectBadges(selectedQuiz);
            var firstCb = container.querySelector('.quizCorrectCheck[data-idx="' + arr[0] + '"]');
            container.querySelectorAll('.quizCorrectCheck').forEach(function (x) {
                x.checked = (x === firstCb);
            });
        }
    });

    var sc = document.getElementById('quizShowCorrect');
    if (sc) sc.addEventListener('change', function () {
        if (!selectedQuiz) return;
        selectedQuiz.setAttr('showCorrect', sc.checked);
    });

    // Оформление
    var applyStyle = function (patch) {
        if (!selectedQuiz) return;
        var s = selectedQuiz.getAttr('style') || JSON.parse(JSON.stringify(QUIZ_DEFAULT_STYLE));
        Object.assign(s, patch);
        selectedQuiz.setAttr('style', s);

        var bgNode = selectedQuiz.findOne('#quiz-bg');
        var qNode = selectedQuiz.findOne('.quiz-question');
        if (bgNode) {
            bgNode.fill(s.bgColor);
            if (s.noBorder) { bgNode.stroke(null); bgNode.strokeWidth(0); }
            else { bgNode.stroke(s.borderColor); bgNode.strokeWidth(2); }
        }
        if (qNode) { qNode.fill(s.questionColor); }
        if (selectedQuiz.getLayer()) selectedQuiz.getLayer().batchDraw();
    };

    var bgInp = document.getElementById('quizBgColor');
    if (bgInp) bgInp.addEventListener('input', function () { applyStyle({ bgColor: bgInp.value }); });

    var brInp = document.getElementById('quizBorderColor');
    if (brInp) brInp.addEventListener('input', function () { applyStyle({ borderColor: brInp.value }); });

    var nbInp = document.getElementById('quizNoBorder');
    if (nbInp) nbInp.addEventListener('change', function () {
        if (brInp) brInp.disabled = nbInp.checked;
        applyStyle({ noBorder: nbInp.checked });
    });

    var qcInp = document.getElementById('quizQuestionColor');
    if (qcInp) qcInp.addEventListener('input', function () { applyStyle({ questionColor: qcInp.value }); });

    var qfInp = document.getElementById('quizQuestionFontSize');
    if (qfInp) qfInp.addEventListener('input', function () {
        if (!selectedQuiz) return;
        var s = selectedQuiz.getAttr('style') || JSON.parse(JSON.stringify(QUIZ_DEFAULT_STYLE));
        s.questionFontSize = Math.min(48, Math.max(12, parseInt(qfInp.value, 10) || 20));
        selectedQuiz.setAttr('style', s);
        var qNode = selectedQuiz.findOne('.quiz-question');
        if (qNode) { qNode.fontSize(s.questionFontSize); relayoutQuiz(selectedQuiz); }
    });

    var qaInp = document.getElementById('quizQuestionAlign');
    if (qaInp) qaInp.addEventListener('change', function () {
        if (!selectedQuiz) return;
        var s = selectedQuiz.getAttr('style') || JSON.parse(JSON.stringify(QUIZ_DEFAULT_STYLE));
        s.questionAlign = qaInp.value;
        selectedQuiz.setAttr('style', s);
        var qNode = selectedQuiz.findOne('.quiz-question');
        if (qNode) { qNode.align(s.questionAlign); if (selectedQuiz.getLayer()) selectedQuiz.getLayer().batchDraw(); }
    });
}

function escapeAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// === МОДАЛЬНОЕ ОКНО СОЗДАНИЯ ВОПРОСА ===

function openQuizModal() {
    if (SHOW_MODE) return;
    if (!slidesData || slidesData[currentSlideIndex].type !== 'test') {
        alert('Вопросы добавляются только на слайды типа «Тест».\nСоздайте тест-слайд через «+ Новый слайд».');
        return;
    }
    ['newQuizQuestion', 'newQuizOpt0', 'newQuizOpt1', 'newQuizOpt2', 'newQuizOpt3',
     'newQuizOpt4', 'newQuizOpt5'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.value = '';
    });
    var countSel = document.getElementById('newQuizOptCount');
    if (countSel) countSel.value = '4';
    container_clearCorrectChecks();
    var sc = document.getElementById('newQuizShowCorrect');
    if (sc) sc.checked = false;
    var mcb = document.getElementById('newQuizMulti');
    if (mcb) mcb.checked = false;
    updateMultiHint();
    syncQuizModalInputs();
    var m = document.getElementById('quizModal');
    if (m) m.style.display = 'flex';
}

function container_clearCorrectChecks() {
    // По умолчанию правильный — первый вариант
    document.querySelectorAll('.newQuizCorrectCheck').forEach(function (cb, i) {
        cb.checked = (i === 0);
    });
}

// Показывает ровно столько строк вариантов, сколько выбрано
function syncQuizModalInputs() {
    var count = parseInt(document.getElementById('newQuizOptCount').value, 10) || 4;
    for (var i = 0; i < 6; i++) {
        var row = document.getElementById('quizOptRow' + i);
        if (row) row.style.display = i < count ? '' : 'none';
    }
    // Если правильный оказался в скрытой строке — возвращаем на первый
    document.querySelectorAll('.newQuizCorrectCheck').forEach(function (cb) {
        if (Number(cb.dataset.idx) >= count) cb.checked = false;
    });
    if (!document.querySelector('.newQuizCorrectCheck:checked')) {
        var first = document.querySelector('.newQuizCorrectCheck[data-idx="0"]');
        if (first) first.checked = true;
    }
}

// Подсказка под чекбоксом «несколько ответов»
function updateMultiHint() {
    var mcb = document.getElementById('newQuizMulti');
    var p = document.getElementById('newQuizMultiHint');
    if (!p) return;
    p.textContent = (mcb && mcb.checked)
        ? 'Отметьте галочками ВСЕ верные варианты. Ученику нужно выбрать их все.'
        : 'Отметьте галочкой один верный вариант. Ученику нужно выбрать его.';
}

function closeQuizModal() {
    var m = document.getElementById('quizModal');
    if (m) m.style.display = 'none';
}

function createQuizFromModal() {
    var question = document.getElementById('newQuizQuestion').value.trim();
    var count = parseInt(document.getElementById('newQuizOptCount').value, 10) || 4;
    var options = [];
    for (var i = 0; i < count; i++) {
        options.push(document.getElementById('newQuizOpt' + i).value.trim());
    }
    if (!question || !options.some(function (o) { return o; })) {
        alert('Укажите вопрос и хотя бы один вариант ответа.');
        return;
    }

    var multi = !!(document.getElementById('newQuizMulti') && document.getElementById('newQuizMulti').checked);
    var correctAnswers = [];
    document.querySelectorAll('.newQuizCorrectCheck:checked').forEach(function (cb) {
        var idx = Number(cb.dataset.idx);
        if (idx < count) correctAnswers.push(idx);
    });
    if (!correctAnswers.length) correctAnswers = [0];
    correctAnswers = normalizeCorrectAnswers(correctAnswers, count);

    closeQuizModal();

    var g = createQuizBlock({
        question: question,
        options: options,
        optionsCount: count,
        multi: multi,
        correctAnswers: correctAnswers,
        showCorrect: document.getElementById('newQuizShowCorrect').checked,
        x: Math.round((BASE_W - QUIZ_W) / 2),
        y: 40
    });
    layer.add(g);
    if (transformer) transformer.nodes([g]);
    showQuizProperties(g);
    layer.batchDraw();
    renderThumbnails();
}

// === ИНИЦИАЛИЗАЦИЯ ===

function initQuiz() {
    var btn = document.getElementById('addQuestionBtn');
    if (btn) btn.addEventListener('click', openQuizModal);

    var countSel = document.getElementById('newQuizOptCount');
    if (countSel) countSel.addEventListener('change', syncQuizModalInputs);

    // В single-режиме модалки — одна галочка: клик по другой снимает остальные
    document.querySelectorAll('.newQuizCorrectCheck').forEach(function (cb) {
        cb.addEventListener('change', function () {
            var mcb = document.getElementById('newQuizMulti');
            if (cb.checked && mcb && !mcb.checked) {
                document.querySelectorAll('.newQuizCorrectCheck').forEach(function (other) {
                    if (other !== cb) other.checked = false;
                });
            }
        });
    });

    var mcb = document.getElementById('newQuizMulti');
    if (mcb) mcb.addEventListener('change', updateMultiHint);

    // Интеграция с панелью свойств: при выделении блока теста показываем
    // его свойства, при снятии выделения — прячем секцию.
    ['showProperties', 'hideProperties'].forEach(function (fnName) {
        var original = window[fnName];
        if (typeof original !== 'function') return;
        window[fnName] = function () {
            var node = arguments[0];
            var isQuiz = node && node.name && node.name() === 'quiz-block';
            if (fnName === 'showProperties') {
                if (isQuiz) return showQuizProperties(node);
                var res = original.apply(this, arguments);
                var qp = document.getElementById('quiz-props');
                if (qp) qp.style.display = 'none';
                return res;
            }
            selectedQuiz = null;
            var qp2 = document.getElementById('quiz-props');
            if (qp2) qp2.style.display = 'none';
            return original.apply(this, arguments);
        };
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initQuiz);
} else {
    initQuiz();
}
