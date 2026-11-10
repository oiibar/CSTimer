import type { Puzzle } from '@/lib/puzzles'
import { api } from './baseApi'
import type {
  AuthResponse,
  NewSolve,
  Paginated,
  Penalty,
  PuzzleStats,
  PuzzleSummary,
  Solve,
  TrendPoint,
  User,
} from './types'

/** Everything that depends on the solve history of one puzzle. */
const solveTags = (puzzle: Puzzle) => [
  { type: 'Solves' as const, id: puzzle },
  { type: 'Stats' as const, id: puzzle },
  { type: 'Trend' as const, id: puzzle },
  'Summary' as const,
]

export const cstimerApi = api.injectEndpoints({
  endpoints: (build) => ({
    // ---- auth --------------------------------------------------------------
    me: build.query<User | null, void>({
      // A 401 here simply means "not logged in": map it to null, not an error.
      queryFn: async (_arg, _api, _extra, baseQuery) => {
        const res = await baseQuery('/users/me')
        if (res.error?.status === 401) return { data: null }
        if (res.error) return { error: res.error }
        return { data: res.data as User }
      },
      providesTags: ['Me'],
    }),
    login: build.mutation<AuthResponse, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    signup: build.mutation<AuthResponse, { email: string; username: string; password: string }>({
      query: (body) => ({ url: '/auth/signup', method: 'POST', body }),
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    logoutAll: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout-all', method: 'POST' }),
    }),
    verifyEmail: build.mutation<void, { token: string }>({
      query: (body) => ({ url: '/auth/verify-email', method: 'POST', body }),
      invalidatesTags: ['Me'],
    }),
    resendVerification: build.mutation<void, void>({
      query: () => ({ url: '/auth/verify-email/resend', method: 'POST' }),
    }),
    forgotPassword: build.mutation<{ message: string }, { email: string }>({
      query: (body) => ({ url: '/auth/password/forgot', method: 'POST', body }),
    }),
    resetPassword: build.mutation<void, { token: string; password: string }>({
      query: (body) => ({ url: '/auth/password/reset', method: 'POST', body }),
    }),

    // ---- account -----------------------------------------------------------
    updateProfile: build.mutation<User, { username: string }>({
      query: (body) => ({ url: '/users/me', method: 'PATCH', body }),
      invalidatesTags: ['Me'],
    }),
    changePassword: build.mutation<void, { currentPassword: string; newPassword: string }>({
      query: (body) => ({ url: '/users/me/password', method: 'PUT', body }),
    }),
    deleteAccount: build.mutation<void, { password: string }>({
      query: (body) => ({ url: '/users/me', method: 'DELETE', body }),
    }),

    // ---- solves ------------------------------------------------------------
    solves: build.query<Paginated<Solve>, { puzzle: Puzzle; page?: number; limit?: number }>({
      query: ({ puzzle, page = 1, limit = 50 }) => ({
        url: '/solves',
        params: { puzzle, page, limit },
      }),
      providesTags: (_r, _e, { puzzle }) => [{ type: 'Solves', id: puzzle }],
    }),
    stats: build.query<PuzzleStats, Puzzle>({
      query: (puzzle) => ({ url: '/solves/stats', params: { puzzle } }),
      providesTags: (_r, _e, puzzle) => [{ type: 'Stats', id: puzzle }],
    }),
    trend: build.query<TrendPoint[], { puzzle: Puzzle; limit: number }>({
      query: ({ puzzle, limit }) => ({ url: '/solves/trend', params: { puzzle, limit } }),
      providesTags: (_r, _e, { puzzle }) => [{ type: 'Trend', id: puzzle }],
    }),
    summary: build.query<PuzzleSummary[], void>({
      query: () => '/solves/summary',
      providesTags: ['Summary'],
    }),
    createSolve: build.mutation<Solve, NewSolve>({
      query: (body) => ({ url: '/solves', method: 'POST', body }),
      invalidatesTags: (_r, error, { puzzle }) => (error ? [] : solveTags(puzzle)),
    }),
    updatePenalty: build.mutation<Solve, { id: string; puzzle: Puzzle; penalty: Penalty }>({
      query: ({ id, penalty }) => ({ url: `/solves/${id}`, method: 'PATCH', body: { penalty } }),
      invalidatesTags: (_r, error, { puzzle }) => (error ? [] : solveTags(puzzle)),
    }),
    deleteSolve: build.mutation<void, { id: string; puzzle: Puzzle }>({
      query: ({ id }) => ({ url: `/solves/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, error, { puzzle }) => (error ? [] : solveTags(puzzle)),
    }),
    deleteAllSolves: build.mutation<{ deleted: number }, Puzzle>({
      query: (puzzle) => ({ url: '/solves', method: 'DELETE', params: { puzzle } }),
      invalidatesTags: (_r, error, puzzle) => (error ? [] : solveTags(puzzle)),
    }),
  }),
})

export const {
  useMeQuery,
  useLoginMutation,
  useSignupMutation,
  useLogoutMutation,
  useLogoutAllMutation,
  useVerifyEmailMutation,
  useResendVerificationMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useSolvesQuery,
  useStatsQuery,
  useTrendQuery,
  useSummaryQuery,
  useCreateSolveMutation,
  useUpdatePenaltyMutation,
  useDeleteSolveMutation,
  useDeleteAllSolvesMutation,
} = cstimerApi

/** Export is a plain download link; the session cookie authenticates it. */
export const exportUrl = (puzzle: Puzzle) => `/api/v1/solves/export?puzzle=${puzzle}`
