import { Link } from 'react-router-dom'
import AuthLayout from '../components/ui/AuthLayout.tsx'

export default function NotFoundPage() {
  return (
    <AuthLayout title="Page not found" subtitle="That screen doesn't exist">
      <p className="text-center text-[15px] text-neutral-500">
        <Link to="/" className="font-semibold text-turquoise-700 hover:opacity-70">
          Go back
        </Link>
      </p>
    </AuthLayout>
  )
}
