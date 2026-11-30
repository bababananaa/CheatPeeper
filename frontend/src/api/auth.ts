// Everything to do with accounts lives here, so pages don't need to know how
// the HTTP requests are built. See api/client.ts for the shared fetch helper.

import { apiRequest, ApiError } from './client.ts'

// What GET /users/me returns (see UserResponse in backend/schemas.py).
export type User = {
  id: number
  username: string
  email: string
  role: string
  is_verified: boolean
}

export type LoginResponse = {
  access_token: string
  token_type: string
}

export type SignupData = {
  username: string
  email: string
  password: string
}

export type VerifyEmailData = {
  email: string
  code: string
}

// POST /auth/login expects OAuth2 form data, with the email in "username".
export async function login(email: string, password: string): Promise<LoginResponse> {
  const formData = new URLSearchParams({ username: email, password })

  try {
    return await apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: formData,
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw new Error('Incorrect email or password.')
    }
    if (error instanceof ApiError && error.status === 403) {
      throw new Error('Please verify your email before signing in.')
    }
    throw error
  }
}

// POST /users always creates a student. Teachers are promoted separately with
// backend/make_teacher.py, so there is no role field in this request.
export async function signup(data: SignupData): Promise<User> {
  try {
    return await apiRequest<User>('/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      throw new Error('An account with that username or email already exists.')
    }
    if (error instanceof ApiError && error.status === 422) {
      throw new Error('Please check your username, email, and password.')
    }
    throw error
  }
}

export async function verifyEmail(data: VerifyEmailData): Promise<void> {
  try {
    await apiRequest('/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) {
      throw new Error('Invalid or expired code.')
    }
    throw error
  }
}

export async function resendCode(email: string): Promise<void> {
  try {
    await apiRequest('/auth/resend-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) {
      throw new Error('Please enter a valid UF email.')
    }
    throw error
  }
}

// Used by the auth provider after login and on page refresh.
export async function getMe(token: string): Promise<User> {
  return apiRequest<User>('/users/me', { token })
}
