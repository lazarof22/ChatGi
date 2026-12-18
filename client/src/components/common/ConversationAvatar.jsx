import UserAvatar from './UserAvatar.jsx';
import GroupAvatar from './GroupAvatar.jsx';

export default function ConversationAvatar({ conversation, size = 46, showStatus = true, sx = {} }) {
  if (!conversation) return null;
  if (conversation.type === 'group') {
    return <GroupAvatar conversation={conversation} size={size} sx={sx} />;
  }
  const other = conversation.otherUser;
  return (
    <UserAvatar
      user={other || { fullName: 'Usuario eliminado' }}
      size={size}
      showStatus={showStatus}
      status={other?.status}
      sx={sx}
      dotBorder="#ffffff"
    />
  );
}
