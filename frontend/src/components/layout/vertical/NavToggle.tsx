'use client'

// MUI Imports
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'

// Hook Imports
import useVerticalNav from '@menu/hooks/useVerticalNav'
import { useSettings } from '@core/hooks/useSettings'

const NavToggle = () => {
  // Hooks
  const { toggleVerticalNav, isBreakpointReached, isCollapsed } = useVerticalNav()
  const { settings, updateSettings } = useSettings()

  const handleClick = () => {
    if (isBreakpointReached) {
      toggleVerticalNav()
    } else {
      updateSettings({ layout: settings.layout === 'collapsed' || isCollapsed ? 'vertical' : 'collapsed' })
    }
  }

  return (
    <Tooltip title={isBreakpointReached ? 'Mostrar / ocultar menú' : isCollapsed ? 'Expandir barra lateral' : 'Ocultar barra lateral'}>
      <IconButton onClick={handleClick} className='text-textPrimary' aria-label='Mostrar u ocultar barra de navegación'>
        <i className='tabler-menu-2' />
      </IconButton>
    </Tooltip>
  )
}

export default NavToggle
