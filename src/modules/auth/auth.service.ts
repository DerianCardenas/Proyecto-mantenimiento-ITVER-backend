// ============================================================
// Auth Service - User registration, login, and management
// Uses bcrypt for password hashing, JWT for tokens
// DB columns are snake_case; transforms to camelCase via snakeToCamel
// ============================================================

import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { pool, withServiceClient } from '../../config/database';
import { generateToken } from '../../config/auth';
import { snakeToCamel } from '../../utils/snakeCase';
import { sendPasswordResetEmail } from '../../services/mail.service';
import { UserResponse } from '../../types';

const SALT_ROUNDS = 12;
const RESET_TOKEN_TTL_MINUTES = 60;

function hashResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function frontendBaseUrl(): string {
  const configured = process.env.FRONTEND_URL?.trim() || process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173';
  return configured.split(',')[0].trim().replace(/\/+$/, '');
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function registerUser(data: {
  username: string;
  email: string;
  password: string;
  fullName: string;
  role: string;
}): Promise<UserResponse> {
  const hashedPassword = await hashPassword(data.password);

  // Service context: no RLS user session exists during registration
  const result = await withServiceClient((client) =>
    client.query(
      `INSERT INTO users (username, email, password_hash, role, full_name, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, true, NOW(), NOW())
       RETURNING *`,
      [data.username, data.email, hashedPassword, data.role, data.fullName]
    )
  );

  const row = snakeToCamel(result.rows[0]) as Record<string, unknown>;
  // Remove password_hash from response
  const { passwordHash: _passwordHash, ...userResponse } = row;

  return {
    id: userResponse.id as string,
    username: userResponse.username as string,
    email: userResponse.email as string,
    role: userResponse.role as string,
    fullName: userResponse.fullName as string,
    isActive: userResponse.isActive as boolean,
    mustChangePassword: userResponse.mustChangePassword as boolean,
    canCreateTickets: Boolean(userResponse.canCreateTickets),
    canEditTickets: Boolean(userResponse.canEditTickets),
    createdAt: userResponse.createdAt as string,
  } as UserResponse;
}

export async function loginUser(email: string, password: string): Promise<{ token: string; user: UserResponse }> {
  const normalizedEmail = email.trim().toLowerCase();
  // Service context: no RLS user session exists yet during login
  const result = await withServiceClient((client) =>
    client.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [normalizedEmail])
  );

  if (result.rowCount === 0) {
    throw new Error('Credenciales inválidas');
  }

  const row = snakeToCamel(result.rows[0]) as Record<string, unknown>;
  if (!row.isActive) {
    throw new Error('La cuenta está desactivada. Contacte a administración.');
  }
  const passwordHash = row.passwordHash as string;

  const isValid = await comparePassword(password, passwordHash);
  if (!isValid) {
    throw new Error('Credenciales inválidas');
  }

  const token = generateToken({
    id: row.id as string,
    role: row.role as string,
    email: row.email as string,
  });

  const { passwordHash: _pw, ...userWithoutPassword } = row;

  const user = {
    id: userWithoutPassword.id as string,
    username: userWithoutPassword.username as string,
    email: userWithoutPassword.email as string,
    role: userWithoutPassword.role as string,
    fullName: userWithoutPassword.fullName as string,
    isActive: userWithoutPassword.isActive as boolean,
    mustChangePassword: userWithoutPassword.mustChangePassword as boolean,
    canCreateTickets: Boolean(userWithoutPassword.canCreateTickets),
    canEditTickets: Boolean(userWithoutPassword.canEditTickets),
    createdAt: userWithoutPassword.createdAt as string,
  } as UserResponse;

  return { token, user };
}

export async function getUserById(id: string, db: any = pool): Promise<UserResponse | null> {
  const result = await db.query('SELECT * FROM users WHERE id = $1', [id]);

  if (result.rowCount === 0) {
    return null;
  }

  const row = snakeToCamel(result.rows[0]) as Record<string, unknown>;
  const { passwordHash: _pw, ...userWithoutPassword } = row;

  return {
    id: userWithoutPassword.id as string,
    username: userWithoutPassword.username as string,
    email: userWithoutPassword.email as string,
    role: userWithoutPassword.role as string,
    fullName: userWithoutPassword.fullName as string,
    isActive: userWithoutPassword.isActive as boolean,
    mustChangePassword: userWithoutPassword.mustChangePassword as boolean,
    canCreateTickets: Boolean(userWithoutPassword.canCreateTickets),
    canEditTickets: Boolean(userWithoutPassword.canEditTickets),
    createdAt: userWithoutPassword.createdAt as string,
  } as UserResponse;
}

export async function listUsers(db: any = pool): Promise<UserResponse[]> {
  const result = await db.query('SELECT * FROM users ORDER BY created_at DESC');

  return result.rows.map((row: Record<string, unknown>) => {
    const camel = snakeToCamel(row) as Record<string, unknown>;
    const { passwordHash: _pw, ...userWithoutPassword } = camel;
    return {
      id: userWithoutPassword.id as string,
      username: userWithoutPassword.username as string,
      email: userWithoutPassword.email as string,
      role: userWithoutPassword.role as string,
      fullName: userWithoutPassword.fullName as string,
      isActive: userWithoutPassword.isActive as boolean,
      mustChangePassword: userWithoutPassword.mustChangePassword as boolean,
      canCreateTickets: Boolean(userWithoutPassword.canCreateTickets),
    canEditTickets: Boolean(userWithoutPassword.canEditTickets),
    createdAt: userWithoutPassword.createdAt as string,
    } as UserResponse;
  });
}

export async function updateUser(id: string, data: { fullName?: string; role?: string }, db: any = pool): Promise<UserResponse | null> {
  const existing = await getUserById(id, db);
  if (!existing) return null;

  const fullName = data.fullName ?? existing.fullName;
  const role = data.role ?? existing.role;

  const result = await db.query(
    `UPDATE users SET full_name = $1, role = $2, updated_at = NOW() WHERE id = $3 RETURNING *`,
    [fullName, role, id]
  );

  const row = snakeToCamel(result.rows[0]) as Record<string, unknown>;
  const { passwordHash: _pw, ...userWithoutPassword } = row;

  return {
    id: userWithoutPassword.id as string,
    username: userWithoutPassword.username as string,
    email: userWithoutPassword.email as string,
    role: userWithoutPassword.role as string,
    fullName: userWithoutPassword.fullName as string,
    isActive: userWithoutPassword.isActive as boolean,
    mustChangePassword: userWithoutPassword.mustChangePassword as boolean,
    canCreateTickets: Boolean(userWithoutPassword.canCreateTickets),
    canEditTickets: Boolean(userWithoutPassword.canEditTickets),
    createdAt: userWithoutPassword.createdAt as string,
  } as UserResponse;
}

export async function changePassword(id: string, password: string, db: any = pool): Promise<UserResponse | null> {
  const passwordHash = await hashPassword(password);
  const result = await db.query(
    `UPDATE users
     SET password_hash = $1, must_change_password = false, updated_at = NOW()
     WHERE id = $2 AND is_active = true
     RETURNING *`,
    [passwordHash, id]
  );

  if (result.rowCount === 0) return null;

  const row = snakeToCamel(result.rows[0]) as Record<string, unknown>;
  const { passwordHash: _passwordHash, ...userWithoutPassword } = row;
  return {
    id: userWithoutPassword.id as string,
    username: userWithoutPassword.username as string,
    email: userWithoutPassword.email as string,
    role: userWithoutPassword.role as string,
    fullName: userWithoutPassword.fullName as string,
    isActive: userWithoutPassword.isActive as boolean,
    mustChangePassword: userWithoutPassword.mustChangePassword as boolean,
    canCreateTickets: Boolean(userWithoutPassword.canCreateTickets),
    canEditTickets: Boolean(userWithoutPassword.canEditTickets),
    createdAt: userWithoutPassword.createdAt as string,
  } as UserResponse;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const userRow = await withServiceClient(async (client) => {
    const res = await client.query(
      'SELECT id, email, full_name, is_active FROM users WHERE LOWER(email) = LOWER($1)',
      [normalizedEmail]
    );
    if (!res.rowCount) return null;
    const u = res.rows[0];
    if (!u.is_active) return null;

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000);

    await client.query(
      'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
      [u.id]
    );
    await client.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [u.id, tokenHash, expiresAt.toISOString()]
    );

    return { email: u.email as string, fullName: u.full_name as string, rawToken };
  });

  if (!userRow) return;

  const resetUrl = `${frontendBaseUrl()}/reset-password?token=${encodeURIComponent(userRow.rawToken)}`;
  await sendPasswordResetEmail({
    toEmail: userRow.email,
    toName: userRow.fullName,
    resetUrl,
    expiresMinutes: RESET_TOKEN_TTL_MINUTES,
  });
}

export async function resetPasswordWithToken(rawToken: string, newPassword: string): Promise<boolean> {
  const tokenHash = hashResetToken(rawToken.trim());
  const passwordHash = await hashPassword(newPassword);

  return withServiceClient(async (client) => {
    const tokenRes = await client.query(
      `SELECT id, user_id
       FROM password_reset_tokens
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [tokenHash]
    );

    if (!tokenRes.rowCount) return false;

    const { id: tokenId, user_id: userId } = tokenRes.rows[0];
    const userRes = await client.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = false, updated_at = NOW()
       WHERE id = $2 AND is_active = true`,
      [passwordHash, userId]
    );

    if (!userRes.rowCount) return false;

    await client.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1', [tokenId]);
    return true;
  });
}
