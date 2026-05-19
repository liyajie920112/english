import {
  abnormalBehaviorReportSchema,
  loginSchema,
  phoneCodeLoginSchema,
  phonePasswordLoginSchema,
  phoneSendCodeSchema,
  phoneRegisterSchema,
  resetPasswordByCodeSchema,
  registerSchema,
  updateProfileSchema,
  verifyResetCodeSchema,
  type LoginInput,
  type AbnormalBehaviorReportInput,
  type PhoneCodeLoginInput,
  type PhonePasswordLoginInput,
  type PhoneSendCodeInput,
  type PhoneRegisterInput,
  type ResetPasswordByCodeInput,
  type RegisterInput,
  type UpdateProfileInput,
  type VerifyResetCodeInput,
} from '@english/schemas';
import { Elysia } from 'elysia';
import { parseOrThrow } from '../../lib/http';
import type { AuthService } from './auth.service';

export function authController(service: AuthService) {
  return new Elysia({ name: 'auth.controller' }).group('/auth', (app) =>
    app
      .post('/register', ({ body }) => service.register(parseOrThrow<RegisterInput>(registerSchema, body)))
      .post('/sms-code', ({ body }) => service.sendSmsCode(parseOrThrow<PhoneSendCodeInput>(phoneSendCodeSchema, body)))
      .post('/register/phone', ({ body, headers }) =>
        service.registerByPhone(parseOrThrow<PhoneRegisterInput>(phoneRegisterSchema, body), {
          'x-forwarded-for': headers['x-forwarded-for'],
          'x-real-ip': headers['x-real-ip'],
          'user-agent': headers['user-agent'],
        }),
      )
      .post('/login', ({ body }) => service.login(parseOrThrow<LoginInput>(loginSchema, body)))
      .post('/login/password', ({ body, headers }) =>
        service.loginByPhonePassword(parseOrThrow<PhonePasswordLoginInput>(phonePasswordLoginSchema, body), {
          'x-forwarded-for': headers['x-forwarded-for'],
          'x-real-ip': headers['x-real-ip'],
          'user-agent': headers['user-agent'],
        }),
      )
      .post('/login/code', ({ body, headers }) =>
        service.loginByPhoneCode(parseOrThrow<PhoneCodeLoginInput>(phoneCodeLoginSchema, body), {
          'x-forwarded-for': headers['x-forwarded-for'],
          'x-real-ip': headers['x-real-ip'],
          'user-agent': headers['user-agent'],
        }),
      )
      .post('/password-reset/verify-code', ({ body }) =>
        service.verifyResetCode(parseOrThrow<VerifyResetCodeInput>(verifyResetCodeSchema, body)),
      )
      .post('/password-reset', ({ body }) =>
        service.resetPasswordByCode(parseOrThrow<ResetPasswordByCodeInput>(resetPasswordByCodeSchema, body)),
      )
      .post('/abnormal-behavior', ({ headers, body }) =>
        service.reportAbnormalBehavior(
          headers.authorization,
          parseOrThrow<AbnormalBehaviorReportInput>(abnormalBehaviorReportSchema, body),
        ),
      )
      .get('/me', ({ headers }) => service.me(headers.authorization))
      .patch('/me', ({ headers, body }) =>
        service.updateMe(headers.authorization, parseOrThrow<UpdateProfileInput>(updateProfileSchema, body)),
      )
      .get('/checkin-panel', ({ headers, query }) =>
        service.getCheckinPanel(headers.authorization, {
          year: query.year ? Number(query.year) : undefined,
          month: query.month ? Number(query.month) : undefined,
        }),
      )
      .post('/checkin-vip', ({ headers }) => service.checkinVip(headers.authorization))
      .post('/logout', ({ headers }) => service.logout(headers.authorization)),
  );
}
