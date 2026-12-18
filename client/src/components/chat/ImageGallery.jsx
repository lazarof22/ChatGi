import { Box } from '@mui/material';

/** Cuadrícula de imágenes del mensaje. Si hay más de 3, muestra 3 + mosaico con "+N". */
export default function ImageGallery({ images = [], onOpen }) {
  if (!images.length) return null;
  const count = images.length;
  const visible = count > 3 ? images.slice(0, 3) : images;
  const extra = count > 3 ? count - 3 : 0;
  const cols = count === 1 ? 1 : count === 2 ? 2 : count === 3 ? 3 : 4;
  const srcOf = (a) => `/api/files/${a._id}?inline=1`;

  return (
    <Box className={`img-gallery cols-${cols} ${count === 1 ? 'single' : ''}`}>
      {visible.map((img, i) => (
        <button key={img._id} type="button" className="img-tile" onClick={() => onOpen?.(i)} aria-label={`Abrir imagen ${i + 1} de ${count}`}>
          <img src={srcOf(img)} alt={img.originalName} loading="lazy" />
        </button>
      ))}
      {extra > 0 && (
        <button type="button" className="img-tile img-more" onClick={() => onOpen?.(3)} aria-label={`Ver las ${count} imágenes`}>
          <img src={srcOf(images[3])} alt="" loading="lazy" />
          <span className="img-more-overlay">+{extra}</span>
        </button>
      )}
    </Box>
  );
}
