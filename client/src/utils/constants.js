import CodeRounded from '@mui/icons-material/CodeRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import BarChartRounded from '@mui/icons-material/BarChartRounded';
import PaletteRounded from '@mui/icons-material/PaletteRounded';
import CampaignRounded from '@mui/icons-material/CampaignRounded';
import SupportAgentRounded from '@mui/icons-material/SupportAgentRounded';
import WorkRounded from '@mui/icons-material/WorkRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import SchoolRounded from '@mui/icons-material/SchoolRounded';
import LocalDrinkRounded from '@mui/icons-material/LocalDrinkRounded';
import RocketLaunchRounded from '@mui/icons-material/RocketLaunchRounded';
import DesignServicesRounded from '@mui/icons-material/DesignServicesRounded';
import FavoriteRounded from '@mui/icons-material/FavoriteRounded';

export const GROUP_ICONS = [
  { key: 'code', label: 'Desarrollo', Icon: CodeRounded },
  { key: 'groups', label: 'Equipo', Icon: GroupsRounded },
  { key: 'bar_chart', label: 'Ventas', Icon: BarChartRounded },
  { key: 'palette', label: 'Diseño', Icon: PaletteRounded },
  { key: 'campaign', label: 'Marketing', Icon: CampaignRounded },
  { key: 'support', label: 'Soporte', Icon: SupportAgentRounded },
  { key: 'work', label: 'Gestión', Icon: WorkRounded },
  { key: 'science', label: 'I+D', Icon: ScienceRounded },
  { key: 'school', label: 'Formación', Icon: SchoolRounded },
  { key: 'local_drink', label: 'Social', Icon: LocalDrinkRounded },
  { key: 'rocket', label: 'Proyectos', Icon: RocketLaunchRounded },
  { key: 'design_services', label: 'Creativo', Icon: DesignServicesRounded },
  { key: 'favorite', label: 'Cultura', Icon: FavoriteRounded },
];

export const GROUP_ICON_MAP = Object.fromEntries(GROUP_ICONS.map((i) => [i.key, i.Icon]));

export const GROUP_COLORS = ['#0f6b8a', '#8b5fbf', '#1b9a7a', '#2f7ed8', '#e0703b', '#c94b6a', '#1f8a8a', '#4b5bd6', '#d19a1c', '#5a6b78'];

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏'];

export const FILE_CATEGORIES = [
  { key: 'imagen', label: 'Imagen' },
  { key: 'video', label: 'Video' },
  { key: 'audio', label: 'Audio' },
  { key: 'documento', label: 'Documento' },
  { key: 'comprimido', label: 'Comprimido' },
  { key: 'ejecutable', label: 'Ejecutable' },
  { key: 'otro', label: 'Otro' },
];

export const ACCOUNT_LABELS = {
  pending: 'Pendiente',
  approved: 'Aprobado',
  rejected: 'Rechazado',
};

export const GENDER_OPTIONS = [
  { value: '', label: 'Prefiero no decirlo' },
  { value: 'masculino', label: 'Masculino' },
  { value: 'femenino', label: 'Femenino' },
  { value: 'otro', label: 'Otro' },
  { value: 'prefiero_no_decir', label: 'Prefiero no decirlo' },
];
