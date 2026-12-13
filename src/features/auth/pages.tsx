import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Field } from '@/components/app/Field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DEMO_PASSWORDS } from '@/config/demo'
import { backend } from '@/lib/backend'
import { friendlyError } from '@/lib/errors'
import { AuthLayout } from './AuthLayout'
import { useAuth } from './AuthProvider'

const email = z.email('Enter a valid email address')

export function LoginPage() {
  const { signIn, profile } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [error, setError] = useState<string | null>(null)
  const form = useForm({ resolver: zodResolver(z.object({ email, password: z.string().min(1, 'Enter your password') })), defaultValues: { email: '', password: '' } })
  if (profile) return <Navigate to={from} replace />

  const submit = form.handleSubmit(async (values) => {
    setError(null)
    try {
      await signIn(values.email, values.password)
    } catch (e) {
      setError(friendlyError(e))
    }
  })
  const demo = (address: string, password: string) => {
    form.setValue('email', address)
    form.setValue('password', password)
    void submit()
  }

  return (
    <AuthLayout title="Sign in" subtitle="Use the account your administrator created for you.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" error={form.formState.errors.email?.message}>
          {(id) => <Input id={id} type="email" autoComplete="username" {...form.register('email')} />}
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          {(id) => <Input id={id} type="password" autoComplete="current-password" {...form.register('password')} />}
        </Field>
        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
        <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          Sign in
        </Button>
        <p className="text-center text-sm"><Link className="text-link underline-offset-4 hover:underline" to="/forgot-password">Forgot your password?</Link></p>
      </form>
      {backend.mode === 'local' && (
        <div className="mt-8 border-t pt-5">
          <p className="text-muted-foreground mb-2 text-xs">Local demo mode. Sign in as:</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => demo('superadmin@example.com', DEMO_PASSWORDS.superAdmin)}>Owner</Button>
            <Button variant="outline" size="sm" onClick={() => demo('admin@example.com', DEMO_PASSWORDS.admin)}>Dispatcher</Button>
          </div>
        </div>
      )}
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const form = useForm({ resolver: zodResolver(z.object({ email })), defaultValues: { email: '' } })
  const submit = form.handleSubmit(async (values) => {
    try {
      await backend.requestPasswordReset(values.email)
      setSent(true)
    } catch (e) {
      toast.error(friendlyError(e))
    }
  })
  return (
    <AuthLayout title="Reset your password" subtitle="We'll send a reset link to your email.">
      {sent ? (
        <div role="status" className="space-y-4">
          <p className="bg-muted rounded-lg p-4 text-sm">If an account exists for that address, a reset link is on its way.</p>
          {backend.mode === 'local' && (
            <p className="text-muted-foreground text-sm">Local demo mode sends no email. <Link className="text-link underline" to="/reset-password">Open the reset page</Link></p>
          )}
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Email" error={form.formState.errors.email?.message}>
            {(id) => <Input id={id} type="email" autoComplete="username" {...form.register('email')} />}
          </Field>
          <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link className="text-link hover:underline" to="/login">Back to sign in</Link></p>
    </AuthLayout>
  )
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const schema = z.object({ password: z.string().min(12, 'Use at least 12 characters'), confirm: z.string() })
    .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } })
  const submit = form.handleSubmit(async ({ password }) => {
    try {
      await backend.updatePassword(password)
      toast.success('Password updated. Sign in with your new password.')
      await backend.signOut()
      navigate('/login')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  })
  return (
    <AuthLayout title="Choose a new password" subtitle="At least 12 characters.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="New password" error={form.formState.errors.password?.message}>
          {(id) => <Input id={id} type="password" autoComplete="new-password" {...form.register('password')} />}
        </Field>
        <Field label="Confirm password" error={form.formState.errors.confirm?.message}>
          {(id) => <Input id={id} type="password" autoComplete="new-password" {...form.register('confirm')} />}
        </Field>
        <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>Update password</Button>
      </form>
    </AuthLayout>
  )
}
