import { Router } from 'express';
import { authenticate, requireUser } from '../middleware/auth.js';
import {
  getMe, updateMe, uploadAvatar, changePassword, searchUsers,
} from '../controllers/userController.js';

const router = Router();

router.use(authenticate);
router.get('/me', getMe);
router.put('/me', updateMe);
router.post('/me/avatar', uploadAvatar);
router.put('/me/password', changePassword);
router.get('/', requireUser, searchUsers);

export default router;
