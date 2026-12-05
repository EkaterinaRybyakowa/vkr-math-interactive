// show-mode.js — управление режимом показа: листание слайдов (кнопки,
// клавиатура, клик по холсту), выход в редактор, фуллскрин, счётчик.
// Подключается ТОЛЬКО в режиме показа (см. editor.html).
'use strict';

function nextSlide() {
    if (typeof slidesData !== 'undefined' && slidesData &&
        currentSlideIndex < slidesData.length - 1) {
        showSlide(currentSlideIndex + 1);
    }
    updateShowNav();
}

function prevSlide() {
    if (typeof slidesData !== 'undefined' && slidesData && currentSlideIndex > 0) {
        showSlide(currentSlideIndex - 1);
    }
    updateShowNav();
}

// Обновляет состояние стрелок и счётчик под текущий слайд
function updateShowNav() {
    if (typeof slidesData === 'undefined' || !slidesData) return;

    var prevBtn = document.getElementById('prevSlideBtn');
    var nextBtn = document.getElementById('nextSlideBtn');
    var counter = document.getElementById('slideCounter');

    if (prevBtn) prevBtn.disabled = currentSlideIndex <= 0;
    if (nextBtn) nextBtn.disabled = currentSlideIndex >= slidesData.length - 1;
    if (counter) counter.textContent = (currentSlideIndex + 1) + ' / ' + slidesData.length;
}

function exitShow() {
    if (document.fullscreenElement) {
        document.exitFullscreen();
    }
    window.location.href = window.EDITOR_URL;
}

function goFullscreen() {
    try {
        const p = document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(function () {});
    } catch (e) { /* фуллскрин недоступен — не критично */ }
}

function updateFullscreenBtn() {
    const btn = document.getElementById('fullscreenBtn');
    if (!btn) return;
    btn.style.display = document.fullscreenElement ? 'none' : '';
}

if (window.SHOW_MODE) {
    // Клавиатура: Esc — выход, стрелки/пробел/PageUp-Down — листание
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { exitShow(); return; }
        if (typeof slidesData !== 'undefined' && slidesData) {
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
                e.preventDefault(); nextSlide();
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
                e.preventDefault(); prevSlide();
            }
        }
    });

    // Клик по холсту листает вперёд (кроме режима «Рисовать»).
    // Хук ставим после создания сцены: show-mode.js выполняется раньше
    // initKonva, поэтому ждём через интервал.
    var showClickInterval = setInterval(function () {
        if (window.stage && typeof slidesData !== 'undefined' && slidesData) {
            clearInterval(showClickInterval);

            // Стартовый слайд из URL (?slide=N, с единицы; 0 — с первого)
            var start = window.SHOW_START_SLIDE;
            if (typeof start === 'number' && start >= 1 &&
                start <= slidesData.length && start !== currentSlideIndex + 1) {
                showSlide(start - 1);
            }

            stage.on('click tap', function () {
                if (typeof isDrawingMode !== 'undefined' && isDrawingMode) return;
                nextSlide();
            });

            updateShowNav();

            // Если слайд один — стрелки и счётчик не нужны
            if (slidesData.length < 2) {
                ['prevSlideBtn', 'nextSlideBtn', 'slideCounter'].forEach(function (id) {
                    var el = document.getElementById(id);
                    if (el) el.style.display = 'none';
                });
            }
        }
    }, 100);

    document.addEventListener('fullscreenchange', updateFullscreenBtn);
    updateFullscreenBtn();
}
