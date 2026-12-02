const atlasImageLimits = {icon:256, portrait:720, illustration:1280, cover:1600};
function atlasImageData(blob) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Не удалось прочитать изображение"));
    reader.readAsDataURL(blob);
  });
}
async function atlasAnimatedImage(file) {
  if (file.type === "image/gif" || file.type === "image/avif") return true;
  if (!["image/png","image/webp"].includes(file.type)) return false;
  const bytes = new DataView(await file.arrayBuffer());
  const png = file.type === "image/png";
  for (let offset = png ? 8 : 12; offset+8 <= bytes.byteLength;) {
    const type = bytes.getUint32(offset+(png ? 4 : 0));
    if (type === (png ? 0x6163544c : 0x414e494d)) return true; // acTL / ANIM
    if (type === (png ? 0x49444154 : 0x56503820)) return false; // first pixel data
    const size = bytes.getUint32(offset+(png ? 0 : 4),!png);
    offset += size+(png ? 12 : 8+(size&1));
  }
  return false;
}
async function compactAtlasImage(file, kind) {
  if (!file) return "";
  requireThat(/^image\/(png|jpeg|webp|gif|bmp|avif)$/i.test(file.type) && file.size <= 12*1024*1024,
    "Выберите PNG, JPEG, WebP, GIF, BMP или AVIF до 12 МБ.");
  let result = file, bitmap;
  try {
    if (kind && !(await atlasAnimatedImage(file))) {
      bitmap = await createImageBitmap(file);
      const ratio = Math.min(1,atlasImageLimits[kind] / Math.max(bitmap.width,bitmap.height));
      if (ratio < 1 || file.size > 200*1024) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1,Math.round(bitmap.width*ratio));
        canvas.height = Math.max(1,Math.round(bitmap.height*ratio));
        canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
        const smaller = await new Promise((resolve) => canvas.toBlob(resolve,"image/webp",.86));
        if (smaller && (ratio < 1 || smaller.size < file.size)) result = smaller;
      }
    }
  } catch {
    // Older browsers keep the original file if decoding or conversion is unavailable.
  } finally { bitmap?.close(); }
  return safeImage(await atlasImageData(result));
}
function bindAtlasImagePreview(input) {
  if (!input) return;
  const preview = document.createElement("img");
  preview.className = "atlas-upload-preview";
  preview.alt = "Предпросмотр изображения";
  preview.hidden = true;
  input.insertAdjacentElement("afterend",preview);
  let reading = 0;
  input.addEventListener("change",async () => {
    const request = ++reading, file = input.files[0];
    preview.hidden = true;
    if (!file?.type.startsWith("image/") || file.size > 12*1024*1024) return;
    try {
      const source = await atlasImageData(file);
      if (preview.isConnected && request === reading && safeImage(source)) {
        preview.src = source;
        preview.hidden = false;
      }
    } catch {}
  });
}
