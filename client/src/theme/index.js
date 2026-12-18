import { createTheme } from '@mui/material/styles';

export const COLORS = {
  teal: '#1f8a8a',
  tealDark: '#176b6b',
  tealDeep: '#0f4f55',
  tealLight: '#3bb3ab',
  mint: '#dcf7ea',
  mintSoft: '#eef9f6',
  ink: '#12343b',
  inkSoft: '#5c7b84',
  line: '#dbe8e8',
  orange: '#f08a45',
  danger: '#d9534f',
};

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: COLORS.teal, dark: COLORS.tealDark, light: COLORS.tealLight, contrastText: '#ffffff' },
    secondary: { main: COLORS.orange, contrastText: '#ffffff' },
    error: { main: '#d9534f' },
    success: { main: '#1d9a78' },
    warning: { main: '#e69a2d' },
    background: { default: '#eaf5f2', paper: '#ffffff' },
    text: { primary: COLORS.ink, secondary: COLORS.inkSoft },
    divider: COLORS.line,
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif",
    h1: { fontWeight: 800, letterSpacing: '-0.02em' },
    h2: { fontWeight: 800, letterSpacing: '-0.02em' },
    h3: { fontWeight: 800, letterSpacing: '-0.015em' },
    h4: { fontWeight: 800, letterSpacing: '-0.01em' },
    h5: { fontWeight: 800, letterSpacing: '-0.01em' },
    h6: { fontWeight: 800, letterSpacing: '-0.01em' },
    button: { textTransform: 'none', fontWeight: 700 },
    body1: { fontSize: 14.5 },
    body2: { fontSize: 13.5 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 12, fontWeight: 700, textTransform: 'none', paddingInline: 18, minHeight: 40 },
        containedPrimary: {
          background: 'linear-gradient(135deg, #2ba39b 0%, #1f8a8a 55%, #197b7b 100%)',
          '&:hover': { background: 'linear-gradient(135deg, #24968e 0%, #1a7c7c 55%, #146c6c 100%)' },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { borderRadius: 12 } },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 22 } },
    },
    MuiMenu: {
      styleOverrides: { paper: { borderRadius: 14, boxShadow: '0 14px 40px rgba(10, 55, 62, 0.18)', border: '1px solid #e3eeee' } },
    },
    MuiPopover: {
      styleOverrides: { paper: { borderRadius: 16, boxShadow: '0 14px 40px rgba(10, 55, 62, 0.2)' } },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { backgroundColor: '#0f3a42', fontSize: 12, borderRadius: 8, padding: '6px 10px' } },
    },
    MuiChip: {
      styleOverrides: { root: { fontWeight: 700 } },
    },
    MuiTableCell: {
      styleOverrides: { head: { fontWeight: 700, color: '#55777f', backgroundColor: '#f4faf9', fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.03em' } },
    },
  },
});
