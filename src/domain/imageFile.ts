export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MIN_SIDE = 64;
export const MAX_SIDE = 16_384;
export const MAX_PIXELS = 60_000_000;

export type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

/** Reads the real format from the first bytes; names and reported types can be wrong. */
export function sniffImage(bytes: Uint8Array): ImageMime | null {
  const starts = (...signature: number[]) => signature.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  const ascii = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
  if (ascii(0) === 'RIFF' && ascii(8) === 'WEBP') return 'image/webp';
  return null;
}

/** Returns a message when the dimensions cannot be handled. */
export function checkDimensions(width: number, height: number): string | null {
  if (width < MIN_SIDE || height < MIN_SIDE) return `This image is ${width} × ${height}px. It needs to be at least ${MIN_SIDE}px on each side.`;
  if (width > MAX_SIDE || height > MAX_SIDE) return `This image is ${width} × ${height}px. The longest side can be ${MAX_SIDE}px at most, so split the capture into parts.`;
  if (width * height > MAX_PIXELS) return `This image has ${Math.round((width * height) / 1e6)} megapixels. The limit is ${MAX_PIXELS / 1e6}, so split the capture into parts.`;
  return null;
}

export class ImageFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageFileError';
  }
}

export async function openImageFile(file: Blob): Promise<{ bitmap: ImageBitmap; mime: ImageMime }> {
  if (file.size === 0) throw new ImageFileError('This file is empty.');
  if (file.size > MAX_FILE_BYTES) throw new ImageFileError(`This file is ${Math.round(file.size / 1048576)} MB. The limit is ${MAX_FILE_BYTES / 1048576} MB.`);
  const mime = sniffImage(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!mime) throw new ImageFileError('This is not a PNG, JPEG or WebP image. Save the screenshot in one of those formats and try again.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([file], { type: mime }));
  } catch {
    throw new ImageFileError('This image is damaged or incomplete and could not be opened.');
  }
  const problem = checkDimensions(bitmap.width, bitmap.height);
  if (problem) {
    bitmap.close();
    throw new ImageFileError(problem);
  }
  return { bitmap, mime };
}
