import type { ReactNode } from 'react'
import type { AdvancedOptionsAction, AdvancedOptionsValue } from '../lib/advancedOptions'
import { AdvancedOptionsContainer } from './AdvancedOptionsContainer'
import { AdvancedOptionsControls } from './AdvancedOptionsControls'

interface AdvancedOptionsProps {
  value: AdvancedOptionsValue
  onAction: (action: AdvancedOptionsAction) => void
  children: ReactNode
}

export function AdvancedOptions({ value, onAction, children }: AdvancedOptionsProps) {
  return (
    <AdvancedOptionsContainer
      controls={<AdvancedOptionsControls value={value} onAction={onAction} />}
    >
      {children}
    </AdvancedOptionsContainer>
  )
}
