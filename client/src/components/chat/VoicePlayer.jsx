import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, IconButton, Typography } from '@mui/material';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import PauseRounded from '@mui/icons-material/PauseRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import { formatDuration } from '../../utils/format.js';

function waveformBars(seed = '', count = 30) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars = [];
  for (let i = 0; i < count; i += 1) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const base = Math.sin((i / count) * Math.PI) * 0.55 + 0.35;
    const jitter = ((hash >>> 0) % 100) / 100;
    bars.push(Math.max(0.16, Math.min(1, base * 0.65 + jitter * 0.5)));
  }
  return bars;
}

/** Reproductor de mensajes de voz con forma de onda y barra de progreso. */
export default function VoicePlayer({ attachment, own = false }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [current, setCurrent] = useState(0);
  const [error, setError] = useState(false);
  const bars = useMemo(() => waveformBars(attachment?._id || 'voice', 30), [attachment?._id]);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    setCurrent(0);
    setError(false);
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [attachment?._id]);

  if (!attachment || attachment.removed) {
    return (
      <Box className="voice-removed">
        <BlockRounded sx={{ fontSize: 18 }} />
        <Typography sx={{ fontSize: 13 }}>Mensaje de voz eliminado</Typography>
      </Box>
    );
  }

  const src = `/api/files/${attachment._id}?inline=1`;
  const duration = attachment.duration || 0;

  const togglePlay = async () => {
    if (!audioRef.current) {
      const audio = new Audio(src);
      audio.preload = 'metadata';
      audioRef.current = audio;
      audio.addEventListener('timeupdate', () => {
        const d = audio.duration && Number.isFinite(audio.duration) ? audio.duration : duration || 1;
        setCurrent(audio.currentTime);
        setProgress(Math.min(1, audio.currentTime / d));
      });
      audio.addEventListener('ended', () => {
        setPlaying(false);
        setProgress(0);
        setCurrent(0);
      });
      audio.addEventListener('pause', () => setPlaying(false));
      audio.addEventListener('play', () => setPlaying(true));
      audio.addEventListener('error', () => {
        setError(true);
        setPlaying(false);
      });
    }
    const audio = audioRef.current;
    try {
      if (audio.paused) await audio.play();
      else audio.pause();
    } catch {
      setError(true);
    }
  };

  const shownDuration = playing || current > 0 ? current : duration;

  return (
    <Box className={`voice-player ${own ? 'own' : ''}`}>
      <IconButton className="voice-play" onClick={togglePlay} aria-label={playing ? 'Pausar mensaje de voz' : 'Reproducir mensaje de voz'} size="small">
        {playing ? <PauseRounded sx={{ fontSize: 24 }} /> : <PlayArrowRounded sx={{ fontSize: 26 }} />}
      </IconButton>
      <Box className="voice-wave" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        {bars.map((h, i) => (
          <span
            key={i}
            className={`voice-bar ${i / bars.length <= progress ? 'played' : ''} ${i / bars.length < 0.02 && !playing && progress === 0 ? 'played' : ''}`}
            style={{ height: `${Math.round(h * 100)}%` }}
          />
        ))}
      </Box>
      <Typography className="voice-duration">
        {error ? 'Error' : formatDuration(shownDuration || 0)}
      </Typography>
    </Box>
  );
}
