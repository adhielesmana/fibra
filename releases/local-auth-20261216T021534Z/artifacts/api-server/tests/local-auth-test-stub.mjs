export const getAuth = (req) => ({ userId: req.header("x-test-user") ?? null });
export const normalizeEmail = (email) => email.trim().toLowerCase();
export const sessionUser = (res) => res.locals.user ?? null;
