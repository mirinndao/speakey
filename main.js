// 1. Web Audio APIの初期化
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let audioBuffer_a = null;   // 読み込んだ音声データ
let audioBuffer_u = null;
let currentSource_a = null; // 現在再生中のノード
let currentSource_u = null;
let gainNode_a = null; // 音量調整用ノード
let gainNode_u = null; // 音量調整用ノード

/** @type {HTMLCanvasElement | null} */
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const main_text = document.getElementById('main_text');

const img = new Image();
img.src = 'image/speaki.png';

async function loadSound(url, f) {
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    f((await audioCtx.decodeAudioData(arrayBuffer)));
    console.log("loaded");
}
loadSound('./sound/aau.wav', (audio) => { audioBuffer_a = audio; });
loadSound('./sound/uuu.wav', (audio) => {
    audioBuffer_u = audio;
    main_text.textContent = "オレンジ内をタップして(音あり)";
});

const drawW = 300;     // 画像の幅
const drawH = 300;     // 画像の基準の高さ
let baseX;
let bottomY;
const minGapY = 30;    // 下辺との最小距離（ゼロ割防止）
const minScaleY = 0.2; // 最小の縦倍率

const anchorX = 150;       // 左端から内側40px
const baseAnchorY = 80;   // 基準となるアンカーのY位置（上辺から24px下）
const anchorYRatio = 0; // マウスのY移動量のうち、アンカー自身のYズレに回す割合

let restX;
let restY;
const ease = 0.25;

let rafId = null;
let anchorY = baseAnchorY;
let targetX;
let targetY;
let isDragging = false;

// canvas
function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(rect.width * dpr * 0.9);
    canvas.height = Math.round(rect.height * dpr * 0.7);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    baseX = (canvas.width - drawW) * 0.5;     // 固定する下辺の左端X
    bottomY = canvas.height;   // 固定する下辺のY
    restY = canvas.height - drawH + baseAnchorY;

    restX = baseX + anchorX;
    targetX = restX;
    targetY = restY;

    render();
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

function updateFromPointer(pos) {
    const deltaY = pos.y - restY;

    // マウスの上下移動に合わせてアンカーのローカルYもずらす
    anchorY = Math.min(
        Math.max(baseAnchorY + deltaY * anchorYRatio, 0),
        drawH - minGapY
    );

    targetX = pos.x;
    targetY = Math.min(pos.y, bottomY - (drawH - anchorY) * minScaleY);

}

function render() {
    const localDistToBottom = drawH - anchorY;
    const scaleY = Math.max((bottomY - targetY) / localDistToBottom, minScaleY);
    const topY = bottomY - scaleY * drawH;

    const shearX = (targetX - (baseX + anchorX)) / (anchorY - drawH);
    const topLeftX = baseX - shearX * drawW;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#e1c158';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 平行四辺形に変形して描画
    ctx.setTransform(1, 0, shearX, scaleY, topLeftX, topY);
    ctx.drawImage(img, 0, 0, drawW, drawH);

    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const vol = Math.min(Math.max(shearX, -1), 1);

    if (!audioBuffer_a || !audioBuffer_u || !currentSource_a || !currentSource_u) return;
    currentSource_a.playbackRate.value = parseFloat(scaleY * 0.2 + 0.5);
    currentSource_u.playbackRate.value = parseFloat(scaleY * 0.2 + 0.5 + 0.1);

    // gainNode_u.gain.value = parseFloat(-1);
    gainNode_a.gain.value = parseFloat(0 - vol);
    gainNode_u.gain.value = parseFloat(Math.max(vol - 1, -1));
}

function tick() {
    if (!isDragging) {
        targetX += (restX - targetX) * ease;
        targetY += (restY - targetY) * ease;
        anchorY += (baseAnchorY - anchorY) * ease;

        const isSettled =
            Math.abs(restX - targetX) < 0.1 &&
            Math.abs(restY - targetY) < 0.1 &&
            Math.abs(baseAnchorY - anchorY) < 0.1;

        if (isSettled) {
            targetX = restX;
            targetY = restY;
            anchorY = baseAnchorY;
            render();
            rafId = null;
            return;
        }
    }

    render();
    rafId = requestAnimationFrame(tick);
}

function startLoop() {
    if (rafId === null) {
        rafId = requestAnimationFrame(tick);
    }
}

function startSound() {
    if (!audioBuffer_a || !audioBuffer_u) return; // まだ読み込めていない場合は何もしない

    // ブラウザの自動再生制限を解除
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    // 再生用のソースを作成
    currentSource_a = audioCtx.createBufferSource();
    currentSource_a.buffer = audioBuffer_a;
    currentSource_u = audioCtx.createBufferSource();
    currentSource_u.buffer = audioBuffer_u;

    // ループ再生を有効にする
    currentSource_a.loop = true;
    currentSource_u.loop = true;

    // 音量ノードを作成して接続
    gainNode_a = audioCtx.createGain();
    gainNode_u = audioCtx.createGain();

    // Source -> GainNode -> スピーカー
    currentSource_a.connect(gainNode_a);
    currentSource_u.connect(gainNode_u);
    gainNode_a.connect(audioCtx.destination);
    gainNode_u.connect(audioCtx.destination);

    // スピーカーへ接続して再生
    currentSource_a.connect(audioCtx.destination);
    currentSource_u.connect(audioCtx.destination);
    currentSource_a.start();
    currentSource_u.start();
}
// 4. 再生停止
function stopSound() {
    if (currentSource_a) {
        currentSource_a.stop();
        currentSource_a.disconnect();
        currentSource_a = null;
    }
    if (currentSource_u) {
        currentSource_u.stop();
        currentSource_u.disconnect();
        currentSource_u = null;
    }
}


function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
}

canvas.addEventListener('pointerdown', (e) => {
    if (isDragging) return;
    isDragging = true;
    canvas.setPointerCapture(e.pointerId);
    startSound();
    updateFromPointer(getCanvasPos(e));
    startLoop();
});

canvas.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    updateFromPointer(getCanvasPos(e));
});

function endDrag() {
    isDragging = false;
    startLoop();
    stopSound();
}

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);


// PCでのスクロール禁止
document.addEventListener("mousewheel", scroll_control, { passive: false });
// スマホでのタッチ操作でのスクロール禁止
document.addEventListener("touchmove", scroll_control, { passive: false });

function scroll_control(event) {
    event.preventDefault();
}

img.onload = render;