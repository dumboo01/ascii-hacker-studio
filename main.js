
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
let outputUrl = null;
let recorder = null;
let recordedChunks = [];
let busy = false;
let stopRequested = false;
let animationFrame = null;

const asciiCanvas = document.createElement("canvas");
const asciiCtx = asciiCanvas.getContext("2d", {
  willReadFrequently: true
});

const codeCanvas = document.createElement("canvas");
const codeCtx = codeCanvas.getContext("2d");

function setStatus(message) {
  $("renderStatus").textContent = message;
}

function setProgress(value, label) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));

  $("progressBar").style.width = `${percent}%`;
  $("progressPercent").textContent = `${percent}%`;
  $("progressText").textContent = label;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function updateSettings() {
  $("columnsValue").textContent =
    `${columnsInput.value} columns`;

  $("introValue").textContent =
    `${introInput.value} seconds`;
}

columnsInput.addEventListener("input", updateSettings);
introInput.addEventListener("input", updateSettings);

function waitForVideoReady(video, timeout = 20000) {
  return new Promise((resolve, reject) => {
    if (
      video.readyState >= 2 &&
      video.videoWidth > 0
    ) {
      resolve();
      return;
    }

    let timer;

    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("loadeddata", check);
      video.removeEventListener("canplay", check);
      video.removeEventListener("error", onError);
    };

    const check = () => {
      if (
        video.readyState >= 2 &&
        video.videoWidth > 0
      ) {
        cleanup();
        resolve();
      }
    };

    const onError = () => {
      cleanup();
      reject(
        new Error("Video could not be loaded. Try another video.")
      );
    };

    timer = setTimeout(() => {
      cleanup();
      reject(
        new Error("Video loading timed out. Please reload and retry.")
      );
    }, timeout);

    video.addEventListener("loadeddata", check);
    video.addEventListener("canplay", check);
    video.addEventListener("error", onError);

    check();
  });
}

function loadFile(file) {
  if (!file || !file.type.startsWith("video/")) {
    setStatus("Please select a valid video.");
    return;
  }

  if (busy) return;

  selectedFile = file;

  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
  }

  objectUrl = URL.createObjectURL(file);

  sourceVideo.pause();
  sourceVideo.src = objectUrl;
  sourceVideo.muted = true;
  sourceVideo.preload = "auto";
  sourceVideo.load();

  $("fileName").textContent = file.name;
  $("fileInfo").textContent =
    `${formatBytes(file.size)} · ${file.type}`;

  $("fileMeta").hidden = false;
  dropzone.hidden = true;
  $("placeholder").hidden = false;
  $("resultPanel").hidden = true;

  startButton.disabled = false;

  setStatus("Video selected. Ready to generate.");
  setProgress(0, "READY");
}

videoInput.addEventListener("change", (event) => {
  loadFile(event.target.files[0]);
});

["dragenter", "dragover"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  });
});

dropzone.addEventListener("drop", (event) => {
  loadFile(event.dataTransfer.files[0]);
});

$("removeVideo").addEventListener("click", () => {
  if (busy) return;

  selectedFile = null;

  sourceVideo.pause();
  sourceVideo.removeAttribute("src");
  sourceVideo.load();

  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }

  videoInput.value = "";

  $("fileMeta").hidden = true;
  $("resultPanel").hidden = true;
  $("placeholder").hidden = false;

  dropzone.hidden = false;
  startButton.disabled = true;

  ctx.fillStyle = "#030605";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  setStatus("Choose a video to begin.");
  setProgress(0, "READY");
});

function setupRenderCanvases() {
  const cols = Number(columnsInput.value);

  const aspect =
    sourceVideo.videoHeight / sourceVideo.videoWidth;

  const rows = Math.max(
    1,
    Math.round(cols * aspect * 0.55)
  );

  asciiCanvas.width = cols;
  asciiCanvas.height = rows;

  codeCanvas.width = canvas.width;
  codeCanvas.height = canvas.height;

  codeCtx.fillStyle = "#020604";
  codeCtx.fillRect(
    0,
    0,
    codeCanvas.width,
    codeCanvas.height
  );

  if (greenInput.checked) {
    codeCtx.font = "12px monospace";
    codeCtx.fillStyle = "rgba(0,190,85,.24)";

    for (
      let y = 12;
      y < codeCanvas.height;
      y += 18
    ) {
      let line = "";

      for (let x = 0; x < cols; x++) {
        line += CHARS[
          Math.floor(Math.random() * CHARS.length)
        ];
      }

      codeCtx.fillText(line, 2, y);
    }
  }
}

function drawAsciiFrame() {
  if (
    sourceVideo.readyState < 2 ||
    !sourceVideo.videoWidth
  ) {
    return;
  }

  const cols = asciiCanvas.width;
  const rows = asciiCanvas.height;

  asciiCtx.drawImage(
    sourceVideo,
    0,
    0,
    cols,
    rows
  );

  const pixels = asciiCtx.getImageData(
    0,
    0,
    cols,
    rows
  ).data;

  ctx.fillStyle = "#020403";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cellW = canvas.width / cols;
  const cellH = canvas.height / rows;

  const fontSize = Math.max(
    5,
    Math.floor(cellH * 0.92)
  );

  ctx.font = `${fontSize}px monospace`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#e4f5e9";

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const index = (y * cols + x) * 4;

      const brightness =
        pixels[index] * 0.299 +
        pixels[index + 1] * 0.587 +
        pixels[index + 2] * 0.114;

      const charIndex = Math.min(
        CHARS.length - 1,
        Math.floor(
          brightness / 256 * CHARS.length
        )
      );

      ctx.fillText(
        CHARS[charIndex],
        x * cellW,
        y * cellH
      );
    }
  }
}

function drawIntro(progress) {
  const smooth =
    progress * progress * (3 - 2 * progress);

  const scanY =
    -canvas.height * 0.12 +
    smooth * (canvas.height * 1.24);

  const band = Math.max(
    35,
    canvas.height / 8
  );

  ctx.fillStyle = "#020403";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (greenInput.checked) {
    ctx.drawImage(codeCanvas, 0, 0);
  }

  const top = Math.max(
    0,
    Math.floor(scanY - band)
  );

  const bottom = Math.min(
    canvas.height,
    Math.ceil(scanY + band)
  );

  if (bottom > top) {
    ctx.save();

    ctx.beginPath();
    ctx.rect(
      0,
      top,
      canvas.width,
      bottom - top
    );

    ctx.clip();
    ctx.globalAlpha = 0.15 + 0.85 * smooth;

    drawAsciiFrame();

    ctx.restore();
  }

  if (
    greenInput.checked &&
    scanY >= 0 &&
    scanY <= canvas.height
  ) {
    const glow = ctx.createLinearGradient(
      0,
      scanY - 12,
      0,
      scanY + 12
    );

    glow.addColorStop(
      0,
      "rgba(0,255,100,0)"
    );

    glow.addColorStop(
      0.5,
      "rgba(0,210,85,.28)"
    );

    glow.addColorStop(
      1,
      "rgba(0,255,100,0)"
    );

    ctx.fillStyle = glow;
    ctx.fillRect(
      0,
      scanY - 12,
      canvas.width,
      24
    );

    ctx.fillStyle = "rgba(0,220,90,.7)";
    ctx.fillRect(
      0,
      scanY,
      canvas.width,
      1
    );
  }
}

function chooseMimeType() {
  const types = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];

  return types.find((type) =>
    MediaRecorder.isTypeSupported(type)
  ) || "";
}

function makeCombinedStream() {
  const videoStream = canvas.captureStream(30);

  let sourceStream = null;
  let audioAvailable = false;

  const capture =
    sourceVideo.captureStream ||
    sourceVideo.mozCaptureStream;

  if (capture) {
    try {
      sourceStream = capture.call(sourceVideo);

      const audioTracks = sourceStream.getAudioTracks();

      audioTracks.forEach((track) => {
        videoStream.addTrack(track);
      });

      audioAvailable = audioTracks.length > 0;
    } catch (error) {
      console.warn("Audio capture unavailable:", error);
    }
  }

  return {
    combined: videoStream,
    sourceStream,
    audioAvailable
  };
}

async function startGeneration() {
  if (!selectedFile || busy) return;

  if (
    !("MediaRecorder" in window) ||
    !canvas.captureStream
  ) {
    setStatus(
      "Your browser does not support recording. Try updated Chrome."
    );
    return;
  }

  busy = true;
  stopRequested = false;
  recordedChunks = [];

  startButton.disabled = true;
  startButton.innerHTML =
    "<span>Preparing video...</span><b>◌</b>";

  $("resultPanel").hidden = true;
  $("placeholder").hidden = true;

  setProgress(0, "PREPARING");
  setStatus("Loading video...");

  let combined = null;
  let sourceStream = null;
  let recordingDone = null;

  try {
    await waitForVideoReady(sourceVideo);

    if (
      !Number.isFinite(sourceVideo.duration) ||
      sourceVideo.duration <= 0
    ) {
      throw new Error("Could not detect video duration.");
    }

    setupRenderCanvases();
    drawAsciiFrame();

    const streams = makeCombinedStream();

    combined = streams.combined;
    sourceStream = streams.sourceStream;

    const mimeType = chooseMimeType();

    recorder = new MediaRecorder(
      combined,
      mimeType ? { mimeType } : undefined
    );

    recordingDone = new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      recorder.onerror = () => {
        reject(
          new Error("Recording failed. Try a smaller video.")
        );
      };

      recorder.onstop = resolve;
    });

    recorder.start(1000);

    const fps = 30;

    const introSeconds = Number(introInput.value);

    const introFrames = Math.max(
      0,
      Math.round(introSeconds * fps)
    );

    const duration = sourceVideo.duration;

    sourceVideo.pause();
    sourceVideo.muted = false;

    sourceVideo.currentTime = 0;

    await new Promise((resolve, reject) => {
      if (sourceVideo.readyState >= 2) {
        resolve();
        return;
      }

      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Video seek timed out."));
      }, 10000);

      const cleanup = () => {
        clearTimeout(timer);
        sourceVideo.removeEventListener("seeked", done);
        sourceVideo.removeEventListener("error", failed);
      };

      const done = () => {
        cleanup();
        resolve();
      };

      const failed = () => {
        cleanup();
        reject(new Error("Could not reset video."));
      };

      sourceVideo.addEventListener("seeked", done);
      sourceVideo.addEventListener("error", failed);
    });

    setStatus("Creating hacker-style intro...");

    for (let i = 0; i < introFrames; i++) {
      if (stopRequested) break;

      drawIntro((i + 1) / introFrames);

      setProgress(
        ((i + 1) / introFrames) * 10,
        "INTRO SCAN"
      );

      await new Promise((resolve) =>
        setTimeout(resolve, 1000 / fps)
      );
    }

    if (!stopRequested) {
      setStatus("Rendering ASCII video...");

      await sourceVideo.play();

      await new Promise((resolve) => {
        const renderTick = () => {
          if (
            stopRequested ||
            sourceVideo.ended
          ) {
            resolve();
            return;
          }

          drawAsciiFrame();

          const progress =
            sourceVideo.currentTime / duration;

          setProgress(
            10 + progress * 90,
            "ASCII RENDER"
          );

          animationFrame =
            requestAnimationFrame(renderTick);
        };

        sourceVideo.onended = resolve;

        animationFrame =
          requestAnimationFrame(renderTick);
      });
    }

    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }

    sourceVideo.pause();

    if (recorder.state !== "inactive") {
      recorder.stop();
    }

    await recordingDone;

    if (!recordedChunks.length) {
      throw new Error("No video data was recorded.");
    }

    const blob = new Blob(
      recordedChunks,
      {
        type: recorder.mimeType || "video/webm"
      }
    );

    if (outputUrl) {
      URL.revokeObjectURL(outputUrl);
    }

    outputUrl = URL.createObjectURL(blob);

    $("downloadButton").href = outputUrl;
    $("resultName").textContent =
      "ascii-hacker-video.webm";

    $("resultPanel").hidden = false;

    setProgress(100, "COMPLETE");

    setStatus(
      streams.audioAvailable
        ? `Export complete · ${formatBytes(blob.size)} · Audio included`
        : `Export complete · ${formatBytes(blob.size)} · Audio unavailable`
    );

  } catch (error) {
    console.error(error);

    setStatus(
      error.message || "Something went wrong."
    );

    if (
      recorder &&
      recorder.state !== "inactive"
    ) {
      recorder.stop();

      if (recordingDone) {
        await recordingDone.catch(() => {});
      }
    }

  } finally {
    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }

    sourceVideo.pause();

    if (sourceStream) {
      sourceStream.getTracks().forEach((track) => {
        track.stop();
      });
    }

    if (combined) {
      combined.getTracks().forEach((track) => {
        track.stop();
      });
    }

    busy = false;

    startButton.disabled = !selectedFile;

    startButton.innerHTML =
      "<span>Generate ASCII video</span><b>↗</b>";
  }
}

startButton.addEventListener(
  "click",
  startGeneration
);

window.addEventListener("beforeunload", () => {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  if (outputUrl) URL.revokeObjectURL(outputUrl);
});

ctx.fillStyle = "#030605";
ctx.fillRect(0, 0, canvas.width, canvas.height);

updateSettings();
