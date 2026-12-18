import { validationResult } from 'express-validator';

export function validate(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const first = result.array({ onlyFirstError: true })[0];
    return res.status(422).json({ message: first.msg || 'Datos inválidos.', errors: result.array() });
  }
  next();
}
