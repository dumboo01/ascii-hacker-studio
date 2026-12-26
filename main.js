import "./style.css";

const $ = (id) => document.getElementById(id);

const videoInput = $("videoInput");
const sourceVideo = $("sourceVideo");
const canvas = $("outputCanvas");
const ctx = canvas.getContext("2d", { alpha: false });
const dropzone = $("dropzone");
const startButton = $("startButton");
const columnsInput = $("columns");
const introInput = $("introDuration");
const greenInput = $("greenMode");
const CHARS = " .:-=+*#%@";

let selectedFile = null;
let objectUrl = null;
let animationFrame = null;
let recorder = null;
let recordedChunks = [];
let busy = false;
let stopRequested = false;
let lastFrameTime = 0;
let asciiCanvas = document.createElement("canvas");
let asciiCtx = asciiCanvas.getContext("2d", { willReadFrequently: true });
let codeCanvas = document.createElement("canvas");
let codeCtx = codeCanvas.getContext("2d");
let outputUrl = null;

function setStatus(message) {
  $("renderStatus").textContent = message;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function updateSettings() {
  $("columnsValue").textContent = `${columnsInput.value} columns`;
  $("introValue").textContent = `${introInput.value} seconds`;
}
columnsInput.addEventListener("input", updateSettings);
introInput.addEventListener("input", updateSettings);

function loadFile(file) {
  if (!file || !file.type.startsWith("video/")) {
    setStatus("Please choose a valid video file");
    return;
  }
  if (busy) return;

  selectedFile = file;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(file);
  sourceVideo.src = objectUrl;
  sourceVideo.muted = true;
  sourceVideo.load();

  $("fileName").textContent = file.name;
  $("fileInfo").textContent = `${formatBytes(file.size)} · ${file.type || "Video"}`;
  $("fileMeta").hidden = false;
  dropzone.hidden = true;
  $("placeholder").hidden = false;
  $("resultPanel").hidden = true;
  startButton.disabled = false;
  setStatus("Video loaded. Ready to generate.");
}

videoInput.addEventListener("change", (event) => loadFile(event.target.files[0]));

["dragenter", "dragover"].forEach((name) => {
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });
});
["dragleave", "drop"].forEach((name) => {
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  });
});
dropzone.addEventListener("drop", (event) => loadFile(event.dataTransfer.files[0]));

$("removeVideo").addEventListener("click", () => {
  if (busy) return;
  selectedFile = null;
  sourceVideo.pause();
  sourceVideo.removeAttribute("src");
  sourceVideo.load();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  videoInput.value = "";
  $("fileMeta").hidden = true;
  dropzone.hidden = false;
  startButton.disabled = true;
  $("placeholder").hidden = false;
  ctx.fillStyle = "#030605";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  setStatus("Choose a video to begin");
});

function setupRenderCanvases() {
  const cols = Number(columnsInput.value);
  const aspect = sourceVideo.videoHeight / sourceVideo.videoWidth || 9 / 16;
  const rows = Math.max(1, Math.round(cols * aspect * 0.55));
  asciiCanvas.width = cols;
  asciiCanvas.height = rows;
  codeCanvas.width = canvas.width;
  codeCanvas.height = canvas.height;

  codeCtx.fillStyle = "#020604";
  codeCtx.fillRect(0, 0, codeCanvas.width, codeCanvas.height);
  if (greenInput.checked) {
    codeCtx.font = "12px monospace";
    codeCtx.fillStyle = "rgba(0, 190, 85, .24)";
    for (let y = 12; y < codeCanvas.height; y += 18) {
      let line = "";
      for (let x = 0; x < cols; x++) line += CHARS[Math.floor(Math.random() * CHARS.length)];
      codeCtx.fillText(line, 2, y);
    }
  }
}

function drawAsciiFrame() {
  const cols = asciiCanvas.width;
  const rows = asciiCanvas.height;
  asciiCtx.drawImage(sourceVideo, 0, 0, cols, rows);
  const pixels = asciiCtx.getImageData(0, 0, cols, rows).data;

  ctx.fillStyle = "#020403";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cellW = canvas.width / cols;
  const cellH = canvas.height / rows;
  const fontSize = Math.max(5, Math.floor(cellH * 0.92));
  ctx.font = `${fontSize}px "Courier New", monospace`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#e4f5e9";

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const index = (y * cols + x) * 4;
      const brightness = (pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114);
      const charIndex = Math.min(CHARS.length - 1, Math.floor(brightness / 256 * CHARS.length));
      ctx.fillText(CHARS[charIndex], x * cellW, y * cellH);
    }
  }
}

function drawIntro(progress) {
  const smooth = progress * progress * (3 - 2 * progress);
  const scanY = -canvas.height * 0.12 + smooth * (canvas.height * 1.24);
  const band = Math.max(35, canvas.height / 8);

  ctx.fillStyle = "#020403";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (greenInput.checked) ctx.drawImage(codeCanvas, 0, 0);

  const top = Math.max(0, Math.floor(scanY - band));
  const bottom = Math.min(canvas.height, Math.ceil(scanY + band));
  if (bottom > top) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, canvas.width, bottom - top);
    ctx.clip();
    ctx.globalAlpha = 0.15 + 0.85 * smooth;
    drawAsciiFrame();
    ctx.restore();
  }

  if (greenInput.checked && scanY >= 0 && scanY <= canvas.height) {
    const glow = ctx.createLinearGradient(0, scanY - 12, 0, scanY + 12);
    glow.addColorStop(0, "rgba(0,255,100,0)");
    glow.addColorStop(0.5, "rgba(0,210,85,.28)");
    glow.addColorStop(1, "rgba(0,255,100,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, scanY - 12, canvas.width, 24);
    ctx.fillStyle = "rgba(0,220,90,.7)";
    ctx.fillRect(0, scanY, canvas.width, 1);
  }
}

function chooseMimeType() {
  const types = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function makeCombinedStream() {
  const videoStream = canvas.captureStream(30);
  const capture = sourceVideo.captureStream || sourceVideo.mozCaptureStream;
  if (!capture) throw new Error("This browser cannot capture the video's audio track. Try the latest Chrome or Edge.");
  const sourceStream = capture.call(sourceVideo);
  const audioTracks = sourceStream.getAudioTracks();
  if (!audioTracks.length) {
    throw new Error("No audio track was found in this video. The video may be silent or use an unsupported audio codec.");
  }
  audioTracks.forEach((track) => videoStream.addTrack(track));
  return { combined: videoStream, sourceStream };
}

async function startGeneration() {
  if (!selectedFile || busy) return;
  if (!("MediaRecorder" in window) || !canvas.captureStream) {
    setStatus("Your browser does not support video recording. Try Chrome or Edge.");
    return;
  }

  busy = true;
  stopRequested = false;
  startButton.disabled = true;
  startButton.innerHTML = "<span>Preparing video...</span><b>◌</b>";
  $("resultPanel").hidden = true;
  $("placeholder").hidden = true;
  $("progressBar").style.width = "0%";
  $("progressPercent").textContent = "0%";
  $("progressText").textContent = "PREPARING";

  try {
    if (sourceVideo.readyState < 2) {
      await new Promise((resolve, reject) => {
        sourceVideo.onloadeddata = resolve;
        sourceVideo.onerror = () => reject(new Error("Could not read this video file."));
      });
    }

    setupRenderCanvases();
    drawAsciiFrame();
    const { combined, sourceStream } = makeCombinedStream();
    recordedChunks = [];
    const mimeType = chooseMimeType();
    recorder = new MediaRecorder(combined, mimeType ? { mimeType } : undefined);

    const recordingDone = new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) recordedChunks.push(event.data);
      };
      recorder.onerror = () => reject(new Error("Recording failed. Try a shorter or smaller video."));
      recorder.onstop = resolve;
    });

    recorder.start(1000);
    const fps = 30;
    const introSeconds = Number(introInput.value);
    const introFrames = Math.round(introSeconds * fps);
    const duration = Number.isFinite(sourceVideo.duration) ? sourceVideo.duration : 0;

    sourceVideo.pause();
    sourceVideo.currentTime = 0;
    sourceVideo.muted = false;
    await new Promise((resolve) => {
      if (sourceVideo.readyState >= 2) resolve();
      else sourceVideo.addEventListener("loadeddata", resolve, { once: true });
    });

    setStatus("Creating soft hacker-style intro...");
    let introIndex = 0;
    await new Promise((resolve) => {
      const introTick = () => {
        if (stopRequested || introIndex >= introFrames) return resolve();
        const progress = (introIndex + 1) / introFrames;
        drawIntro(progress);
        introIndex++;
        $("progressText").textContent = "INTRO SCAN";
        $("progressPercent").textContent = `${Math.round(progress * 100)}%`;
        $("progressBar").style.width = `${progress * 100}%`;
        setTimeout(introTick, 1000 / fps);
      };
      introTick();
    });

    if (!stopRequested) {
      setStatus("Rendering ASCII video with original audio...");
      await sourceVideo.play();
      await new Promise((resolve) => {
        const renderTick = () => {
          if (stopRequested || sourceVideo.ended) return resolve();
          const now = performance.now();
          if (now - lastFrameTime >= 1000 / fps) {
            drawAsciiFrame();
            lastFrameTime = now;
          }
          const progress = duration ? Math.min(1, sourceVideo.currentTime / duration) : 0;
          $("progressText").textContent = "ASCII RENDER";
          $("progressPercent").textContent = `${Math.round(progress * 100)}%`;
          $("progressBar").style.width = `${progress * 100}%`;
          requestAnimationFrame(renderTick);
        };
        sourceVideo.onended = resolve;
        animationFrame = requestAnimationFrame(renderTick);
      });
    }

    sourceVideo.pause();
    if (recorder.state !== "inactive") recorder.stop();
    await recordingDone;
    sourceStream.getTracks().forEach((track) => track.stop());
    combined.getTracks().forEach((track) => track.stop());

    if (!recordedChunks.length) throw new Error("No video data was recorded. Please try again.");

    const blob = new Blob(recordedChunks, { type: recorder.mimeType || "video/webm" });
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = URL.createObjectURL(blob);
    $("downloadButton").href = outputUrl;
    $("resultName").textContent = "ascii-hacker-video.webm";
    $("resultPanel").hidden = false;
    $("progressText").textContent = "COMPLETE";
    $("progressPercent").textContent = "100%";
    $("progressBar").style.width = "100%";
    setStatus(`Export complete · ${formatBytes(blob.size)} · Audio included`);
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Something went wrong while processing.");
    if (recorder && recorder.state !== "inactive") recorder.stop();
    sourceVideo.pause();
  } finally {
    busy = false;
    startButton.disabled = !selectedFile;
    startButton.innerHTML = "<span>Generate ASCII video</span><b>↗</b>";
  }
}

startButton.addEventListener("click", startGeneration);

window.addEventListener("beforeunload", () => {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  if (outputUrl) URL.revokeObjectURL(outputUrl);
});

ctx.fillStyle = "#030605";
ctx.fillRect(0, 0, canvas.width, canvas.height);
updateSettings();