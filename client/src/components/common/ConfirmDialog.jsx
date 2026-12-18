import { Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Button, CircularProgress, Box } from '@mui/material';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';

export default function ConfirmDialog({
  open, title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', onConfirm, onClose, loading = false, danger = false, children,
}) {
  return (
    <Dialog open={open} onClose={loading ? undefined : onClose} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: '20px', p: 0.5 } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.2, fontWeight: 800, fontSize: 19, pb: 1 }}>
        {danger && (
          <Box sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: '#fdeceb', color: '#d9534f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <WarningAmberRounded fontSize="small" />
          </Box>
        )}
        {title}
      </DialogTitle>
      <DialogContent>
        {message && <DialogContentText sx={{ color: 'text.secondary', fontSize: 14.5, lineHeight: 1.6 }}>{message}</DialogContentText>}
        {children}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button onClick={onClose} disabled={loading} variant="outlined" color="inherit" sx={{ borderColor: '#d7e5e5', color: '#4d6c74' }}>
          {cancelLabel}
        </Button>
        <Button onClick={onConfirm} disabled={loading} variant="contained" color={danger ? 'error' : 'primary'}>
          {loading && <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />}
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
