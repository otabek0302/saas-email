'use client';

/**
 * Auth mutation hooks (TASK-013 / TASK-014).
 *
 * One hook per high-level mutation so call sites don't re-derive
 * `useMutation` configs. Every hook:
 *  - normalizes errors to `Error` so RHF can surface them
 *  - invalidates relevant queries on success
 *  - exposes `mutateAsync` so caller can `await` for sequencing UI
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  authApi,
  type ForgotInput,
  type PasswordChangeInput,
  type ProfileInput,
  type ResetInput,
  type SigninInput,
  type SigninSuccess,
  type SigninTotpRequired,
  type SignupInput,
  type TotpChallengeInput,
} from '@/features/auth/api/client';

export function useSignup() {
  return useMutation<{ pendingVerification: boolean; email: string }, Error, SignupInput>({
    mutationFn: (input) => authApi.signup(input),
  });
}

export function useSignin() {
  return useMutation<SigninSuccess | SigninTotpRequired, Error, SigninInput>({
    mutationFn: (input) => authApi.signin(input),
  });
}

export function useForgotPassword() {
  return useMutation<{ sent: boolean }, Error, ForgotInput>({
    mutationFn: (input) => authApi.forgot(input),
  });
}

export function useResetPassword() {
  return useMutation<{ reset: boolean }, Error, ResetInput>({
    mutationFn: (input) => authApi.reset(input),
  });
}

export function useVerifyEmail() {
  return useMutation<{ verified: boolean; email: string }, Error, string>({
    mutationFn: (token) => authApi.verifyEmail(token),
  });
}

export function useResendVerification() {
  return useMutation<{ sent: boolean }, Error, string>({
    mutationFn: (email) => authApi.resendVerification(email),
  });
}

export function useTotpChallenge() {
  return useMutation<SigninSuccess, Error, TotpChallengeInput>({
    mutationFn: (input) => authApi.totpChallenge(input),
  });
}

export function useTotpEnrollStart() {
  return useMutation({
    mutationFn: () => authApi.totpEnrollStart(),
  });
}

export function useTotpEnrollConfirm() {
  const qc = useQueryClient();
  return useMutation<{ enabled: boolean }, Error, string>({
    mutationFn: (code) => authApi.totpEnrollConfirm(code),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useTotpDisable() {
  const qc = useQueryClient();
  return useMutation<{ disabled: boolean }, Error, { password: string; code: string }>({
    mutationFn: ({ password, code }) => authApi.totpDisable(password, code),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useBackupCodesRegenerate() {
  return useMutation({
    mutationFn: () => authApi.backupCodesRegenerate(),
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation<unknown, Error, ProfileInput>({
    mutationFn: (input) => authApi.updateProfile(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useChangePassword() {
  return useMutation<{ changed: boolean }, Error, PasswordChangeInput>({
    mutationFn: (input) => authApi.changePassword(input),
  });
}

export function useSignout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => authApi.signout(),
    onSuccess: () => qc.clear(),
  });
}

export function useAcceptInviteExisting() {
  return useMutation<{ workspaceId: string }, Error, string>({
    mutationFn: (token) => authApi.acceptInviteExisting(token),
  });
}

export function useAcceptInviteNew() {
  return useMutation<
    { workspaceId: string },
    Error,
    { token: string; password: string; name: string }
  >({
    mutationFn: ({ token, password, name }) =>
      authApi.acceptInviteNew(token, password, name),
  });
}
