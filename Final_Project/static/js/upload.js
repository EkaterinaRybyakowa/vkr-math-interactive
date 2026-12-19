// upload.js — загрузка картинок с компьютера: иллюстрации, карточки
// для перетаскивания (с именем) и фоны слайдов.
// Требует маршрут /upload_image (см. routes.py).
'use strict';

var MAX_UPLOAD_SIZE = 2 * 1024 * 1024; // 2 МБ

function getUploadCsrf() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.content : '';
}

// Общая отправка файла на сервер
function sendFile(file, onSuccess) {
    if (!file) return;
    if (file.size > MAX_UPLOAD_SIZE) {
        alert('Файл больше 2 МБ. Выберите картинку поменьше.');
        return;
    }
    const form = new FormData();
    form.append('file', file);
    fetch('/upload_image', {
        method: 'POST',
        headers: { 'X-CSRFToken': getUploadCsrf() },
        body: form
    })
    .then(r => r.json())
    .then(data => {
        if (data.success) {
            onSuccess(data);
        } else {
            alert('Ошибка: ' + (data.error || 'не удалось загрузить файл'));
        }
    })
    .catch(err => { console.error(err); alert('Ошибка сети: ' + err.message); });
}

/* === ИЛЛЮСТРАЦИЯ / КАРТОЧКА НА ХОЛСТЕ === */

function uploadUserImage() {
    const input = document.getElementById('imageUpload');
    if (!input) return;
    input.onchange = function () {
        const file = input.files[0];
        input.value = '';
        if (!file) return;
        sendFile(file, function (d) {
            // Имя превращает картинку в перетаскиваемую карточку:
            // она появится в списке «Правильная картинка» у зон ответа
            const name = (prompt(
                'Название картинки (например: Кот, Морковь, apple).\n' +
                'С именем картинку можно перетаскивать в зоны ответа.\n' +
                'Оставьте пустым — будет обычная иллюстрация.'
            ) || '').trim();
            addImageToCanvas(d.url, name);
        });
    };
    input.click();
}

function addImageToCanvas(url, label) {
    const img = new window.Image();
    img.onload = function () {
        // Вписываем в квадрат 150×150 с сохранением пропорций
        const k = Math.min(150 / img.width, 150 / img.height, 1);
        const node = new Konva.Image({
            x: 100, y: 100,
            image: img,
            width: Math.round(img.width * k),
            height: Math.round(img.height * k),
            draggable: true,
            name: 'user-image',
            id: 'user-image-' + Date.now()
        });
        node.setAttr('src', url);
        if (label) node.setAttr('label', label);
        layer.add(node);
        layer.draw();
        if (typeof renderThumbnails === 'function') renderThumbnails();
        if (typeof showProperties === 'function') showProperties(node);
    };
    img.onerror = function () { alert('Не удалось отобразить загруженную картинку.'); };
    img.src = url;
}

/* === ФОН СЛАЙДА === */

function setSlideBackgroundColor(color) {
    if (!slidesData || !layer) return;
    slidesData[currentSlideIndex].background = { type: 'color', value: color };
    applySlideBackground(layer, slidesData[currentSlideIndex].background);
    if (typeof renderThumbnails === 'function') renderThumbnails();
}

function uploadSlideBackground() {
    const input = document.getElementById('bgImageUpload');
    if (!input) return;
    input.onchange = function () {
        const file = input.files[0];
        input.value = '';
        if (!file) return;
        sendFile(file, function (d) {
            slidesData[currentSlideIndex].background = { type: 'image', src: d.url };
            applySlideBackground(layer, slidesData[currentSlideIndex].background);
            if (typeof renderThumbnails === 'function') renderThumbnails();
        });
    };
    input.click();
}

function resetSlideBackground() {
    if (!slidesData || !layer) return;
    slidesData[currentSlideIndex].background = null;
    applySlideBackground(layer, null);
    if (typeof renderThumbnails === 'function') renderThumbnails();
}

// Применяет фон к слою: цвет — на белый прямоугольник bg,
// картинку — узлом bg-image. Картинка грузится асинхронно, поэтому
// после добавления её обязательно опускаем на дно слоя — иначе она
// ложится поверх контента, который уже нарисован.
function applySlideBackground(targetLayer, background) {
    if (!targetLayer) return;
    const oldImg = targetLayer.findOne('#bg-image');
    if (oldImg) oldImg.destroy();
    const bg = targetLayer.findOne('#bg');

    if (!background || background.type === 'color') {
        if (bg) bg.fill((background && background.value) || '#ffffff');
        targetLayer.batchDraw();
        return;
    }

    // background.type === 'image'
    if (bg) bg.fill('#ffffff');
    const img = new window.Image();
    img.onload = function () {
        // Слой мог быть уже разрушен при переключении слайдов
        if (!targetLayer.getStage()) return;
        const node = new Konva.Image({
            x: 0, y: 0, image: img,
            width: BASE_W, height: BASE_H,
            listening: false, id: 'bg-image'
        });
        targetLayer.add(node);
        node.moveToBottom();      // картинка — вниз слоя
        if (bg) bg.moveToBottom(); // белый прямоугольник — под картинкой
        // Итоговый порядок снизу вверх: bg, bg-image, весь контент
        targetLayer.batchDraw();
    };
    img.onerror = function () { console.warn('Фон не загрузился: ' + background.src); };
    img.src = background.src;
}
