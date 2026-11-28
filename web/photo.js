// A meal photo, shrunk in the browser before it is sent: the long side is at most `longest` px
// and the result is a JPEG, so a phone photo of several MB becomes a few hundred KB.
// The photo is only held in memory; it is never stored.

// Returns base64 JPEG without the "data:" prefix. Throws when the file cannot be decoded.
export async function shrinkPhoto(file, longest = 1024) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    // JPEG has no transparency: paint white first so transparent PNGs don't turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error('The photo could not be encoded.');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let start = 0; start < bytes.length; start += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
    }
    return btoa(binary);
  } finally {
    bitmap.close();
  }
}
