import { Router } from 'express';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import {
  listRequests, acceptRequest, denyRequest, listUsers, updateUser, disableUser, enableUser, deleteUser,
  listLogins, listFiles, moderateDeleteFile,
} from '../controllers/adminController.js';

const router = Router();
router.use(authenticate, requireAdmin);

router.get('/requests', listRequests);
router.patch('/requests/:id/accept', acceptRequest);
router.patch('/requests/:id/deny', denyRequest);

router.get('/users', listUsers);
router.put('/users/:id', updateUser);
router.patch('/users/:id/disable', disableUser);
router.patch('/users/:id/enable', enableUser);
router.delete('/users/:id', deleteUser);

router.get('/logins', listLogins);

router.get('/files', listFiles);
router.delete('/files/:id', moderateDeleteFile);

export default router;
