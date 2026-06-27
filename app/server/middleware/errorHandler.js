import { HttpError } from '../utils/httpError.js';

export function errorHandler(err, req, res, _next) {
  void _next;

  const status = err instanceof HttpError ? err.status : 500;
  const code = err instanceof HttpError ? err.code : 'INTERNAL_SERVER_ERROR';
  const message = err instanceof HttpError ? err.message : 'Something went wrong.';

  if (status >= 500) {
    console.error(err);
  }

  if (req.path.startsWith('/api/')) {
    res.status(status).json({ error: { code, message } });
    return;
  }

  if (status === 401) {
    res.redirect('/login.html');
    return;
  }

  res.status(status).send(message);
}
