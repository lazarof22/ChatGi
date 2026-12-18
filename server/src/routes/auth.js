import { Router } from 'express';
import { body } from 'express-validator';
import { register, login, logout, me } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.post(
  '/register',
  [
    body('username').isString().trim().notEmpty().withMessage('El nombre de usuario es obligatorio.'),
    body('fullName').isString().trim().notEmpty().withMessage('El nombre completo es obligatorio.'),
    body('email').isString().trim().isEmail().withMessage('Ingresa un correo electrónico válido.'),
    body('phone').isString().trim().notEmpty().withMessage('El número de teléfono es obligatorio.'),
    body('password').isString().isLength({ min: 8 }).withMessage('La contraseña debe tener al menos 8 caracteres.'),
  ],
  validate,
  register
);

router.post(
  '/login',
  [
    body('identifier').isString().trim().notEmpty().withMessage('Ingresa tu usuario o correo.'),
    body('password').isString().notEmpty().withMessage('Ingresa tu contraseña.'),
  ],
  validate,
  login
);

router.post('/logout', logout);
router.get('/me', authenticate, me);

export default router;
