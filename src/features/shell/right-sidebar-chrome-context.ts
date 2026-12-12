import { createContext, type Dispatch, type SetStateAction } from "react"

export type RightSidebarHeaderBounds = {
  hostKey: string
  left: number
  width: number
  maximized: boolean
}

type RightSidebarChrome = {
  target: HTMLDivElement | null
  setTarget: Dispatch<SetStateAction<HTMLDivElement | null>>
  bounds: RightSidebarHeaderBounds | null
  setBounds: Dispatch<SetStateAction<RightSidebarHeaderBounds | null>>
}

export const RightSidebarChromeContext =
  createContext<RightSidebarChrome | null>(null)
