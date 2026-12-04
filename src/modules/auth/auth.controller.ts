// ============================================================
// Auth Controller - Express request handlers
// Uses validateSync for inline DTO validation
// ============================================================

import { Request, Response } from 'express';
import { validateSync } from '../../middleware/validate';
import { RegisterUserDto, LoginUserDto, UpdateUserDto, ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from './auth.dto';
import * as authService from './auth.service';
import { SignupTechnicianDto } from '../technicians/technicians.dto';
import { createTechnician } from '../technicians/technicians.service';
import { successResponse, errorResponse, createdResponse } from '../../utils/response';

export const register = async (req: Request, res: Response) => {
  const result = validateSync(RegisterUserDto, req.body);
  if (!result.success) {
    const messages = result.error?.issues.map((e) => e.message).join(', ') || 'Validación fallida';
    return errorResponse(res, messages, 400);
  }

  try {
    const data = result.data as {
      username: string;
      email: string;
      password: string;
      fullName: string;
      role: string;
    };

    const user = await authService.registerUser(data);
    createdResponse(res, user, 'Usuario registrado exitosamente');
  } catch (err: any) {
    if (err.message?.includes('duplicate')) {
      return errorResponse(res, 'El email o nombre de usuario ya existe', 409);
    }
    errorResponse(res, err.message || 'Error al registrar usuario', 500);
  }
};

export const login = async (req: Request, res: Response) => {
  const result = validateSync(LoginUserDto, req.body);
  if (!result.success) {
    const messages = result.error?.issues.map((e) => e.message).join(', ') || 'Validación fallida';
    return errorResponse(res, messages, 400);
  }

  try {
    const data = result.data as { email: string; password: string };
    const { token, user } = await authService.loginUser(data.email, data.password);
    successResponse(res, { token, user }, 'Login exitoso');
  } catch (err: any) {
    errorResponse(res, err.message || 'Credenciales inválidas', 401);
  }
};

export const getMe = async (req: Request, res: Response) => {
  try {
    const user = req.user as { id: string; role: string; email: string };
    const fullUser = await authService.getUserById(user.id, (req as any).dbClient);

    if (!fullUser) {
      return errorResponse(res, 'Usuario no encontrado', 404);
    }

    successResponse(res, fullUser, 'Datos del usuario autenticado');
  } catch (err: any) {
    errorResponse(res, err.message || 'Error al obtener datos del usuario', 500);
  }
};

export const changePassword = async (req: Request, res: Response) => {
  const result = validateSync(ChangePasswordDto, req.body);
  if (!result.success) {
    const messages = result.error?.issues.map((e) => e.message).join(', ') || 'Validación fallida';
    return errorResponse(res, messages, 400);
  }

  try {
    const user = req.user as { id: string };
    const data = result.data as { password: string };
    const updatedUser = await authService.changePassword(user.id, data.password, (req as any).dbClient);
    if (!updatedUser) return errorResponse(res, 'La cuenta no está disponible', 404);
    successResponse(res, updatedUser, 'Contraseña actualizada');
  } catch (err: any) {
    errorResponse(res, err.message || 'Error al actualizar la contraseña', 500);
  }
};

export const listUsers = async (req: Request, res: Response) => {
  try {
    const users = await authService.listUsers((req as any).dbClient);
    successResponse(res, users, 'Lista de usuarios');
  } catch (err: any) {
    errorResponse(res, err.message || 'Error al listar usuarios', 500);
  }
};

export const updateUser = async (req: Request, res: Response) => {
  try {
    const result = validateSync(UpdateUserDto, req.body);
    if (!result.success) {
      const messages = result.error?.issues.map((e) => e.message).join(', ') || 'Validación fallida';
      return errorResponse(res, messages, 400);
    }

    const data = result.data as { fullName?: string; role?: string };
    const requester = req.user as { id: string; role: string };
    const targetId = req.params.id;

    // Only admin or the user themselves can update
    if (requester.role !== 'admin' && (requester.id !== targetId || data.role !== undefined)) {
      return errorResponse(res, 'No tiene permisos para actualizar este usuario', 403);
    }

    const user = await authService.updateUser(targetId, data, (req as any).dbClient);
    if (!user) {
      return errorResponse(res, 'Usuario no encontrado', 404);
    }

    successResponse(res, user, 'Usuario actualizado exitosamente');
  } catch (err: any) {
    errorResponse(res, err.message || 'Error al actualizar usuario', 500);
  }
};

export const signup = async (req: Request, res: Response) => {
  const parsed = validateSync(SignupTechnicianDto, req.body);
  if (!parsed.success) {
    const messages = parsed.error?.issues.map((e) => e.message).join(', ') || 'Validación fallida';
    return errorResponse(res, messages, 400);
  }
  try {
    // Autoregistro: siempre rol técnico, sin permisos extra y sin cambio de contraseña forzado.
    const user = await createTechnician(parsed.data as any, { mustChangePassword: false });
    createdResponse(res, user, 'Cuenta creada. Ya puedes iniciar sesión.');
  } catch (err: any) {
    if (err?.code === '23505' || String(err?.message || '').toLowerCase().includes('duplicate')) {
      return errorResponse(res, 'Ya existe una cuenta con ese correo electrónico', 409);
    }
    errorResponse(res, err.message || 'No se pudo crear la cuenta', 500);
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  const parsed = validateSync(ForgotPasswordDto, req.body);
  if (!parsed.success) {
    const messages = parsed.error?.issues.map((e) => e.message).join(', ') || 'Validación fallida';
    return errorResponse(res, messages, 400);
  }
  try {
    await authService.requestPasswordReset(parsed.data!.email);
    successResponse(
      res,
      { sent: true },
      'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.'
    );
  } catch (err: any) {
    if (err?.message === 'MAIL_NOT_CONFIGURED') {
      return errorResponse(
        res,
        'El servicio de correo aún no está configurado en el servidor. Contacta a administración.',
        503
      );
    }
    console.error('[AUTH] forgotPassword error:', err);
    errorResponse(res, 'No se pudo procesar la solicitud de recuperación. Inténtalo más tarde.', 500);
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  const parsed = validateSync(ResetPasswordDto, req.body);
  if (!parsed.success) {
    const messages = parsed.error?.issues.map((e) => e.message).join(', ') || 'Validación fallida';
    return errorResponse(res, messages, 400);
  }
  try {
    const ok = await authService.resetPasswordWithToken(parsed.data!.token, parsed.data!.password);
    if (!ok) {
      return errorResponse(res, 'El enlace de recuperación es inválido o ya expiró. Solicita uno nuevo.', 400);
    }
    successResponse(res, { reset: true }, 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.');
  } catch (err: any) {
    console.error('[AUTH] resetPassword error:', err);
    errorResponse(res, 'No se pudo restablecer la contraseña. Inténtalo de nuevo.', 500);
  }
};
