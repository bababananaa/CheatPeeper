// One place for every request to the FastAPI backend.
//
// Pages call the small functions in api/auth.ts (and later api/exams.ts), which
// use apiRequest here. Keeping fetch in one file means token headers, error
// messages, and the API URL only have to be handled once.

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

// An HTTP error with the backend's status code attached. Callers can check
// error.status when a specific response (like 409) needs a special message.
export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type ApiRequestOptions = Omit<RequestInit, 'headers'> & {
  headers?: HeadersInit
  token?: string | null
}

// Fallback text for status codes the backend didn't explain in its body.
function friendlyMessage(status: number): string {
  if (status === 401) return 'Your session expired. Please sign in again.'
  if (status === 403) return 'You do not have permission to do that.'
  if (status === 404) return 'We could not find what you were looking for.'
  if (status === 409) return 'That change conflicts with something that already exists.'
  return 'Something went wrong. Please try again.'
}

// Sends a request and returns the parsed JSON body.
// Throws an Error with a message that is safe to show directly to the user.
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { token, headers, ...rest } = options
  const requestHeaders = new Headers(headers)

  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, { ...rest, headers: requestHeaders })
  } catch {
    // fetch only throws when no response arrived at all (offline, server down).
    throw new Error("Can't reach the server. Please try again in a moment.")
  }

  if (!response.ok) {
    let detail: string | undefined

    try {
      const body: unknown = await response.json()
      if (
        body !== null &&
        typeof body === 'object' &&
        'detail' in body &&
        typeof body.detail === 'string'
      ) {
        detail = body.detail
      }
    } catch {
      // Some error responses don't have a JSON body; the status is enough.
    }

    throw new ApiError(detail ?? friendlyMessage(response.status), response.status)
  }

  return (await response.json()) as T
}
