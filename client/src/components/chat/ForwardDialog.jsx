import { useEffect, useMemo, useState } from 'react';
import { useSnackbar } from 'notistack';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography, Checkbox, IconButton, InputBase, CircularProgress } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ForwardRounded from '@mui/icons-material/ForwardRounded';
import ConversationAvatar from '../common/ConversationAvatar.jsx';
import { useChatStore } from '../../store/chatStore.js';
import { useAuthStore } from '../../store/authStore.js';
import { emitAck } from '../../services/socket.js';
import { getConversationMeta, normalizeSearch } from '../../utils/format.js';

export default function ForwardDialog() {
  const { enqueueSnackbar } = useSnackbar();
  const user = useAuthStore((s) => s.user);
  const forwardIds = useChatStore((s) => s.forwardIds);
  const closeForward = useChatStore((s) => s.closeForward);
  const exitSelection = useChatStore((s) => s.exitSelection);
  const conversations = useChatStore((s) => s.conversations);
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const open = forwardIds.length > 0;

  useEffect(() => {
    if (open) {
      setSelected([]);
      setQuery('');
      setBusy(false);
    }
  }, [open]);

  const list = useMemo(() => {
    const q = normalizeSearch(query.trim());
    return conversations
      .filter((c) => c.canSend)
      .filter((c) => {
        if (!q) return true;
        const meta = getConversationMeta(c, user?._id);
        return normalizeSearch(`${meta.title} ${meta.handle}`).includes(q);
      });
  }, [conversations, query, user?._id]);

  const toggle = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleForward = async () => {
    if (!selected.length) return;
    setBusy(true);
    try {
      const res = await emitAck('message:forward', { messageIds: forwardIds, conversationIds: selected });
      enqueueSnackbar(`Reenviado a ${res.conversations?.length || selected.length} conversación(es).`, { variant: 'success' });
      exitSelection();
      closeForward();
    } catch (err) {
      enqueueSnackbar(err?.message || 'No se pudo reenviar.', { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : closeForward} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: '22px' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 800, pb: 1 }}>
        Reenviar mensaje{forwardIds.length > 1 ? 's' : ''}
        <IconButton size="small" onClick={closeForward} disabled={busy}><CloseRounded fontSize="small" /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Box className="dialog-search">
          <SearchRounded sx={{ fontSize: 20, color: '#6f8f96' }} />
          <InputBase placeholder="Buscar conversación o contacto" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ flex: 1, fontSize: 14 }} autoFocus />
        </Box>
        <Box sx={{ maxHeight: 360, overflowY: 'auto', mt: 1.5, pr: 0.5 }}>
          {list.length === 0 ? (
            <Typography sx={{ textAlign: 'center', color: '#7c969c', py: 4, fontSize: 14 }}>No hay conversaciones disponibles.</Typography>
          ) : (
            list.map((conv) => {
              const meta = getConversationMeta(conv, user?._id);
              const checked = selected.includes(conv._id);
              return (
                <Box
                  key={conv._id}
                  component="button"
                  type="button"
                  className={`forward-row ${checked ? 'selected' : ''}`}
                  onClick={() => toggle(conv._id)}
                >
                  <Checkbox checked={checked} size="small" sx={{ p: 0.5, mr: 0.8 }} tabIndex={-1} />
                  <ConversationAvatar conversation={conv} size={40} />
                  <Box sx={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#163b43' }} noWrap>{meta.title}</Typography>
                    <Typography sx={{ fontSize: 12.5, color: '#7b969c' }} noWrap>{meta.handle}</Typography>
                  </Box>
                </Box>
              );
            })
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button variant="outlined" color="inherit" onClick={closeForward} disabled={busy} sx={{ borderColor: '#d9e7e7', color: '#53737a' }}>Cancelar</Button>
        <Button variant="contained" startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <ForwardRounded />} disabled={!selected.length || busy} onClick={handleForward}>
          Reenviar{selected.length ? ` (${selected.length})` : ''}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
