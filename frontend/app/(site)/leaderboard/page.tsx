import { redirect } from 'next/navigation'

// The ranking moved to the front page; old links land there.
export default function LeaderboardPage() {
  redirect('/')
}
