import { useEffect, useRef, useState } from 'react';
import { Box, Typography, IconButton, InputBase, CircularProgress } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { api } from '../../services/api.js';
import { formatDateTime } from '../../utils/format.js';

function highlight(text = '', q = '') {
  const query = q.trim();
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark>{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

export default function SearchPanel({ open, conversation, onClose, onJump }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const inputRef = useRef(null);
  const convId = conversation?._id;

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setError('');
      setSearched(false);
      setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open, convId]);

  useEffect(() => {
    if (!open || !convId) return undefined;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      setError('');
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      api(`/conversations/${convId}/messages/search?q=${encodeURIComponent(q)}`, { silent401: true })
        .then((data) => {
          if (cancelled) return;
          setResults(data.results || []);
          setSearched(true);
        })
        .catch((err) => {
          if (cancelled) return;
          setError(err?.message || 'No se pudo buscar.');
          setResults([]);
          setSearched(true);
        })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 280);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, open, convId]);

  if (!open) return null;

  return (
    <Box className="search-panel">
      <Box className="search-panel-input">
        <SearchRounded sx={{ fontSize: 21, color: '#1f8a8a' }} />
        <InputBase
          inputRef={inputRef}
          placeholder="Buscar mensajes en esta conversación…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose?.();
            if (e.key === 'Enter' && results.length > 0) { onJump?.(results[0]); }
          }}
          sx={{ flex: 1, fontSize: 14.5, fontWeight: 500 }}
          inputProps={{ 'aria-label': 'Buscar mensajes en esta conversación' }}
        />
        {loading && <CircularProgress size={18} sx={{ color: '#2f8f8a' }} />}
        <IconButton size="small" onClick={onClose} aria-label="Cerrar búsqueda"><CloseRounded fontSize="small" /></IconButton>
      </Box>

      {query.trim().length >= 2 && (
        <Box className="search-results">
          {error ? (
            <Typography sx={{ p: 2, fontSize: 13.5, color: '#c94843' }}>{error}</Typography>
          ) : searched && results.length === 0 && !loading ? (
            <Typography sx={{ p: 2.2, fontSize: 13.5, color: '#7a949a', textAlign: 'center' }}>
              No se encontraron mensajes con “{query.trim()}”.
            </Typography>
          ) : (
            results.map((m) => (
              <button
                key={m._id}
                type="button"
                className="search-result"
                onClick={() => { onJump?.(m); }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 0.3 }}>
                  <Typography className="search-result-name" noWrap>{m.sender?.fullName || 'Usuario'}</Typography>
                  <Typography className="search-result-date">{formatDateTime(m.createdAt)}</Typography>
                </Box>
                <Typography className="search-result-text">
                  {highlight(m.text || (m.type === 'file' ? `📎 ${m.attachments?.[0]?.originalName || 'Archivo'}` : m.type === 'image' ? '🖼️ Imagen' : m.type === 'audio' ? '🎵 Mensaje de voz' : ''), query)}
                </Typography>
              </button>
            ))
          )}
        </Box>
      )}
      {query.trim().length > 0 && query.trim().length < 2 && (
        <Typography sx={{ p: 2, fontSize: 13, color: '#8aa1a6', textAlign: 'center' }}>Escribe al menos 2 caracteres para buscar.</Typography>
      )}
    </Box>
  );
}
