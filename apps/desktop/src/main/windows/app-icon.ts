import { nativeImage } from 'electron'

import icon from '../../../resources/tray-icon.png'

export const trayIcon = () =>
  nativeImage.createFromDataURL(icon).resize({ height: 32, width: 32 })
