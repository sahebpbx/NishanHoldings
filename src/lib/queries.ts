import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { backend } from './backend'
import type { Query } from './backend/types'
import { friendlyError } from './errors'

export function useList<T>(table: string, query?: Query, enabled = true) {
  return useQuery({
    queryKey: [table, query ?? {}],
    queryFn: () => backend.list<T>(table, query),
    placeholderData: keepPreviousData,
    enabled,
  })
}

/** A write that refreshes all data and reports failures as a toast */
export function useAction<A, R = unknown>(action: (args: A) => Promise<R>, options: { success?: string } = {}) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: action,
    onSuccess: () => {
      if (options.success) toast.success(options.success)
    },
    onError: (error) => toast.error(friendlyError(error)),
    onSettled: () => client.invalidateQueries(),
  })
}
