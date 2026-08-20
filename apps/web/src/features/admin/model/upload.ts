export const sha256 = async (file: File): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());

  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

export interface MeasuredImage {
  width: number;
  height: number;
  lqip?: string;
}

const LQIP_SIZE = 12;

export const readImageFile = (file: File): Promise<MeasuredImage> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();

    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = LQIP_SIZE;
      canvas.height = Math.max(1, Math.round((image.height / image.width) * LQIP_SIZE));

      const context = canvas.getContext('2d');
      const measured: MeasuredImage = { width: image.naturalWidth, height: image.naturalHeight };

      if (context) {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        measured.lqip = canvas.toDataURL('image/webp', 0.4);
      }

      URL.revokeObjectURL(url);
      resolve(measured);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('that file is not an image the browser can read'));
    };

    image.src = url;
  });
