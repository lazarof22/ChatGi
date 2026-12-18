import { Router } from 'express';
import { authenticate, requireUser } from '../middleware/auth.js';
import {
  listConversations, createConversation, updateGroup, uploadGroupAvatar, addMembers, removeMember,
  setAdmin, updateFlags, clearChat, getMessages, searchMessages, getMedia,
} from '../controllers/conversationController.js';

const router = Router();
router.use(authenticate, requireUser);

router.get('/', listConversations);
router.post('/', createConversation);
router.patch('/:id', updateGroup);
router.post('/:id/avatar', uploadGroupAvatar);
router.post('/:id/members', addMembers);
router.delete('/:id/members/:userId', removeMember);
router.patch('/:id/admins', setAdmin);
router.patch('/:id/flags', updateFlags);
router.post('/:id/clear', clearChat);
router.get('/:id/messages', getMessages);
router.get('/:id/messages/search', searchMessages);
router.get('/:id/media', getMedia);

export default router;
