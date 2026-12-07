// React Imports
import { useEffect } from 'react'

// MUI Imports
import { useColorScheme } from '@mui/material/styles'

// Third-party Imports
import { useMedia } from 'react-use'

// Type Imports
import type { SystemMode } from '@core/types'

// Hook Imports
import { useSettings } from '@core/hooks/useSettings'

const ModeChanger = ({ systemMode }: { systemMode: SystemMode }) => {
  // Hooks
  const { setMode } = useColorScheme()
  const { settings } = useSettings()
  const isDark = useMedia('(prefers-color-scheme: dark)', systemMode === 'dark')

  useEffect(() => {
    if (settings.mode) {
      const resolvedMode = settings.mode === 'system' ? (isDark ? 'dark' : 'light') : settings.mode
      setMode(resolvedMode)
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-mui-color-scheme', resolvedMode)
        document.documentElement.style.colorScheme = resolvedMode
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.mode, isDark])

  return null
}

export default ModeChanger
