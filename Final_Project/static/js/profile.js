// profile.js — профиль учителя: вкладки, модальное окно создания,
// очистка поиска, график активности. Данные графика берутся из
// window.ACTIVITY_DATA (впрыскивается в шаблоне перед этим скриптом).
'use strict';

// Переключение вкладок. Кнопка передаётся аргументом — глобальный
// event (window.event) не работает в Firefox.
function openTab(tabName, btn) {
    var i;
    var x = document.getElementsByClassName('tab-content');
    for (i = 0; i < x.length; i++) x[i].style.display = 'none';
    var tabBtns = document.getElementsByClassName('tab-btn');
    for (i = 0; i < tabBtns.length; i++) tabBtns[i].classList.remove('active');
    document.getElementById(tabName).style.display = 'block';
    btn.classList.add('active');
}

function openModal() { document.getElementById('createModal').classList.add('active'); }
function closeModal() { document.getElementById('createModal').classList.remove('active'); }

// --- ГРАФИК АКТИВНОСТИ (С ПОДСКАЗКАМИ) ---
function updateChart() {
    const period = document.getElementById('periodSelect').value;
    const data = window.ACTIVITY_DATA && window.ACTIVITY_DATA[period];
    const barsContainer = document.getElementById('chartBars');
    const labelsContainer = document.getElementById('chartLabels');

    if (!data) return;

    barsContainer.innerHTML = '';
    labelsContainer.innerHTML = '';

    const maxValue = Math.max(...data.values, 1);

    data.values.forEach((value, index) => {
        const barContainer = document.createElement('div');
        barContainer.className = 'bar-container';

        const bar = document.createElement('div');
        bar.className = 'bar';
        bar.style.height = (value / maxValue) * 100 + '%';

        if (value === 0) {
            const zeroLabel = document.createElement('span');
            zeroLabel.className = 'bar-zero';
            zeroLabel.textContent = '0';
            barContainer.appendChild(zeroLabel);
        }

        const tooltip = document.createElement('div');
        tooltip.className = 'bar-tooltip';
        tooltip.textContent = value;

        bar.addEventListener('mouseenter', () => {
            tooltip.style.opacity = '1';
            tooltip.style.visibility = 'visible';
        });
        bar.addEventListener('mouseleave', () => {
            tooltip.style.opacity = '0';
            tooltip.style.visibility = 'hidden';
        });

        bar.appendChild(tooltip);
        barContainer.appendChild(bar);
        barsContainer.appendChild(barContainer);

        const label = document.createElement('span');
        label.textContent = data.labels[index];
        labelsContainer.appendChild(label);
    });
}

document.addEventListener('DOMContentLoaded', function () {
    // Клик по затемнению закрывает модальное окно
    document.getElementById('createModal').addEventListener('click', function (e) {
        if (e.target === this) closeModal();
    });

    // Очистка поиска крестиком
    const searchInput = document.getElementById('searchInput');
    const clearBtn = document.getElementById('clearSearch');
    const searchForm = document.getElementById('searchForm');

    if (searchInput && clearBtn && searchForm) {
        function toggleClearButton() {
            clearBtn.style.display = searchInput.value.length > 0 ? 'block' : 'none';
        }
        searchInput.addEventListener('input', toggleClearButton);
        clearBtn.addEventListener('click', function () {
            searchInput.value = '';
            toggleClearButton();
            searchForm.submit();
        });
        toggleClearButton();
    }

    updateChart();
});