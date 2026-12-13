import { ExternalLink } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { backend } from '@/lib/backend'
import { friendlyError } from '@/lib/errors'

/** Shows a stored or just-chosen document. Stored files open through short-lived signed URLs. */
export function SlipViewer({ path, url, mimeType, name }: { path?: string; url?: string; mimeType: string; name: string }) {
  const signed = useQuery({ queryKey: ['file', path], queryFn: () => backend.fileUrl('slips', path!), enabled: !url && !!path, staleTime: 240_000 })
  const src = url ?? signed.data
  if (signed.error) return <p role="alert" className="text-destructive text-sm">{friendlyError(signed.error)}</p>
  if (!src) return <Skeleton className="h-96 w-full" />
  return (
    <figure>
      {mimeType === 'application/pdf'
        ? <iframe src={src} title={name} className="h-[70vh] w-full rounded-lg border bg-white" />
        : <img src={src} alt={`Original slip: ${name}`} className="max-h-[75vh] w-full rounded-lg border bg-white object-contain" />}
      <figcaption className="text-muted-foreground mt-2 flex justify-between gap-2 text-xs">
        <span className="truncate">{name}</span>
        <a href={src} target="_blank" rel="noreferrer" className="text-link inline-flex shrink-0 items-center gap-1"><ExternalLink className="size-3" /> Open</a>
      </figcaption>
    </figure>
  )
}
