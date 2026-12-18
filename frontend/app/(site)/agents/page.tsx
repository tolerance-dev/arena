import { redirect } from 'next/navigation'

// The agents are ranked on the front page; old links land there.
export default function AgentsPage() {
  redirect('/')
}
