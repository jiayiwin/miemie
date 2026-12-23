/** 按“看得见的一个字”切开：表情、旗子、带肤色的手势都算一个，不会从中间切坏 */
const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null;
export const chars = (s: string): string[] => (seg ? Array.from(seg.segment(s), (x) => x.segment) : [...s]);
export const cut = (s: string, n: number) => chars(s).slice(0, n).join('');
