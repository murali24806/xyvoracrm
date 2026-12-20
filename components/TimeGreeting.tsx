'use client'
import { useEffect, useState } from 'react'

function getGreeting(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  if (hour >= 17 && hour < 22) return 'Good evening'
  return 'Hi'
}

export default function TimeGreeting({
  name,
  fallback = 'there',
}: {
  name?: string | null
  fallback?: string
}) {
  const [greeting, setGreeting] = useState('Hi')

  useEffect(() => {
    setGreeting(getGreeting(new Date().getHours()))
  }, [])

  const displayName = name?.trim() || fallback
  return (
    <h1>
      {greeting}, {displayName}
    </h1>
  )
}
