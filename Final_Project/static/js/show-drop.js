// show-drop.js — интерактив «Перетаскивание» в режиме показа.
// Поддерживает: числовые карточки (number-card-…), встроенные картинки
// (apple/star) и именованные загруженные картинки (user-image с label).
'use strict';

(function () {
    'use strict';

    var ZONE_STROKE = '#94a3b8';
    var ZONE_FILL   = 'rgba(148, 163, 184, 0.08)';
    var OK_COLOR    = '#22c55e';
    var ERR_COLOR   = '#ef4444';
    var OK_FILL     = 'rgba(34, 197, 94, 0.12)';
    var ERR_FILL    = 'rgba(239, 68, 68, 0.12)';

    function isImageNode(node) {
        return node && node.getClassName && node.getClassName() === 'Image';
    }

    // Именованная загруженная картинка — перетаскиваемая карточка
    function isUserImageCard(node) {
        return isImageNode(node) && node.name && node.name() === 'user-image' &&
               !!(node.getAttr('label') || '').trim();
    }

    function isCard(node) {
        if (!node) return false;
        if (node.id && String(node.id() || '').indexOf('number-card-') === 0) return true;
        if (isUserImageCard(node)) return true;
        // Встроенные картинки: apple/star (Image) или группа с картинкой внутри
        if (isImageNode(node)) {
            var n = (node.name && node.name()) || '';
            return n === 'apple' || n === 'star';
        }
        return !!(node.getClassName && node.getClassName() === 'Group' &&
                  node.findOne && node.findOne('Image') &&
                  !(node.name && node.name() === 'drop-zone'));
    }

    function isZone(node) {
        return node && node.name && node.name() === 'drop-zone';
    }

    function allNodes() {
        var stage = Konva.stages[0];
        var nodes = [];
        if (stage) stage.getLayers().forEach(function (layer) {
            layer.getChildren().forEach(function (n) { nodes.push({ node: n, layer: layer }); });
        });
        return nodes;
    }

    /* Периодический обход: перетаскиваемым объектам включаем перетаскивание,
       запоминаем стартовую позицию; зонам — запрещаем. */
    function scan() {
        if (!(window.Konva && Konva.stages && Konva.stages.length)) return;
        allNodes().forEach(function (item) {
            var node = item.node;
            if (isZone(node)) {
                node.draggable(false);
            } else if (isCard(node)) {
                if (!node.getAttr('_dropReady')) {
                    node.setAttr('_dropReady', true);
                    node.setAttr('_start', { x: node.x(), y: node.y() });
                    node.setAttr('_solved', false);
                    node.on('dragstart', function () {
                        if (!node.getAttr('_start')) {
                            node.setAttr('_start', { x: node.x(), y: node.y() });
                        }
                    });
                    node.on('dragend', function () { handleDragEnd(node, item.layer); });
                }
                if (!node.getAttr('_solved')) node.draggable(true);
            }
        });
    }
    setInterval(scan, 300);

    /* Значение карточки:
       — у встроенной картинки (или группы с картинкой) — имя (apple / star);
       — у загруженной картинки — её имя-роль (label);
       — у числовой карточки — текст её текстовой части (8, 3…). */
    function cardValue(card) {
        var img = null;
        if (isImageNode(card)) {
            img = card;
        } else if (card.getClassName && card.getClassName() === 'Group' && card.findOne) {
            img = card.findOne('Image');
        }
        if (img) {
            var n = (img.name && img.name()) || '';
            if (n === 'user-image') {
                return String(img.getAttr('label') || '').trim().toLowerCase();
            }
            return String(n).trim().toLowerCase();
        }
        var t = card.findOne && card.findOne('Text');
        return t ? String(t.text()).trim() : '';
    }

    /* Сопоставление ответа зоны со значением карточки */
    function matchesAnswer(value, answer) {
        value = String(value || '').trim().toLowerCase();
        answer = String(answer || '').trim().toLowerCase();

        // Русские названия встроенных картинок приводим к английским именам
        if (answer === 'яблоко') answer = 'apple';
        if (answer === 'звезда' || answer === 'звёздочка') answer = 'star';

        if (value === answer) return true;

        // Запасной вариант для старых зон, где ответ — путь к файлу:
        // сравниваем имена файлов
        if (value.indexOf('/static/uploads') === 0 || answer.indexOf('/static/uploads') === 0) {
            return value.split('/').pop() === answer.split('/').pop();
        }
        return false;
    }

    function handleDragEnd(card, layer) {
        if (card.getAttr('_solved')) return;
        var stage = card.getStage();
        if (!stage) return;

        // Центр карточки в координатах stage (масштаб учтён автоматически)
        var cr = card.getClientRect({ relativeTo: stage });
        var cx = cr.x + cr.width / 2;
        var cy = cr.y + cr.height / 2;

        var hit = null;
        allNodes().forEach(function (item) {
            if (hit || !isZone(item.node)) return;
            var zr = item.node.getClientRect({ relativeTo: stage });
            if (cx >= zr.x && cx <= zr.x + zr.width &&
                cy >= zr.y && cy <= zr.y + zr.height) {
                hit = item.node;
            }
        });
        if (!hit) return; // бросил мимо зон — карточка остаётся где бросил

        var checkType = hit.getAttr('checkType') || 'value';
        var isImg = isImageNode(card) ||
                    (card.getClassName && card.getClassName() === 'Group' && card.findOne && !!card.findOne('Image'));
        var ok = false;

        if (checkType === 'any') {
            ok = true;
        } else if (checkType === 'image') {
            // Проверка по картинке: имя картинки против ответа зоны
            ok = isImg && matchesAnswer(cardValue(card), hit.getAttr('correctAnswer'));
        } else {
            // Проверка по значению: текст карточки против ответа зоны
            ok = !isImg && matchesAnswer(cardValue(card), hit.getAttr('correctAnswer'));
        }

        if (ok) {
            paintZone(hit, OK_COLOR, OK_FILL, layer, false);
            card.setAttr('_solved', true);
            card.draggable(false);
            // Мягко ставим карточку по центру зоны
            var zr = hit.getClientRect({ relativeTo: stage });
            card.move({
                x: (zr.x + zr.width / 2) - (cr.x + cr.width / 2),
                y: (zr.y + zr.height / 2) - (cr.y + cr.height / 2)
            });
            layer.batchDraw();
            showBadge('Верно!', OK_COLOR);
        } else {
            paintZone(hit, ERR_COLOR, ERR_FILL, layer, true);
            card.position({ x: card.getAttr('_start').x, y: card.getAttr('_start').y });
            layer.batchDraw();
            showBadge('Ошибка', ERR_COLOR);
        }
    }

    function paintZone(zone, stroke, fill, layer, revert) {
        var rect = zone.findOne('Rect');
        if (!rect) return;
        var oldStroke = rect.stroke();
        var oldFill = rect.fill();
        rect.stroke(stroke);
        rect.strokeWidth(3);
        rect.fill(fill);
        layer.batchDraw();
        if (revert) {
            setTimeout(function () {
                rect.stroke(oldStroke || ZONE_STROKE);
                rect.fill(oldFill || ZONE_FILL);
                rect.strokeWidth(2);
                layer.batchDraw();
            }, 700);
        }
    }

    function showBadge(text, color) {
        var badge = document.getElementById('showBadge');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'showBadge';
            document.body.appendChild(badge);
        }
        badge.textContent = text;
        badge.style.color = color;
        badge.style.borderColor = color;
        badge.classList.remove('visible');
        void badge.offsetWidth; // перезапуск CSS-анимации
        badge.classList.add('visible');
        clearTimeout(showBadge._t);
        showBadge._t = setTimeout(function () {
            badge.classList.remove('visible');
        }, 1200);
    }

    /* Кнопка «Сбросить» */
    function resetAll() {
        allNodes().forEach(function (item) {
            var node = item.node;
            if (isCard(node)) {
                var start = node.getAttr('_start');
                if (start) node.position({ x: start.x, y: start.y });
                node.setAttr('_solved', false);
                node.draggable(true);
            } else if (isZone(node)) {
                var rect = node.findOne('Rect');
                if (rect) {
                    rect.stroke(ZONE_STROKE);
                    rect.strokeWidth(2);
                    rect.fill(ZONE_FILL);
                }
            }
        });
        if (Konva.stages[0]) Konva.stages[0].batchDraw();
    }

    var resetBtn = document.getElementById('showResetBtn');
    if (resetBtn) resetBtn.addEventListener('click', resetAll);
})();
