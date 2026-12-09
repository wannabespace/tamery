import { useEffect, useState } from 'react'
import { Keyboard, LayoutAnimation } from 'react-native'

export const useKeyboardHeight = () => {
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const move = (next: number, duration: number) => {
      LayoutAnimation.configureNext(
        LayoutAnimation.create(
          duration,
          LayoutAnimation.Types.keyboard,
          LayoutAnimation.Properties.opacity
        )
      )
      setHeight(next)
    }
    const show = Keyboard.addListener('keyboardWillShow', (event) =>
      move(event.endCoordinates.height, event.duration)
    )
    const hide = Keyboard.addListener('keyboardWillHide', (event) =>
      move(0, event.duration)
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  return height
}
