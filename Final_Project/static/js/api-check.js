// api-check.js — запросчики серверной проверки интерактивов.
// Эталоны (пары соединений, ответы зон) живут на сервере: клиент
// отправляет идентификаторы и получает вердикт { ok: true/false }.
// CSRF-токен берётся из <meta name="csrf-token"> шаблона.
'use strict';

(function () {
    'use strict';

    function csrfToken() {
        var m = document.querySelector('meta[name="csrf-token"]');
        return m ? m.getAttribute('content') : '';
    }

    function postJson(url, data, onOk, onErr) {
        if (!url || typeof url !== 'string') {
            if (onErr) onErr(new Error('no url'));
            return;
        }
        fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken()
            },
            credentials: 'same-origin',
            body: JSON.stringify(data || {})
        })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
            .then(function (d) { if (onOk) onOk(d); })
            .catch(function (e) { if (onErr) onErr(e); });
    }

    // Проверка пары «Соединение линиями»
    window.apiCheckConnect = function (slide, aId, bId, onOk, onErr) {
        postJson(window.CHECK_CONNECT_URL, { slide: slide, aId: aId, bId: bId }, onOk, onErr);
    };

    // Метаданные пар слайда для интерфейса: участники и число пар
    // на каждого (без самих пар)
    window.apiConnectMeta = function (slide, onOk, onErr) {
        postJson(window.CONNECT_META_URL, { slide: slide }, onOk, onErr);
    };

    // Проверка перетаскивания: payload — {value: '8'} или {imageId: 'apple'}
    window.apiCheckDrop = function (slide, zoneId, payload, onOk, onErr) {
        postJson(window.CHECK_DROP_URL, { slide: slide, zoneId: zoneId, payload: payload }, onOk, onErr);
    };
})();
