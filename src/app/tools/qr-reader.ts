import { result, ToolDefinition, ToolError } from './contracts';

export const qrReaderTools: Record<string, ToolDefinition> = {
  'qr-reader': { example: '', file: { label: ['Imagen del QR','QR image'], accept: 'image/*', required: true, maxBytes: 16*1024*1024 },
    filename: 'qr-content.txt', action: ['Leer QR','Read QR'], note: ['Procesa una imagen local. El contenido se muestra como texto sin abrir enlaces.', 'Processes a local image. Content is shown as text without opening links.'],
    run: async ({ file }) => {
      if (!file || file.size > 16*1024*1024) throw new ToolError(['Selecciona una imagen de hasta 16 MiB.', 'Select an image up to 16 MiB.']);
      try {
        const { default: jsQR } = await import('jsqr');
        const image = await createImageBitmap(file);
        try {
          const ratio = Math.min(1, 2000 / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.width*ratio)); canvas.height = Math.max(1, Math.round(image.height*ratio));
          const context = canvas.getContext('2d')!;
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(pixels.data, pixels.width, pixels.height);
          if (!code) throw Error();
          return result(code.data);
        } finally { image.close(); }
      } catch { throw new ToolError(['No se encontró un código QR legible en la imagen.', 'No readable QR code was found in the image.']); }
    } },
};
