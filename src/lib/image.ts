export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

export function revokeIfBlob(src: string) {
  if (src.startsWith("blob:")) URL.revokeObjectURL(src);
}

export async function readImageFile(file: File) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file");
  }
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImage(src);
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error("That image could not be read");
    }
    return {
      src,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    };
  } catch (err) {
    revokeIfBlob(src);
    throw err;
  }
}

export async function copyImageBlob(blob: Blob) {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    throw new Error("Copy isn't supported in this browser");
  }
  const png =
    blob.type === "image/png"
      ? blob
      : new Blob([await blob.arrayBuffer()], { type: "image/png" });
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
