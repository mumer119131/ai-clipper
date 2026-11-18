import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = String(Math.floor(totalSeconds % 60)).padStart(2, "0")
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
