'use client'
import { Avatar, AVATARS } from '@/features/shared/avatars'
import { MoodFace } from '@/features/shared/MoodFace'
export default function P() {
  return (
    <div className="mx-auto max-w-[430px] space-y-4 bg-white p-5">
      <div className="flex flex-wrap gap-3">{AVATARS.map((a) => <Avatar key={a.key} k={a.key} size={96} />)}</div>
      <div className="flex gap-3"><MoodFace mood="happy" size={96} /><MoodFace mood="calm" size={96} /><MoodFace mood="love" size={96} /></div>
    </div>
  )
}
