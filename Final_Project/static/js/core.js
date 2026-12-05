// core.js — глобальное состояние, константы формата, миграция,
// вписывание холста в окно. Грузится ПЕРВЫМ: остальные файлы
// только читают объявленные здесь переменные и функции.
'use strict';

var stage = null;
var layer = null;
var transformer = null;
var checkInterval = null;
var selectedObject = null;

var gridVisible = false;
var gridShape = null;
var numberLineCounter = 0;
var numberCardCounter = 0;

const SAVED_CONTENT = window.SAVED_CONTENT || null;
const SHOW_MODE = window.SHOW_MODE || false;

// Новый формат холста — 16:9, как в PowerPoint
const BASE_W = 1280;
const BASE_H = 720;

// Старый формат (800×600) и коэффициенты миграции.
const OLD_W = 800;
const OLD_H = 600;
const KX = BASE_W / OLD_W; // 1.6 — по горизонтали
const KY = BASE_H / OLD_H; // 1.2 — по вертикали
const KS = KY;             // единый масштаб для размеров

// === МИГРАЦИЯ СТАРЫХ ЗАДАНИЙ ===
function migrateShapeData(src) {
    const d = JSON.parse(JSON.stringify(src));
    if (typeof d.x === 'number') d.x *= KX;
    if (typeof d.y === 'number') d.y *= KY;
    ['width', 'height', 'radius', 'fontSize', 'strokeWidth',
     'innerRadius', 'outerRadius', 'pointerLength', 'pointerWidth',
     'cornerRadius'].forEach(function (k) {
        if (typeof d[k] === 'number') d[k] *= KS;
    });
    if (Array.isArray(d.points)) {
        d.points = d.points.map(function (v, i) {
            return typeof v === 'number' ? v * (i % 2 === 0 ? KX : KY) : v;
        });
    }
    return d;
}

function migrateContent(content) {
    if (!content || typeof content !== 'object') return content;
    if (content.version && content.version >= 2) return content;

    const migrated = JSON.parse(JSON.stringify(content));
    migrated.version = 2;
    migrated.shapes = (migrated.shapes || []).map(migrateShapeData);
    return migrated;
}

// Вписывание холста в окно: в редакторе — с запасом, в показе — с покрытием
function fitStageToWindow() {
    if (!stage || !layer) return;

    if (!SHOW_MODE) {
        var wrapper = document.querySelector('.canvas-wrapper');
        var availW = BASE_W, availH = BASE_H;
        if (wrapper) {
            availW = Math.max(wrapper.clientWidth - 32, 100);
            availH = Math.max(wrapper.clientHeight - 32, 100);
        }
        var k = Math.min(availW / BASE_W, availH / BASE_H);
        stage.width(BASE_W * k);
        stage.height(BASE_H * k);
        stage.scale({ x: k, y: k });
        layer.draw();
        return;
    }

    var availWs = Math.max(window.innerWidth, 100);
    var availHs = Math.max(window.innerHeight, 100);
    var kShow = Math.max(availWs / BASE_W, availHs / BASE_H);
    stage.width(BASE_W * kShow);
    stage.height(BASE_H * kShow);
    stage.scale({ x: kShow, y: kShow });
    layer.draw();
}

// === МНОГОСЛАЙДОВОСТЬ: СОСТОЯНИЕ ===
// Слайды хранятся как отдельные слои Konva: переключение — это
// показ/скрытие слоя. slidesData хранит данные каждого слайда,
// gridVisible — у каждого слайда свой.
var slidesData = null;      // [{shapes: [...], gridVisible: false}, ...]
var slideLayers = [];       // Konva.Layer на каждый слайд
var currentSlideIndex = 0;
