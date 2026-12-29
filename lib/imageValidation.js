const imageTypes = [
  {
    mimeType: 'image/png',
    extension: '.png',
    signature: Buffer.from('89504e470d0a1a0a', 'hex'),
  },
  {
    mimeType: 'image/jpeg',
    extension: '.jpg',
    signature: Buffer.from('ffd8ff', 'hex'),
  },
  {
    mimeType: 'image/gif',
    extension: '.gif',
    signatures: [
      Buffer.from('GIF87a', 'ascii'),
      Buffer.from('GIF89a', 'ascii'),
    ],
  },
];

export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return null;
  }

  return imageTypes.find(({ signature, signatures }) =>
    (signatures || [signature]).some((expected) =>
      buffer.subarray(0, expected.length).equals(expected)
    )
  ) ?? null;
}
