import { describe, expect, it } from 'vitest';
import { detectImageType } from '../../lib/imageValidation.js';

describe('detectImageType', () => {
  it.each([
    ['PNG', '89504e470d0a1a0a', 'image/png', '.png'],
    ['JPEG', 'ffd8ff', 'image/jpeg', '.jpg'],
    ['GIF87a', '474946383761', 'image/gif', '.gif'],
    ['GIF89a', '474946383961', 'image/gif', '.gif'],
  ])('recognizes %s signatures', (_name, hex, mimeType, extension) => {
    expect(detectImageType(Buffer.from(hex, 'hex'))).toMatchObject({
      mimeType,
      extension,
    });
  });

  it('rejects unsupported data and non-buffer input', () => {
    expect(detectImageType(Buffer.from('not an image'))).toBeNull();
    expect(detectImageType('89504e470d0a1a0a')).toBeNull();
  });
});
