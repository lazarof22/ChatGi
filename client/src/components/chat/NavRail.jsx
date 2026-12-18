import { Box, Badge, Tooltip } from '@mui/material';
import ChatBubbleRounded from '@mui/icons-material/ChatBubbleRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import ContactsRounded from '@mui/icons-material/ContactsRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import ChatLogo from '../common/ChatLogo.jsx';

function RailButton({ label, icon: Icon, active = false, onClick, badge = 0 }) {
  return (
    <Tooltip title={label} placement="right" arrow>
      <button type="button" className={`rail-item ${active ? 'active' : ''}`} onClick={onClick} aria-label={label}>
        <Badge badgeContent={badge} color="warning" max={99} overlap="circular" anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
          <Icon sx={{ fontSize: 27 }} />
        </Badge>
        <span>{label}</span>
      </button>
    </Tooltip>
  );
}

export default function NavRail({ onOpenTeams, onOpenContacts, onOpenSettings, onLogout, unreadTotal = 0 }) {
  return (
    <Box component="nav" className="nav-rail" aria-label="Navegación principal">
      <Box className="rail-brand">
        <ChatLogo size={38} />
        <span className="rail-brand-text">Chat<br />Corporativo</span>
      </Box>

      <Box className="rail-items">
        <RailButton label="Chats" icon={ChatBubbleRounded} active badge={unreadTotal} onClick={() => {}} />
        <RailButton label="Equipos" icon={GroupsRounded} onClick={onOpenTeams} />
        <RailButton label="Contactos" icon={ContactsRounded} onClick={onOpenContacts} />
        <RailButton label="Ajustes" icon={SettingsRounded} onClick={onOpenSettings} />
      </Box>

      <Box className="rail-bottom">
        <span className="rail-sep" />
        <RailButton label="Cerrar sesión" icon={LogoutRounded} onClick={onLogout} />
      </Box>
    </Box>
  );
}
