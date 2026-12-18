import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, IconButton, Tooltip, Popover, CircularProgress, LinearProgress, Button, Checkbox,
} from '@mui/material';
import SendRounded from '@mui/icons-material/SendRounded';
import MicRounded from '@mui/icons-material/MicRounded';
import StopRounded from '@mui/icons-material/StopRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import AttachFileRounded from '@mui/icons-material/AttachFileRounded';
import SentimentSatisfiedAltRounded from '@mui/icons-material/SentimentSatisfiedAltRounded';
import ReplyRounded from '@mui/icons-material/ReplyRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DeleteForeverRounded from '@mui/icons-material/DeleteForeverRounded';
import ForwardRounded from '@mui/icons-material/ForwardRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import InsertDriveFileRounded from '@mui/icons-material/InsertDriveFileRounded';
import GraphicEqRounded from '@mui/icons-material/GraphicEqRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { useChatStore } from '../../store/chatStore.js';
import { useAuthStore } from '../../store/authStore.js';
import { emitAck } from '../../services/socket.js';
import { createUpload, resumeUpload, cancelServerUpload } from '../../services/upload.js';
import { formatBytes, formatDuration } from '../../utils/format.js';

const EmojiPicker = lazy(() => import('emoji-picker-react'));

function uid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function replyPreviewText(replyTo) {
  if (!replyTo) return '';
  if (replyTo.deleted || replyTo.type === 'deleted') return 'Mensaje eliminado';
  if (replyTo.text) return replyTo.text;
  if (replyTo.type === 'image') return '🖼️ Imagen';
  if (replyTo.type === 'audio') return '🎵 Mensaje de voz';
  if (replyTo.attachmentName) return `📎 ${replyTo.attachmentName}`;
  return 'Mensaje';
}

function audioExt(mime = '') {
  if (mime.includes('mp4')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('wav')) return 'wav';
  return 'webm';
}

export default function Composer({ conversation }) {
  const { enqueueSnackbar } = useSnackbar();
  const me = useAuthStore((s) => s.user);
  const replyTo = useChatStore((s) => s.replyTo);
  const editing = useChatStore((s) => s.editing);
  const setReplyTo = useChatStore((s) => s.setReplyTo);
  const setEditing = useChatStore((s) => s.setEditing);
  const selectionMode = useChatStore((s) => s.selectionMode);
  const selectedIds = useChatStore((s) => s.selectedIds);
  const exitSelection = useChatStore((s) => s.exitSelection);
  const toggleSelected = useChatStore((s) => s.toggleSelected);
  const openForward = useChatStore((s) => s.openForward);

  const convId = conversation?._id;
  const canSend = conversation?.canSend !== false;

  const [text, setText] = useState('');
  const [uploads, setUploads] = useState([]); // [{localId, name, size, kind, status, progress, error, attachment, duration}]
  const [sending, setSending] = useState(false);
  const [emojiAnchor, setEmojiAnchor] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null); // 'me' | 'all'
  const [deleting, setDeleting] = useState(false);

  // Entrada de voz
  const [recording, setRecording] = useState(null); // { seconds, bars }
  const [startingRec, setStartingRec] = useState(false);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const textRef = useRef('');
  const uploadsRef = useRef([]);
  const convRef = useRef(conversation);
  const replyRef = useRef(replyTo);
  const editingRef = useRef(editing);
  const typingRef = useRef({ active: false, convId: null, timer: null });
  const controllersRef = useRef(new Map()); // localId -> { abort, upload, file, conversationId, duration }
  const recorderRef = useRef(null);
  const recordStateRef = useRef(null); // { stream, chunks, seconds, cancel, timer, barsTimer, convId }
  const draftsRef = useRef(new Map());

  textRef.current = text;
  uploadsRef.current = uploads;
  convRef.current = conversation;
  replyRef.current = replyTo;
  editingRef.current = editing;

  const isGroup = conversation?.type === 'group';

  // ---- borradores por conversación ----
  useEffect(() => {
    if (!convId) return undefined;
    const saved = draftsRef.current.get(convId);
    setText(saved || '');
    return () => {
      // al salir, guardar el borrador actual
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId]);

  // Guardar borrador al escribir (asociado a la conversación actual)
  useEffect(() => {
    if (!convId) return;
    if (text) draftsRef.current.set(convId, text);
    else draftsRef.current.delete(convId);
  }, [text, convId]);

  // Al cambiar de conversación: cancelar subidas en curso y grabación.
  const abortAllUploads = useCallback(({ remove = true } = {}) => {
    for (const [, ctl] of controllersRef.current) {
      try { ctl.abort?.abort(); } catch { /* ignorar */ }
    }
    controllersRef.current.clear();
    if (remove) setUploads([]);
  }, []);

  const stopTyping = useCallback(() => {
    const t = typingRef.current;
    if (t.timer) clearTimeout(t.timer);
    t.timer = null;
    if (t.active && t.convId) {
      emitAck('typing:stop', { conversationId: t.convId }).catch(() => {});
    }
    t.active = false;
  }, []);

  useEffect(() => {
    stopTyping();
    abortAllUploads();
    if (recordStateRef.current) {
      recordStateRef.current.cancel = true;
      try { recorderRef.current?.stop(); } catch { /* ignorar */ }
      recordStateRef.current.stream?.getTracks?.().forEach((tr) => tr.stop());
      clearInterval(recordStateRef.current.timer);
      clearInterval(recordStateRef.current.barsTimer);
      recordStateRef.current = null;
      recorderRef.current = null;
      setRecording(null);
    }
  }, [convId, abortAllUploads, stopTyping]);

  useEffect(
    () => () => {
      stopTyping();
      if (recordStateRef.current) {
        recordStateRef.current.cancel = true;
        try { recorderRef.current?.stop(); } catch { /* ignorar */ }
        recordStateRef.current.stream?.getTracks?.().forEach((tr) => tr.stop());
        clearInterval(recordStateRef.current.timer);
        clearInterval(recordStateRef.current.barsTimer);
      }
      for (const [, ctl] of controllersRef.current) {
        try { ctl.abort?.abort(); } catch { /* ignorar */ }
      }
    },
    [stopTyping]
  );

  // Autoajustar altura del textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  // Enfocar al responder / editar
  useEffect(() => {
    if (replyTo || editing) textareaRef.current?.focus();
  }, [replyTo, editing]);

  // Al cambiar de modo edición, cargar el texto del mensaje
  useEffect(() => {
    if (editing) {
      setText(editing.text || '');
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?._id]);

  const updateUpload = useCallback((localId, patch) => {
    setUploads((prev) => prev.map((u) => (u.localId === localId ? { ...u, ...patch } : u)));
  }, []);

  // ---- Subida por fragmentos reanudable ----
  const startUpload = useCallback(
    async (file, { duration = 0, targetConvId, name } = {}) => {
      const cid = targetConvId || convRef.current?._id;
      if (!cid) return null;
      const localId = uid();
      const kind = duration > 0 ? 'voice' : 'file';
      const displayName = name || file.name || 'archivo';
      const item = {
        localId, file, name: displayName, size: file.size || 0, kind, duration,
        status: 'uploading', progress: 0, error: null, attachment: null, conversationId: cid,
      };
      setUploads((prev) => [...prev, item]);
      const abort = new AbortController();
      const ctl = { abort, upload: null, file, conversationId: cid, duration };
      controllersRef.current.set(localId, ctl);
      try {
        const upload = await createUpload(file, cid, duration);
        upload.conversationId = cid;
        upload.duration = duration;
        ctl.upload = upload;
        const att = await resumeUpload(upload, file, {
          signal: abort.signal,
          onProgress: (p) => updateUpload(localId, { progress: p }),
        });
        updateUpload(localId, { status: 'done', progress: 1, attachment: att });
        return att;
      } catch (err) {
        if (err?.name === 'AbortError') {
          setUploads((prev) => prev.filter((u) => u.localId !== localId));
        } else {
          updateUpload(localId, { status: 'error', error: err?.message || 'Error al subir el archivo.' });
        }
        return null;
      }
    },
    [updateUpload]
  );

  const handlePickFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const cid = convRef.current?._id;
    if (!cid) return;
    if (!convRef.current?.canSend) {
      enqueueSnackbar('No puedes enviar archivos en esta conversación.', { variant: 'warning' });
      return;
    }
    files.forEach((f) => { startUpload(f, { targetConvId: cid }); });
  };

  const retryUpload = async (item) => {
    const ctl = controllersRef.current.get(item.localId);
    if (!ctl) return;
    updateUpload(item.localId, { status: 'uploading', error: null, progress: 0 });
    if (!ctl.abort || ctl.abort.signal.aborted) {
      ctl.abort = new AbortController();
    }
    try {
      let upload = ctl.upload;
      if (!upload) {
        upload = await createUpload(ctl.file, ctl.conversationId, ctl.duration);
        upload.conversationId = ctl.conversationId;
        upload.duration = ctl.duration;
        ctl.upload = upload;
      }
      const att = await resumeUpload(upload, ctl.file, {
        signal: ctl.abort.signal,
        onProgress: (p) => updateUpload(item.localId, { progress: p }),
      });
      updateUpload(item.localId, { status: 'done', progress: 1, attachment: att, error: null });
    } catch (err) {
      updateUpload(item.localId, { status: 'error', error: err?.message || 'Error al subir el archivo.' });
    }
  };

  const removeUpload = async (item) => {
    const ctl = controllersRef.current.get(item.localId);
    if (ctl) {
      try { ctl.abort?.abort(); } catch { /* ignorar */ }
      if (ctl.upload?.fileId) cancelServerUpload(ctl.upload.fileId);
      controllersRef.current.delete(item.localId);
    }
    setUploads((prev) => prev.filter((u) => u.localId !== item.localId));
  };

  // ---- Envío ----
  const send = useCallback(
    async ({ extraAttachments = [], targetConvId, textValue } = {}) => {
      const conv = convRef.current;
      if (!conv) return false;
      const cid = targetConvId || conv._id;
      const editingMsg = editingRef.current;
      const currentText = (textValue !== undefined ? textValue : textRef.current || '').trim();

      if (editingMsg) {
        if (!currentText) return false;
        await emitAck('message:edit', { messageId: editingMsg._id, text: currentText });
        setEditing(null);
        setText('');
        return true;
      }

      const ready = uploadsRef.current
        .filter((u) => u.status === 'done' && u.attachment && u.conversationId === cid)
        .map((u) => u.attachment);
      const atts = [...ready, ...extraAttachments];
      if (!currentText && atts.length === 0) return false;

      const res = await emitAck('message:send', {
        conversationId: cid,
        text: currentText,
        attachments: atts.map((a) => ({ id: a._id, duration: a.duration || 0 })),
        replyTo: replyRef.current?._id || null,
      });
      if (res?.message) useChatStore.getState().receiveMessage(res.message);
      stopTyping();
      if ((targetConvId || conv._id) === cid) {
        setText('');
        setReplyTo(null);
        draftsRef.current.delete(cid);
        // Quitar de la lista las subidas ya enviadas
        const sentIds = new Set(atts.map((a) => a._id));
        for (const [localId, ctl] of controllersRef.current) {
          if (ctl.upload?.fileId && sentIds.has(ctl.upload.fileId)) controllersRef.current.delete(localId);
        }
        setUploads((prev) => prev.filter((u) => !(u.status === 'done' && u.attachment && sentIds.has(u.attachment._id))));
      }
      return true;
    },
    [setEditing, setReplyTo, stopTyping]
  );

  const uploadingCount = uploads.filter((u) => u.status === 'uploading').length;
  const readyCount = uploads.filter((u) => u.status === 'done').length;
  const canSubmit = canSend && !sending && uploadingCount === 0 && (text.trim().length > 0 || readyCount > 0) && Boolean(convId);

  const submit = async () => {
    if (!canSubmit) return;
    setSending(true);
    try {
      await send();
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo enviar el mensaje.', { variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleTextChange = (e) => {
    const value = e.target.value;
    setText(value);
    const conv = convRef.current;
    if (!conv || !conv.canSend || editingRef.current) return;
    const t = typingRef.current;
    if (value.trim()) {
      if (!t.active || t.convId !== conv._id) {
        if (t.timer) clearTimeout(t.timer);
        t.active = true;
        t.convId = conv._id;
        emitAck('typing:start', { conversationId: conv._id }).catch(() => {});
      }
      if (t.timer) clearTimeout(t.timer);
      t.timer = setTimeout(() => stopTyping(), 1800);
    } else if (t.active) {
      stopTyping();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
    if (e.key === 'Escape') {
      if (editing) { setEditing(null); setText(''); }
      else if (replyTo) setReplyTo(null);
    }
  };

  const insertEmoji = (emoji) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? textRef.current.length;
    const end = el?.selectionEnd ?? textRef.current.length;
    const next = `${textRef.current.slice(0, start)}${emoji}${textRef.current.slice(end)}`;
    setText(next);
    requestAnimationFrame(() => {
      if (el) {
        el.focus();
        const pos = start + emoji.length;
        el.setSelectionRange(pos, pos);
      }
    });
  };

  // ---- Grabación de voz ----
  const startRecording = async () => {
    if (!canSend) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      enqueueSnackbar('Tu navegador no permite grabar audio. Usa Chrome o Edge actualizado.', { variant: 'warning' });
      return;
    }
    setStartingRec(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const cid = convRef.current._id;
      const state = { stream, chunks: [], seconds: 0, cancel: false, timer: null, barsTimer: null, convId: cid, mimeType: recorder.mimeType || mimeType || 'audio/webm' };
      recordStateRef.current = state;
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) state.chunks.push(ev.data); };
      recorder.onstop = async () => {
        clearInterval(state.timer);
        clearInterval(state.barsTimer);
        stream.getTracks().forEach((tr) => { try { tr.stop(); } catch { /* ignorar */ } });
        const duration = Math.max(1, Math.round(state.seconds));
        const cancelled = state.cancel;
        if (recordStateRef.current === state) recordStateRef.current = null;
        recorderRef.current = null;
        setRecording(null);
        if (cancelled) return;
        if (!state.chunks.length) {
          enqueueSnackbar('No se capturó audio. Intenta grabar de nuevo.', { variant: 'warning' });
          return;
        }
        const type = (state.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(state.chunks, { type });
        const now = new Date();
        const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
        const file = new File([blob], `Nota de voz ${stamp}.${audioExt(type)}`, { type: type || 'audio/webm' });
        const att = await startUpload(file, { duration, targetConvId: cid });
        if (att) {
          try {
            const activeConvId = convRef.current?._id;
            // El destinatario es la conversación donde se grabó; si el usuario sigue en ella, se envía con su texto actual.
            const textForSend = activeConvId === cid ? (textRef.current || '').trim() : '';
            const res = await emitAck('message:send', {
              conversationId: cid,
              text: textForSend,
              attachments: [{ id: att._id, duration }],
              replyTo: activeConvId === cid ? replyRef.current?._id || null : null,
            });
            if (res?.message) useChatStore.getState().receiveMessage(res.message);
            if (activeConvId === cid) {
              // quitar la subida de la lista (ya se envió)
              controllersRef.current.forEach((c, key) => { if (c.upload?.fileId === att._id) controllersRef.current.delete(key); });
              setUploads((prev) => prev.filter((u) => u.attachment?._id !== att._id));
              if (textForSend) {
                setText('');
                draftsRef.current.delete(cid);
                setReplyTo(null);
              }
            }
          } catch (err) {
            enqueueSnackbar(err?.message || 'No se pudo enviar la nota de voz.', { variant: 'error' });
          }
        }
      };
      recorder.start(250);
      recorderRef.current = recorder;
      state.timer = setInterval(() => {
        const s = recordStateRef.current;
        if (!s) return;
        s.seconds += 1;
        if (s.seconds >= 300) {
          try { recorder.stop(); } catch { /* ignorar */ }
          return;
        }
        setRecording((prev) => (prev ? { ...prev, seconds: s.seconds } : prev));
      }, 1000);
      state.barsTimer = setInterval(() => {
        setRecording((prev) => {
          if (!prev) return prev;
          const bars = prev.bars.map((_, i) => {
            const center = 1 - Math.abs(i - (prev.bars.length - 1) / 2) / ((prev.bars.length - 1) / 2);
            return Math.max(0.18, Math.min(1, 0.25 + center * 0.25 + Math.random() * 0.55));
          });
          return { ...prev, bars };
        });
      }, 130);
      setRecording({ seconds: 0, bars: Array.from({ length: 26 }, (_, i) => 0.3 + Math.random() * 0.4) });
    } catch (err) {
      const msg = err?.name === 'NotAllowedError' || err?.name === 'SecurityError'
        ? 'Permiso de micrófono denegado. Habilítalo en el navegador para enviar notas de voz.'
        : err?.name === 'NotFoundError'
          ? 'No se encontró un micrófono conectado.'
          : 'No se pudo iniciar la grabación de audio.';
      enqueueSnackbar(msg, { variant: 'error' });
    } finally {
      setStartingRec(false);
    }
  };

  const stopRecording = (cancel = false) => {
    const state = recordStateRef.current;
    if (!state) return;
    state.cancel = cancel;
    try { recorderRef.current?.stop(); } catch { /* ignorar */ }
  };

  // ---- Acciones de selección múltiple ----
  const selectedMessages = useMemo(() => {
    const all = useChatStore.getState().messages[convId] || [];
    const set = new Set(selectedIds);
    return all.filter((m) => set.has(m._id));
  }, [selectedIds, convId]);

  const allSelectedMineText = selectedMessages.length > 0 && selectedMessages.every((m) => m.sender?._id === me?._id && !m.deletedForAll && m.type !== 'deleted');
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  const doDeleteSelected = async (forEveryone) => {
    setDeleting(true);
    try {
      const ids = [...selectedIdsRef.current];
      await emitAck('message:delete', { messageIds: ids, forEveryone });
      if (!forEveryone) useChatStore.getState().removeMessages(ids);
      enqueueSnackbar(forEveryone ? 'Mensajes eliminados para todos.' : 'Mensajes eliminados para ti.', { variant: 'success' });
      exitSelection();
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudieron eliminar los mensajes.', { variant: 'error' });
    } finally {
      setDeleting(false);
      setDeleteConfirm(null);
    }
  };

  if (selectionMode) {
    return (
      <Box className="composer selection-bar">
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
          <IconButton size="small" onClick={exitSelection} aria-label="Cancelar selección"><CloseRounded /></IconButton>
          <Typography sx={{ fontWeight: 800, color: '#17444d', fontSize: 14.5 }}>
            {selectedIds.length} mensaje{selectedIds.length === 1 ? '' : 's'} seleccionado{selectedIds.length === 1 ? '' : 's'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, flexWrap: 'wrap' }}>
          <Button size="small" variant="outlined" startIcon={<ForwardRounded />} onClick={() => openForward([...selectedIds])} sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}>
            Reenviar
          </Button>
          {allSelectedMineText && selectedIds.length === 1 && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<EditRounded />}
              onClick={() => {
                const msg = selectedMessages[0];
                exitSelection();
                setEditing(msg);
              }}
              sx={{ borderColor: '#cfe3e2', color: '#1d6a70' }}
            >
              Editar
            </Button>
          )}
          <Button size="small" variant="outlined" color="error" startIcon={<DeleteOutlineRounded />} onClick={() => setDeleteConfirm('me')} sx={{ borderColor: '#f0cbc9' }}>
            Para mí
          </Button>
          {allSelectedMineText && (
            <Button size="small" variant="contained" color="error" startIcon={<DeleteForeverRounded />} onClick={() => setDeleteConfirm('all')}>
              Para todos
            </Button>
          )}
        </Box>
        <ConfirmDialog
          open={Boolean(deleteConfirm)}
          title={deleteConfirm === 'all' ? 'Eliminar para todos' : 'Eliminar para mí'}
          message={
            deleteConfirm === 'all'
              ? `Se eliminarán ${selectedIds.length} mensaje(s) para todos los participantes. Esta acción no se puede deshacer.`
              : `Se ocultarán ${selectedIds.length} mensaje(s) solo para ti. Los demás seguirán viéndolos.`
          }
          confirmLabel="Eliminar"
          danger
          loading={deleting}
          onClose={() => setDeleteConfirm(null)}
          onConfirm={() => doDeleteSelected(deleteConfirm === 'all')}
        />
      </Box>
    );
  }

  if (!conversation) return null;

  return (
    <Box className="composer-wrap">
      {/* Cola de subidas */}
      {uploads.length > 0 && (
        <Box className="upload-queue">
          {uploads.map((u) => (
            <Box key={u.localId} className={`upload-item ${u.status}`}>
              <span className="upload-ic">
                {u.kind === 'voice' ? <GraphicEqRounded sx={{ fontSize: 20 }} /> : u.status === 'done' ? <CheckRounded sx={{ fontSize: 20 }} /> : <InsertDriveFileRounded sx={{ fontSize: 20 }} />}
              </span>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                  <Typography className="upload-name" noWrap>{u.name}</Typography>
                  <Typography className="upload-size">
                    {u.status === 'error' ? 'Error' : u.status === 'done' ? 'Listo' : `${Math.round((u.progress || 0) * 100)}%`} · {formatBytes(u.size)}
                  </Typography>
                </Box>
                {u.status === 'uploading' && (
                  <LinearProgress variant="determinate" value={Math.round((u.progress || 0) * 100)} sx={{ mt: 0.6, height: 5, borderRadius: 3, bgcolor: '#e2efee', '& .MuiLinearProgress-bar': { bgcolor: '#2b9a93' } }} />
                )}
                {u.status === 'error' && (
                  <Typography className="upload-err" noWrap title={u.error}>{u.error || 'No se pudo subir. Pulsa reintentar.'}</Typography>
                )}
              </Box>
              {u.status === 'error' && (
                <Tooltip title="Reintentar (reanuda la subida)">
                  <IconButton size="small" onClick={() => retryUpload(u)} aria-label="Reintentar subida"><RefreshRounded sx={{ fontSize: 19 }} /></IconButton>
                </Tooltip>
              )}
              <Tooltip title={u.status === 'uploading' ? 'Cancelar subida' : 'Quitar'}>
                <IconButton size="small" onClick={() => removeUpload(u)} aria-label="Quitar archivo"><CloseRounded sx={{ fontSize: 18 }} /></IconButton>
              </Tooltip>
            </Box>
          ))}
        </Box>
      )}

      {/* Barra de respuesta / edición */}
      {(replyTo || editing) && (
        <Box className="reply-bar">
          <span className="reply-bar-ic">{editing ? <EditRounded sx={{ fontSize: 19 }} /> : <ReplyRounded sx={{ fontSize: 19 }} />}</span>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography className="reply-bar-title">
              {editing ? 'Editando mensaje' : `Respondiendo a ${replyTo?.sender?.fullName || 'mensaje'}`}
            </Typography>
            <Typography className="reply-bar-text" noWrap>
              {editing ? editing.text : replyPreviewText(replyTo)}
            </Typography>
          </Box>
          <IconButton
            size="small"
            onClick={() => {
              if (editing) { useChatStore.getState().setEditing(null); setText(draftsRef.current.get(convId) || ''); }
              else setReplyTo(null);
            }}
            aria-label="Cancelar respuesta o edición"
          >
            <CloseRounded sx={{ fontSize: 19 }} />
          </IconButton>
        </Box>
      )}

      {/* Grabando nota de voz */}
      {recording ? (
        <Box className="composer recording">
          <Tooltip title="Cancelar grabación">
            <IconButton onClick={() => stopRecording(true)} sx={{ color: '#c94843', bgcolor: '#fdeceb', '&:hover': { bgcolor: '#fadbd9' } }} aria-label="Cancelar grabación">
              <DeleteOutlineRounded />
            </IconButton>
          </Tooltip>
          <Box className="rec-indicator"><span className="rec-dot" /> REC</Box>
          <Typography className="rec-time">{formatDuration(recording.seconds)}</Typography>
          <Box className="rec-bars" aria-hidden="true">
            {recording.bars.map((h, i) => (
              <span key={i} style={{ height: `${Math.round(h * 100)}%` }} />
            ))}
          </Box>
          <Tooltip title="Detener y enviar nota de voz">
            <IconButton onClick={() => stopRecording(false)} className="composer-send" aria-label="Detener y enviar nota de voz">
              <StopRounded />
            </IconButton>
          </Tooltip>
        </Box>
      ) : (
        <Box className="composer">
          <input ref={fileInputRef} type="file" multiple hidden onChange={handlePickFiles} />
          <Tooltip title="Adjuntar archivos (cualquier tamaño, subida reanudable)">
            <span>
              <IconButton className="composer-icon" disabled={!canSend} onClick={() => fileInputRef.current?.click()} aria-label="Adjuntar archivos">
                <AttachFileRounded />
              </IconButton>
            </span>
          </Tooltip>

          <Box className="composer-field">
            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              disabled={!canSend}
              placeholder={
                !canSend
                  ? 'No puedes enviar mensajes en esta conversación'
                  : editing
                    ? 'Edita tu mensaje…'
                    : isGroup
                      ? `Escribe en ${conversation.name}…`
                      : 'Escribe un mensaje…'
              }
              aria-label="Escribir mensaje"
            />
          </Box>

          <Tooltip title="Emoji">
            <IconButton className="composer-icon" disabled={!canSend} onClick={(e) => setEmojiAnchor(e.currentTarget)} aria-label="Insertar emoji">
              <SentimentSatisfiedAltRounded />
            </IconButton>
          </Tooltip>

          {!text.trim() && readyCount === 0 && !editing ? (
            <Tooltip title="Grabar nota de voz">
              <span>
                <IconButton className="composer-icon" disabled={!canSend || startingRec} onClick={startRecording} aria-label="Grabar nota de voz">
                  {startingRec ? <CircularProgress size={20} /> : <MicRounded />}
                </IconButton>
              </span>
            </Tooltip>
          ) : (
            <Tooltip title={editing ? 'Guardar cambios (Enter)' : uploadingCount > 0 ? 'Espera a que terminen las subidas' : 'Enviar (Enter)'}>
              <span>
                <IconButton className="composer-send" disabled={!canSubmit} onClick={submit} aria-label={editing ? 'Guardar cambios' : 'Enviar mensaje'}>
                  {sending ? <CircularProgress size={19} sx={{ color: '#fff' }} /> : editing ? <CheckRounded /> : <SendRounded />}
                </IconButton>
              </span>
            </Tooltip>
          )}
        </Box>
      )}

      <Popover
        open={Boolean(emojiAnchor)}
        anchorEl={emojiAnchor}
        onClose={() => setEmojiAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        slotProps={{ paper: { sx: { borderRadius: '18px', overflow: 'hidden', border: '1px solid #e0eded', boxShadow: '0 16px 44px rgba(10,55,62,0.22)' } } }}
      >
        <Suspense fallback={<Box sx={{ width: 320, height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><CircularProgress size={26} /></Box>}>
          <EmojiPicker
            onEmojiClick={(emojiData) => insertEmoji(emojiData.emoji)}
            theme="light"
            emojiStyle="native"
            width={320}
            height={400}
            lazyLoadEmojis
            searchPlaceholder="Buscar emoji"
            previewConfig={{ showPreview: false }}
          />
        </Suspense>
      </Popover>
    </Box>
  );
}
