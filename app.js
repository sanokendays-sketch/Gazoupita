const acceptedFileTypes = ["image/jpeg", "image/png", "image/webp"];

const fileInput = document.getElementById("fileInput");
const uploadArea = document.getElementById("uploadArea");
const presetSelect = document.getElementById("presetSelect");
const customSizeBox = document.getElementById("customSizeBox");
const customWidthInput = document.getElementById("customWidth");
const customHeightInput = document.getElementById("customHeight");
const convertButton = document.getElementById("convertButton");
const downloadBtn = document.getElementById("downloadBtn");
const shareBtn = document.getElementById("shareBtn");
const messageArea = document.getElementById("messageArea");
const focusArea = document.getElementById("focusArea");
const focusModeNote = document.getElementById("focusModeNote");
const focusButtons = document.querySelectorAll(".focus-button");
const focusXSlider = document.getElementById("focusXSlider");
const focusYSlider = document.getElementById("focusYSlider");
const focusXValue = document.getElementById("focusXValue");
const focusYValue = document.getElementById("focusYValue");
const imageScaleSlider = document.getElementById("imageScaleSlider");
const imageScaleValue = document.getElementById("imageScaleValue");
const scaleResetButton = document.getElementById("scaleResetButton");

const originalPreview = document.getElementById("originalPreview");
const originalPreviewBox = document.getElementById("originalPreviewBox");
const originalPlaceholder = document.getElementById("originalPlaceholder");
const originalSize = document.getElementById("originalSize");

const resultPreview = document.getElementById("resultPreview");
const resultPreviewBox = document.getElementById("resultPreviewBox");
const resultPlaceholder = document.getElementById("resultPlaceholder");
const resultSize = document.getElementById("resultSize");

let originalImage = null;
let originalObjectUrl = "";
let resultObjectUrl = "";
let resultBlob = null;
let autoConvertTimer = 0;

// ファイル選択から画像を読み込みます。
fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (file) {
    loadImage(file);
  }
});

presetSelect.addEventListener("change", () => {
  customSizeBox.hidden = presetSelect.value !== "custom";
  clearResult();
  clearMessage();
});

customWidthInput.addEventListener("input", () => {
  keepDigitsOnly(customWidthInput);
  clearResult();
  clearMessage();
});

customHeightInput.addEventListener("input", () => {
  keepDigitsOnly(customHeightInput);
  clearResult();
  clearMessage();
});

convertButton.addEventListener("click", () => {
  convertImage();
});

downloadBtn.addEventListener("click", () => {
  downloadResult();
});

shareBtn.addEventListener("click", () => {
  shareResult();
});

// ドラッグ＆ドロップでも同じ読み込み処理を使います。
uploadArea.addEventListener("dragover", (event) => {
  event.preventDefault();
  uploadArea.classList.add("is-dragover", "dragover");
});

uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("is-dragover", "dragover");
});

uploadArea.addEventListener("drop", (event) => {
  event.preventDefault();
  uploadArea.classList.remove("is-dragover", "dragover");

  const file = event.dataTransfer.files[0];
  if (!file) {
    showError("画像が選択されていません。jpg / png / webp の画像を選んでください。");
    return;
  }

  loadImage(file);
});

// Ctrl+V / Cmd+V で、スクリーンショットなどを直接取り込めます。
document.addEventListener("paste", (event) => {
  const file = getImageFileFromClipboard(event);
  if (!file) {
    return;
  }

  if (originalImage && !window.confirm("クリップボードの画像で置きかえますか？\n今の画像と変換結果は消えます。")) {
    return;
  }

  event.preventDefault();
  loadImage(file);
});

document.querySelectorAll('input[name="resizeMode"]').forEach((radioButton) => {
  radioButton.addEventListener("change", () => {
    updateFocusAvailability();
    clearResult();
    clearMessage();
  });
});

focusButtons.forEach((button) => {
  button.setAttribute("aria-pressed", button.classList.contains("is-active") ? "true" : "false");
  button.addEventListener("click", () => {
    focusXSlider.value = button.dataset.focusX;
    focusYSlider.value = button.dataset.focusY;
    updateFocusUi();
    updateResultAfterFocusChange();
  });
});

focusXSlider.addEventListener("input", () => {
  updateFocusUi();
  updateResultAfterFocusChange();
});

focusYSlider.addEventListener("input", () => {
  updateFocusUi();
  updateResultAfterFocusChange();
});

imageScaleSlider.addEventListener("input", () => {
  updateScaleUi();
  updateResultAfterAdjustmentChange();
});

scaleResetButton.addEventListener("click", () => {
  imageScaleSlider.value = "100";
  updateScaleUi();
  updateResultAfterAdjustmentChange();
});

updateFocusAvailability();
updateFocusUi();
updateScaleUi();

function loadImage(file) {
  if (!isAcceptedImage(file)) {
    showError("対応していないファイル形式です。jpg / png / webp の画像を選んでください。");
    resetOriginalImage();
    return;
  }

  clearMessage();
  clearResult();

  const objectUrl = URL.createObjectURL(file);
  const image = new Image();

  image.onload = () => {
    if (originalObjectUrl) {
      URL.revokeObjectURL(originalObjectUrl);
    }

    originalObjectUrl = objectUrl;
    originalImage = image;

    originalPreview.src = objectUrl;
    originalPreview.hidden = false;
    originalPlaceholder.hidden = true;
    originalPreviewBox.classList.remove("empty");
    originalSize.textContent = `元画像：${image.naturalWidth} × ${image.naturalHeight} px`;
    convertButton.disabled = false;
  };

  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    resetOriginalImage();
    showError("画像の読み込みに失敗しました。別の画像でお試しください。");
  };

  image.src = objectUrl;
}

function getImageFileFromClipboard(event) {
  const items = event.clipboardData?.items || window.clipboardData?.items;
  if (!items) {
    return null;
  }

  for (const item of items) {
    if (item.type && item.type.startsWith("image/")) {
      return item.getAsFile();
    }
  }

  return null;
}

function isAcceptedImage(file) {
  const lowerName = file.name.toLowerCase();
  const hasSupportedExtension = /\.(jpe?g|png|webp)$/.test(lowerName);

  // 一部の環境では type が空になるため、拡張子もあわせて確認します。
  return acceptedFileTypes.includes(file.type) || hasSupportedExtension;
}

function keepDigitsOnly(input) {
  input.value = input.value.replace(/\D/g, "");
}

// 選ばれた方式で canvas に描き、PNGデータを作ります。
function convertImage() {
  if (!originalImage) {
    showError("画像が選択されていません。先に画像を選んでください。");
    return;
  }

  const targetSize = getTargetSize();
  if (!targetSize) {
    return;
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    canvas.width = targetSize.width;
    canvas.height = targetSize.height;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, targetSize.width, targetSize.height);

    const resizeMode = document.querySelector('input[name="resizeMode"]:checked').value;

    if (resizeMode === "contain") {
      drawContain(context, targetSize.width, targetSize.height);
    } else {
      drawCover(context, targetSize.width, targetSize.height);
    }

    canvas.toBlob((blob) => {
      if (!blob) {
        showError("画像の変換に失敗しました。もう一度お試しください。");
        return;
      }

      showResult(blob, targetSize.width, targetSize.height);
    }, "image/png");
  } catch (error) {
    showError("画像の変換に失敗しました。別のサイズでお試しください。");
  }
}

// 用途プリセット、またはカスタム入力から目標サイズを決めます。
function getTargetSize() {
  if (presetSelect.value !== "custom") {
    const [width, height] = presetSelect.value.split("x").map(Number);
    return { width, height };
  }

  const width = Number(customWidthInput.value);
  const height = Number(customHeightInput.value);

  if (!customWidthInput.value || !customHeightInput.value) {
    showError("カスタムサイズの幅と高さを入力してください。");
    return null;
  }

  if (width <= 0 || height <= 0) {
    showError("カスタムサイズは1以上の数字で入力してください。");
    return null;
  }

  return {
    width: Math.floor(width),
    height: Math.floor(height)
  };
}

// 指定サイズいっぱいを100%として、倍率と見せたい位置を反映して描きます。
function drawCover(context, targetWidth, targetHeight) {
  drawScaledImage(context, targetWidth, targetHeight, "cover");
}

// 画像全体が見える状態を100%として、倍率と見せたい位置を反映して描きます。
function drawContain(context, targetWidth, targetHeight) {
  drawScaledImage(context, targetWidth, targetHeight, "contain");
}

function drawScaledImage(context, targetWidth, targetHeight, mode) {
  const sourceWidth = originalImage.naturalWidth;
  const sourceHeight = originalImage.naturalHeight;
  const baseScale = mode === "cover"
    ? Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight)
    : Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const imageScale = getImageScale();
  const drawWidth = sourceWidth * baseScale * imageScale;
  const drawHeight = sourceHeight * baseScale * imageScale;
  const focusPosition = getFocusPosition();
  const drawX = getFocusedDrawOffset(targetWidth, drawWidth, focusPosition.x);
  const drawY = getFocusedDrawOffset(targetHeight, drawHeight, focusPosition.y);

  context.drawImage(originalImage, drawX, drawY, drawWidth, drawHeight);
}

function getFocusedDrawOffset(targetLength, drawLength, focusValue) {
  if (drawLength >= targetLength) {
    const maxHidden = drawLength - targetLength;
    return -((maxHidden / 2) + (maxHidden / 2) * (focusValue / 100));
  }

  const maxSpace = targetLength - drawLength;
  return (maxSpace / 2) + (maxSpace / 2) * (focusValue / 100);
}

function getFocusPosition() {
  return {
    x: Number(focusXSlider.value),
    y: Number(focusYSlider.value)
  };
}

function getImageScale() {
  return Number(imageScaleSlider.value) / 100;
}

function updateFocusUi() {
  const focusPosition = getFocusPosition();

  focusXValue.textContent = formatFocusValue(focusPosition.x, "leftRight");
  focusYValue.textContent = formatFocusValue(focusPosition.y, "topBottom");

  focusButtons.forEach((button) => {
    const isActive = Number(button.dataset.focusX) === focusPosition.x
      && Number(button.dataset.focusY) === focusPosition.y;

    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

function updateFocusAvailability() {
  const isCoverMode = getResizeMode() === "cover";

  focusArea.classList.remove("is-muted");
  focusModeNote.textContent = isCoverMode
    ? "ぴったり切り抜きと大きさ調整に合わせて、見せたい位置を動かせます。"
    : "余白ありでも、大きさ調整後の画像位置を動かせます。";

  focusButtons.forEach((button) => {
    button.disabled = false;
  });
  focusXSlider.disabled = false;
  focusYSlider.disabled = false;
}

function updateResultAfterFocusChange() {
  updateResultAfterAdjustmentChange();
}

function updateResultAfterAdjustmentChange() {
  clearMessage();

  if (!originalImage || !resultObjectUrl) {
    return;
  }

  window.clearTimeout(autoConvertTimer);
  autoConvertTimer = window.setTimeout(() => {
    convertImage();
  }, 180);
}

function getResizeMode() {
  return document.querySelector('input[name="resizeMode"]:checked').value;
}

function updateScaleUi() {
  imageScaleValue.textContent = `${imageScaleSlider.value}%`;
}

function formatFocusValue(value, direction) {
  if (value === 0) {
    return "中央";
  }

  if (direction === "leftRight") {
    return value < 0 ? `左 ${Math.abs(value)}` : `右 ${value}`;
  }

  return value < 0 ? `上 ${Math.abs(value)}` : `下 ${value}`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function showResult(blob, width, height) {
  if (resultObjectUrl) {
    URL.revokeObjectURL(resultObjectUrl);
  }

  resultBlob = blob;
  resultObjectUrl = URL.createObjectURL(blob);
  resultPreview.src = resultObjectUrl;
  resultPreview.hidden = false;
  resultPlaceholder.hidden = true;
  resultPreviewBox.classList.remove("empty");
  resultSize.textContent = `変換後：${width} × ${height} px`;

  setOutputReady(true);

  showSuccess("できました！下のボタンから保存やシェアができます。");
}

function clearResult() {
  if (resultObjectUrl) {
    URL.revokeObjectURL(resultObjectUrl);
    resultObjectUrl = "";
  }

  resultBlob = null;
  resultPreview.removeAttribute("src");
  resultPreview.hidden = true;
  resultPlaceholder.hidden = false;
  resultPreviewBox.classList.add("empty");
  resultSize.textContent = "変換後：-";
  setOutputReady(false);
}

function resetOriginalImage() {
  if (originalObjectUrl) {
    URL.revokeObjectURL(originalObjectUrl);
    originalObjectUrl = "";
  }

  originalImage = null;
  originalPreview.removeAttribute("src");
  originalPreview.hidden = true;
  originalPlaceholder.hidden = false;
  originalPreviewBox.classList.add("empty");
  originalSize.textContent = "元画像：-";
  convertButton.disabled = true;
  fileInput.value = "";
  clearResult();
}

function setOutputReady(ready) {
  downloadBtn.disabled = !ready;
  shareBtn.disabled = !ready;
}

function buildFilename(prefix) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return `${prefix}_${timestamp}.png`;
}

async function buildResultBlob() {
  return resultBlob;
}

async function downloadResult() {
  const blob = await buildResultBlob();
  if (!blob) {
    showError("先に画像を変換してください。");
    return;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildFilename("pittari");
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

async function shareResult() {
  const blob = await buildResultBlob();
  if (!blob) {
    showError("先に画像を変換してください。");
    return;
  }

  const filename = buildFilename("pittari");
  const file = new File([blob], filename, { type: "image/png" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: "画像ぴったりくん",
        text: "カメおやじAI工房で作りました"
      });
      return;
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }

      showError("共有がうまくいきませんでした。「画像を保存する」をお試しください。");
      return;
    }
  }

  showError("このブラウザは共有機能に対応していません。「画像を保存する」をお使いください。");
}

function showError(message) {
  messageArea.textContent = message;
  messageArea.className = "message error";
}

function showSuccess(message) {
  messageArea.textContent = message;
  messageArea.className = "message success";
}

function clearMessage() {
  messageArea.textContent = "";
  messageArea.className = "message";
}
