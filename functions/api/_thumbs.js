/* Light copies of uploaded pictures live next to the originals under this prefix. */
export const THUMB_WIDTHS = [640, 1600];
export const thumbKey = (key, width) => `_thumbs/${width}/${key}`;
