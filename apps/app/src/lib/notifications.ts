interface AppNotification {
  body: string
  title: string
}

const notifyInBrowser = async ({ body, title }: AppNotification) => {
  if (document.hasFocus() || !('Notification' in window)) {
    return
  }
  if (Notification.permission === 'default') {
    await Notification.requestPermission()
  }
  if (Notification.permission !== 'granted') {
    return
  }
  const notification = new Notification(title, { body })
  notification.addEventListener('click', () => {
    window.focus()
    notification.close()
  })
}

export const notifications = {
  notify: (notification: AppNotification) => {
    if (window.electron) {
      void window.electron.notifications.notify(notification)
      return
    }
    void notifyInBrowser(notification)
  },
}
