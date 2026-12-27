// show-connect.js — интерактив «Соединение линиями» в режиме показа.
// ПРОВЕРКА ПАР — НА СЕРВЕРЕ: клиент не знает, кто с кем соединён.
// С сервера берутся только МЕТАДАННЫЕ слайда (api-connect_meta):
// список участников и сколько пар на каждого — они нужны для рамок
// подсветки и признака «все пары соединены», но не раскрывают
// соединения. Вердикт по каждой паре клиент запрашивает
// (api-check_connect): линия на время запроса серая («идёт
// проверка»), затем зелёная (верно) или красная с исчезновением
// (ошибка).
//
// Клиент ведёт список ПОДТВЕРЖДЁННЫХ сервером пар (links) — он нужен
// для отмены/ластика/«Очистить всё» и для счётчика «все пары
// соединены» (подтверждено == общее число пар слайда с сервера).
//
// ТРИ способа соединения:
// 1. Карандаш/палец/стилус: штрих, начавшийся на участнике пары,
//    рисуется как свободная линия. Если штрих закончился на другом
//    участнике — линия фиксируется и проверяется сервером.
//    Закончился мимо — стирается.
// 2. Клик-клик: клик по первому (оранжевая рамка), клик по второму —
//    прямая линия между центрами.
// 3. Протягивание от объекта — как карандаш: фиксация на втором
//    участнике при отпускании.
//
// Ластик (show-tools.js) стирает зафиксированные линии:
// window.connectEraseAt вызывается ластиком, линии удаляются
// с записью в историю отмены. Пока ластик активен, соединение
// не реагирует на касания. При смене слайда история и пары сбрасываются.
//
// Координаты: getPointerPosition отдаёт ПИКСЕЛИ КОНТЕЙНЕРА. Для
// hit-теста (getIntersection) нужны именно они, для рисования —
// координаты сцены (делить на масштаб холста). Смешивать нельзя.
//
// Разделение с draw.js: штрих от участника пары — соединение,
// мимо участников — обычный карандаш (window.connectIsParticipant).
// Зависит от: api-check.js (window.apiCheckConnect, window.apiConnectMeta),
// draw.js (isDrawingMode, getDrawColor, getDrawWidth),
// show-tools.js (window.showEraserMode, window.showHistoryPush, showHistoryClear).
'use strict';

(function () {
    'use strict';

    var OK_COLOR = '#22c55e';
    var ERR_COLOR = '#ef4444';
    var PEND_COLOR = '#94a3b8'; // серый: «идёт проверка на сервере»
    var HL_COLOR = '#93c5fd';   // мягкая подсветка участников пар
    var SEL_COLOR = '#f59e0b';  // рамка первого объекта и штрих без карандаша

    var connectLayer = null;   // слой поверх всех: линии и подсветка
    var firstNode = null;      // начальный объект
    var activeStroke = null;   // рисуемый штрих — его обработает соединение
    var strokeMoved = 0;       // суммарная длина штриха (для отличия от клика)
    var links = [];            // ПОДТВЕРЖДЁННЫЕ сервером пары { aId, bId, line }
    var participants = [];     // узлы текущего слайда, входящие в пары
    var lastSlide = -1;
    var lastPointer = null;    // последняя экранная позиция курсора/пальца
    var downPos = null;        // где нажали, в координатах сцены
    var selectRect = null;     // оранжевая рамка первого объекта
    var metaCache = {};        // slide -> {participants, degrees, total} | null = «запрошено»

    // Показ работает с пальцем, стилусом и мышью: холст должен
    // получать касания напрямую, без жестов браузера (скролл, зум)
    // и без выделения при долгом касании
    (function prepareContainer() {
        var c = document.getElementById('canvas-container');
        if (!c) return;
        c.style.touchAction = 'none';
        c.style.webkitUserSelect = 'none';
        c.style.userSelect = 'none';
        c.style.webkitTapHighlightColor = 'transparent';

        // Долгое касание стилусом/пальцем на доске не должно
        // открывать контекстное меню вместо соединения
        c.addEventListener('contextmenu', function (e) {
            e.preventDefault();
        });
    })();

    // Стили значка «Верно! / Ошибка / Все пары соединены!»:
    // значок висит ПО ЦЕНТРУ СВЕРХУ экрана. Вставляем стили скриптом,
    // шаблоны трогать не нужно
    (function ensureBadgeStyles() {
        if (document.getElementById('showBadgeConnectStyle')) return;
        var s = document.createElement('style');
        s.id = 'showBadgeConnectStyle';
        s.textContent =
            '#showBadgeConnect{position:fixed;top:24px;left:50%;' +
            'transform:translateX(-50%) translateY(-12px);' +
            'opacity:0;pointer-events:none;' +
            'background:#fff;border:3px solid #22c55e;padding:12px 30px;' +
            'border-radius:14px;font-size:26px;font-weight:700;color:#22c55e;' +
            'box-shadow:0 8px 24px rgba(0,0,0,0.18);z-index:9999;' +
            'transition:opacity 0.25s ease,transform 0.25s ease;}' +
            '#showBadgeConnect.visible{opacity:1;' +
            'transform:translateX(-50%) translateY(0);}';
        document.head.appendChild(s);
    })();

    // Метаданные текущего слайда (участники и число пар на каждого)
    function meta() {
        var m = metaCache[currentSlideIndex];
        return m || { participants: [], degrees: {}, total: 0 };
    }

    // Запрос метаданных слайда, если их ещё нет. null в кэше — «уже запрошено»
    function requestMeta() {
        var slide = currentSlideIndex;
        if (metaCache[slide] !== undefined) return;
        if (typeof window.apiConnectMeta !== 'function') return;
        metaCache[slide] = null;
        window.apiConnectMeta(slide, function (m) {
            metaCache[slide] = (m && m.participants && m.participants.length)
                ? { participants: m.participants,
                    degrees: m.degrees || {},
                    total: Object.keys(m.degrees || {}).reduce(function (s, k) {
                        return s + (m.degrees[k] || 0);
                    }, 0) / 2 }
                : { participants: [], degrees: {}, total: 0 };
            // метаданные могли прийти после первого касания — пересборка
            if (window.SHOW_MODE) { lastSlide = -1; ensureLayer(); rebuild(); }
        }, function () {
            delete metaCache[slide]; // сеть упала — попробуем позже
        });
    }

    function isServiceNode(node) {
        var id = (node.id && node.id()) || '';
        return id === 'bg' || id === 'bg-image' || id === 'grid-group';
    }

    // Цвет/толщина штриха: если карандаш включён — берём его кисть,
    // иначе соединение рисует своим оранжевым
    function strokeStyle() {
        var drawActive = (typeof isDrawingMode !== 'undefined' && !!isDrawingMode) ||
                         (typeof drawingMode !== 'undefined' && !!drawingMode);
        return {
            color: drawActive && typeof getDrawColor === 'function' ? getDrawColor() : SEL_COLOR,
            width: drawActive && typeof getDrawWidth === 'function' ? getDrawWidth() : 4
        };
    }

    function allNodes() {
        var stage = Konva.stages[0];
        var nodes = [];
        if (stage) stage.getLayers().forEach(function (l) {
            l.getChildren().forEach(function (n) { nodes.push(n); });
        });
        return nodes;
    }

    // shapeId узла: на самом узле или у родителя-группы
    function shapeIdOf(node) {
        var n = node;
        while (n && n.getAttr) {
            var sid = n.getAttr('shapeId');
            if (sid) return String(sid);
            n = n.getParent ? n.getParent() : null;
        }
        return '';
    }

    // Ищет объект ТОЛЬКО среди участников пар текущего слайда
    function findNodeById(sid) {
        for (var i = 0; i < participants.length; i++) {
            if (shapeIdOf(participants[i]) === sid) return participants[i];
        }
        return null;
    }

    // Поиск по ВСЕМ объектам — используется при сборке участников
    function findNodeAmongAll(sid) {
        if (!sid) return null;
        var found = null;
        allNodes().forEach(function (n) {
            if (found) return;
            if (isServiceNode(n)) return;
            if (shapeIdOf(n) === sid) found = n;
        });
        return found;
    }

    // Пара уже подтверждена сервером (зелёная линия стоит)
    function pairAlreadyLinked(aId, bId) {
        return links.some(function (l) {
            return (l.aId === aId && l.bId === bId) ||
                   (l.aId === bId && l.bId === aId);
        });
    }

    // Сколько подтверждённых пар приходится на объект
    function confirmedDegree(sid) {
        return links.reduce(function (s, l) {
            return s + ((l.aId === sid || l.bId === sid) ? 1 : 0);
        }, 0);
    }

    // У объекта остались несоединённые пары? Степень с сервера против
    // числа подтверждённых пар клиента
    function nodeHasOpenPairs(sid) {
        var m = meta();
        return (m.degrees[sid] || 0) > confirmedDegree(sid);
    }

    // Пересобирает участников пар для текущего слайда и подсветку
    function rebuild() {
        allNodes().forEach(function (n) { n.setAttr('_connectNode', false); });
        participants = [];

        var m = meta();
        if (!m.participants.length) {
            clearSelect();
            if (connectLayer) connectLayer.batchDraw();
            return;
        }

        var seen = {};
        m.participants.forEach(function (sid) {
            if (seen[sid]) return;
            seen[sid] = true;
            var node = findNodeAmongAll(sid);
            if (node) {
                participants.push(node);
                node.setAttr('_connectNode', true);
                if (node.draggable) node.draggable(false);
            }
        });

        drawHighlights();
    }

    // Подсветка участников: голубая рамка остаётся у объектов, у которых
    // есть хотя бы одна несоединённая пара
    function drawHighlights() {
        if (!connectLayer) return;
        var stage = Konva.stages[0];

        connectLayer.getChildren().slice().forEach(function (n) {
            if (n.getAttr('_isHighlight')) n.destroy();
        });

        participants.forEach(function (node) {
            var sid = shapeIdOf(node);
            if (!nodeHasOpenPairs(sid)) return;
            if (node.getStage() !== stage) return;
            var r = node.getClientRect({ relativeTo: stage });
            connectLayer.add(new Konva.Rect({
                x: r.x - 5, y: r.y - 5,
                width: r.width + 10, height: r.height + 10,
                stroke: HL_COLOR, strokeWidth: 2,
                dash: [4, 4], cornerRadius: 6,
                listening: false
            }).setAttr('_isHighlight', true));
        });
        connectLayer.batchDraw();
    }

    function clearSelect() {
        if (selectRect) { selectRect.destroy(); selectRect = null; }
        if (connectLayer) connectLayer.batchDraw();
    }

    function drawSelect(node) {
        if (!connectLayer) return;
        clearSelect();
        var stage = connectLayer.getStage();
        var r = node.getClientRect({ relativeTo: stage });
        selectRect = new Konva.Rect({
            x: r.x - 6, y: r.y - 6,
            width: r.width + 12, height: r.height + 12,
            stroke: SEL_COLOR, strokeWidth: 3,
            cornerRadius: 6, listening: false
        }).setAttr('_isSelect', true);
        connectLayer.add(selectRect);
        connectLayer.batchDraw();
    }

    // Центр узла в координатах сцены
    function centerOf(node) {
        var stage = connectLayer.getStage();
        var r = node.getClientRect({ relativeTo: stage });
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }

    // Экранные координаты (пиксели контейнера) — для hit-теста.
    // На touchend позиция иногда приходит null — берём последнюю
    function screenPos() {
        var st = Konva.stages[0];
        var p = st.getPointerPosition();
        if (p) lastPointer = p;
        else p = lastPointer;
        return p;
    }

    // Координаты сцены (1280×720) — для рисования. Сырые пиксели
    // контейнера делим на масштаб холста: без этого штрих уезжает
    // к левому верхнему углу
    function stageCoords() {
        var st = Konva.stages[0];
        var p = screenPos();
        if (!p) return null;
        var kx = st.scaleX() || 1, ky = st.scaleY() || 1;
        var off = st.position() || { x: 0, y: 0 };
        return { x: (p.x - off.x) / kx, y: (p.y - off.y) / ky };
    }

    // === КАРАНДАШНЫЙ ШТРИХ ===

    function beginStroke(pos) {
        discardStroke();
        var st = strokeStyle();
        activeStroke = new Konva.Line({
            points: [pos.x, pos.y],
            stroke: st.color,
            strokeWidth: st.width,
            lineCap: 'round',
            lineJoin: 'round',
            opacity: 0.9,
            listening: false
        }).setAttr('_isTemp', true);
        strokeMoved = 0;
        connectLayer.add(activeStroke);
        connectLayer.batchDraw();
    }

    function extendStroke(pos) {
        if (!activeStroke || !pos) return;
        var pts = activeStroke.points();
        var lx = pts[pts.length - 2], ly = pts[pts.length - 1];
        var d = Math.sqrt((pos.x - lx) * (pos.x - lx) + (pos.y - ly) * (pos.y - ly));
        if (d < 2) return; // дрожащий палец не плодим точками
        strokeMoved += d;
        pts.push(pos.x, pos.y);
        activeStroke.points(pts);
        connectLayer.batchDraw();
    }

    // Штрих не привёл ко второму участнику — стираем
    function discardStroke() {
        if (activeStroke) { activeStroke.destroy(); activeStroke = null; }
        strokeMoved = 0;
        if (connectLayer) connectLayer.batchDraw();
    }

    // История отмены для подтверждённой линии (клиентская — только
    // для интерфейса: сервер ничего не запоминает)
    function pushLinkHistory(line, aId, bId) {
        if (typeof window.showHistoryPush !== 'function') return;
        window.showHistoryPush({
            undo: function () {
                for (var i = 0; i < links.length; i++) {
                    if (links[i].line === line) { links.splice(i, 1); break; }
                }
                line.remove();
                drawHighlights();
                if (connectLayer) connectLayer.batchDraw();
            },
            redo: function () {
                connectLayer.add(line);
                links.push({ aId: aId, bId: bId, line: line });
                drawHighlights();
                connectLayer.batchDraw();
            }
        });
    }

    // Единая обработка вердикта сервера для штриха и для прямой:
    // линия окрашивается, пара подтверждается или исчезает
    function applyVerdict(line, aId, bId, res) {
        if (!line.getLayer()) return; // ластик/сброс успели убрать линию
        var ok = !!(res && res.ok);
        line.stroke(ok ? OK_COLOR : ERR_COLOR);
        line.opacity(0.95);
        connectLayer.batchDraw();
        if (ok) {
            links.push({ aId: aId, bId: bId, line: line });
            showCBadge('Верно!', OK_COLOR);
            drawHighlights();
            checkComplete();
            pushLinkHistory(line, aId, bId);
        } else {
            showCBadge('Ошибка', ERR_COLOR);
            setTimeout(function () {
                line.destroy();
                if (connectLayer) connectLayer.batchDraw();
            }, 1200);
        }
    }

    function onCheckFailed(line) {
        // Сеть не ответила: убираем линию, ребёнок проведёт заново
        line.destroy();
        if (connectLayer) connectLayer.batchDraw();
    }

    // Штрих дошёл до второго участника: отправляем пару на сервер.
    // Пока ответ не пришёл — линия серым («идёт проверка»)
    function commitStroke(a, b) {
        var line = activeStroke;
        activeStroke = null;
        strokeMoved = 0;
        if (!line) return;

        var aId = shapeIdOf(a);
        var bId = shapeIdOf(b);
        if (!aId || !bId || aId === bId) { line.destroy(); connectLayer.batchDraw(); return; }

        // Эту пару уже соединили — штрих просто стираем
        if (pairAlreadyLinked(aId, bId)) {
            line.destroy();
            connectLayer.batchDraw();
            return;
        }

        line.setAttr('_isTemp', false);
        line.stroke(PEND_COLOR);
        line.opacity(0.9);
        connectLayer.batchDraw();

        window.apiCheckConnect(currentSlideIndex, aId, bId, function (res) {
            applyVerdict(line, aId, bId, res);
        }, function () {
            onCheckFailed(line);
        });
    }

    function clearAll() {
        discardStroke();
        links.forEach(function (l) { l.line.destroy(); });
        links = [];
        firstNode = null;
        clearSelect();
        drawHighlights();
    }

    // Клик-клик: прямая между центрами, вердикт — с сервера
    function finishLink(a, b) {
        var aId = shapeIdOf(a);
        var bId = shapeIdOf(b);
        if (!aId || !bId || aId === bId) return;
        if (pairAlreadyLinked(aId, bId)) return;

        var pa = centerOf(a);
        var pb = centerOf(b);
        var line = new Konva.Line({
            points: [pa.x, pa.y, pb.x, pb.y],
            stroke: PEND_COLOR,
            strokeWidth: 5,
            opacity: 0.9,
            lineCap: 'round',
            listening: false
        });
        connectLayer.add(line);
        connectLayer.batchDraw();

        window.apiCheckConnect(currentSlideIndex, aId, bId, function (res) {
            applyVerdict(line, aId, bId, res);
        }, function () {
            onCheckFailed(line);
        });
    }

    // Все пары соединены: подтверждённых пар столько, сколько всего
    // пар на слайде (число приходит с сервера)
    function checkComplete() {
        var m = meta();
        if (!m.total) return;
        if (links.length >= m.total) {
            setTimeout(function () { showCBadge('Все пары соединены!', OK_COLOR); }, 600);
        }
    }

    function showCBadge(text, color) {
        var badge = document.getElementById('showBadgeConnect');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'showBadgeConnect';
            document.body.appendChild(badge);
        }
        badge.textContent = text;
        badge.style.color = color;
        badge.style.borderColor = color;
        badge.classList.remove('visible');
        void badge.offsetWidth; // перезапуск анимации появления
        badge.classList.add('visible');
        clearTimeout(showCBadge._t);
        showCBadge._t = setTimeout(function () { badge.classList.remove('visible'); }, 1400);
    }

    function ensureLayer() {
        if (!(window.Konva && Konva.stages && Konva.stages.length)) return;
        if (!connectLayer) {
            connectLayer = new Konva.Layer({ listening: false });
            Konva.stages[0].add(connectLayer);
        }
        connectLayer.moveToTop();
    }

    // Объект пары под пальцем/курсором: getIntersection ждёт экранные
    // координаты контейнера — сюда идёт screenPos
    function nodeUnderPointer() {
        var stage = Konva.stages[0];
        var p = screenPos();
        if (!p) return null;
        var hit = stage.getIntersection(p);
        var sid = hit ? shapeIdOf(hit) : null;
        return sid ? findNodeById(sid) : null;
    }

    // Проверка для draw.js: «штрих начался на участнике пары?».
    // Принимает координаты СЦЕНЫ, пересчитывает в экранные —
    // getIntersection ждёт именно их
    window.connectIsParticipant = function (stagePos) {
        if (!window.SHOW_MODE) return false;
        if (!meta().participants.length) return false;
        if (!(window.Konva && Konva.stages && Konva.stages.length) || !stagePos) return false;
        var st = Konva.stages[0];
        var kx = st.scaleX() || 1, ky = st.scaleY() || 1;
        var off = st.position() || { x: 0, y: 0 };
        var screen = { x: stagePos.x * kx + off.x, y: stagePos.y * ky + off.y };
        var hit = st.getIntersection(screen);
        var sid = hit ? shapeIdOf(hit) : null;
        return sid ? !!findNodeById(sid) : false;
    };

    // Ластик: удаляет подтверждённую линию, если палец близко к ней.
    // Принимает ЭКРАННЫЕ координаты (как у getIntersection),
    // пересчитывает в координаты сцены — линии живут в них
    window.connectEraseAt = function (screenP) {
        if (!connectLayer || !links.length || !screenP) return false;
        var st = Konva.stages[0];
        var kx = st.scaleX() || 1, ky = st.scaleY() || 1;
        var off = st.position() || { x: 0, y: 0 };
        var p = { x: (screenP.x - off.x) / kx, y: (screenP.y - off.y) / ky };
        var R = 14;

        for (var i = links.length - 1; i >= 0; i--) {
            var line = links[i].line;
            var pts = line.points();
            var hit = false;
            for (var j = 0; j + 3 < pts.length; j += 2) {
                if (distToSegment(p, pts[j], pts[j + 1], pts[j + 2], pts[j + 3]) <= R) {
                    hit = true;
                    break;
                }
            }
            if (hit) {
                var entry = links[i];
                links.splice(i, 1);
                line.remove();
                drawHighlights();
                connectLayer.batchDraw();

                if (typeof window.showHistoryPush === 'function') {
                    window.showHistoryPush({
                        undo: function () {
                            connectLayer.add(entry.line);
                            links.push(entry);
                            drawHighlights();
                            connectLayer.batchDraw();
                        },
                        redo: function () {
                            for (var k = 0; k < links.length; k++) {
                                if (links[k] === entry) { links.splice(k, 1); break; }
                            }
                            entry.line.remove();
                            drawHighlights();
                            connectLayer.batchDraw();
                        }
                    });
                }
                return true;
            }
        }
        return false;
    };

    // Расстояние от точки до отрезка — для попадания ластиком в линию
    function distToSegment(p, x1, y1, x2, y2) {
        var dx = x2 - x1, dy = y2 - y1;
        var l2 = dx * dx + dy * dy;
        if (!l2) return Math.sqrt((p.x - x1) * (p.x - x1) + (p.y - y1) * (p.y - y1));
        var t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / l2));
        var cx = x1 + t * dx, cy = y1 + t * dy;
        return Math.sqrt((p.x - cx) * (p.x - cx) + (p.y - cy) * (p.y - cy));
    }

    // «Очистить всё»: убрать/вернуть все подтверждённые линии
    window.connectClearDrawnLines = function () {
        if (!connectLayer) return null;
        var removed = links.slice();
        if (!removed.length) return null;
        links = [];
        removed.forEach(function (l) { l.line.remove(); });
        drawHighlights();
        connectLayer.batchDraw();
        return removed;
    };

    window.connectRestoreLines = function (arr) {
        if (!connectLayer || !arr) return;
        arr.forEach(function (e) {
            connectLayer.add(e.line);
            links.push(e);
        });
        drawHighlights();
        connectLayer.batchDraw();
    };

    window.connectRemoveLines = function (arr) {
        if (!connectLayer || !arr) return;
        arr.forEach(function (e) {
            for (var i = 0; i < links.length; i++) {
                if (links[i] === e) { links.splice(i, 1); break; }
            }
            e.line.remove();
        });
        drawHighlights();
        connectLayer.batchDraw();
    };

    function onDown() {
        if (!window.SHOW_MODE) return;
        // Ластик активен — соединение не реагирует на касания
        if (typeof window.showEraserMode === 'function' && window.showEraserMode()) return;
        ensureLayer();
        if (!connectLayer) return;

        // Смена слайда: сброс линий/истории, запрос метаданных нового
        if (typeof currentSlideIndex !== 'undefined' && currentSlideIndex !== lastSlide) {
            lastSlide = currentSlideIndex;
            links = [];
            firstNode = null;
            discardStroke();
            clearSelect();
            rebuild();
            // История относится к конкретному слайду
            if (typeof window.showHistoryClear === 'function') window.showHistoryClear();
        }

        requestMeta(); // если метаданные ещё не пришли — догоняем
        if (!meta().participants.length) return; // пар нет или ещё грузятся

        var pos = stageCoords();
        if (!pos) return;
        downPos = pos;

        var node = nodeUnderPointer();

        // Нажатие мимо участников: соединение молчит (карандаш рисует),
        // а клик без движения позже снимет выбор
        if (!node) return;

        // Выбираем первый объект, если ещё не выбран
        if (!firstNode) {
            firstNode = node;
            drawSelect(node);
        }

        // Начинаем штрих: за пальцем тянется нарисованная линия
        beginStroke(pos);
    }

    function onMove() {
        if (!window.SHOW_MODE) return;

        // Штрих растёт за пальцем/карандашом — в координатах сцены
        if (activeStroke) extendStroke(stageCoords());
    }

    function onUp() {
        if (!window.SHOW_MODE) return;
        var pos = stageCoords();

        // Был штрих от участника пары — решаем его судьбу
        if (activeStroke) {
            var endNode = nodeUnderPointer();
            var moved = strokeMoved > 24; // порог «клик или линия»

            if (endNode && endNode !== firstNode) {
                if (moved) {
                    // Ребёнок вёл линию — фиксируем её формой руки
                    commitStroke(firstNode, endNode);
                } else {
                    // Клик-клик: прямая между центрами
                    discardStroke();
                    finishLink(firstNode, endNode);
                }
                firstNode = null;
                clearSelect();
                drawHighlights();
                downPos = null;
                return;
            }

            // Штрих закончился на первом объекте или мимо — стираем
            discardStroke();
            if (!moved && endNode === firstNode) {
                // Клик по первому: выбор остаётся, ждём второй объект
                downPos = null;
                return;
            }
            firstNode = null;
            clearSelect();
            downPos = null;
            return;
        }

        // Штриха соединения не было: короткое нажатие мимо участников
        // снимает выбор (длинное — это было рисование карандашом)
        if (firstNode && downPos && pos) {
            var dx = pos.x - downPos.x, dy = pos.y - downPos.y;
            if (dx * dx + dy * dy < 100) {
                firstNode = null;
                clearSelect();
            }
        }
        downPos = null;
    }

    function onCancel() {
        // Система прервала жест (ладонь на доске, входящий вызов):
        // убираем всё недоведённое
        discardStroke();
        firstNode = null;
        clearSelect();
        downPos = null;
    }

    /* Периодический обход: держим слой поверх, пересобираем участников
       после смены слайда или восстановления картинок. */
    function scan() {
        if (!(window.Konva && Konva.stages && Konva.stages.length)) return;
        requestMeta();
        var m = meta();
        if (!m.participants.length) return;
        var ready = participants.length && participants.every(function (n) {
            return !!n.getStage();
        });
        if (!ready) rebuild();
        ensureLayer();
    }
    setInterval(scan, 400);

    // События stage: только pointer-события — мышь, палец и стилус доски
    // приходят одним потоком; mouse/touch не подписываем — было бы двоение
    (function bindStage() {
        if (!(window.Konva && Konva.stages && Konva.stages.length)) {
            setTimeout(bindStage, 200);
            return;
        }
        var st = Konva.stages[0];

        if (window.PointerEvent) {
            st.on('pointerdown', onDown);
            st.on('pointermove', onMove);
            st.on('pointerup', onUp);
            st.on('pointercancel', onCancel);
        } else {
            // Запасной путь для очень старых браузеров
            st.on('mousedown touchstart', onDown);
            st.on('mousemove touchmove', onMove);
            st.on('mouseup touchend', onUp);
        }
    })();

    /* Кнопка «Сбросить» — общая с «Перетаскиванием»: каждый скрипт
       сбрасывает свою часть. */
    var resetBtn = document.getElementById('showResetBtn');
    if (resetBtn) resetBtn.addEventListener('click', clearAll);
})();
