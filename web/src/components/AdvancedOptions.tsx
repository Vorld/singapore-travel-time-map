import type { ReactNode } from 'react'
import type { AdvancedOptionsAction, AdvancedOptionsValue } from '../lib/advancedOptions'
import { AdvancedOptionsContainer } from './AdvancedOptionsContainer'
import { AdvancedOptionsControls } from './AdvancedOptionsControls'

interface AdvancedOptionsProps {
  value: AdvancedOptionsValue
  disabled?: boolean
  onAction: (action: AdvancedOptionsAction) => void
  children: ReactNode
}

export function AdvancedOptions({
  value,
  disabled = false,
  onAction,
  children,
}: AdvancedOptionsProps) {
  return (
    <AdvancedOptionsContainer
      controls={
        <AdvancedOptionsControls value={value} disabled={disabled} onAction={onAction} />
      }
    >
      {children}
    </AdvancedOptionsContainer>
  )
}
