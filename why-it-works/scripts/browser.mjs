// Which browser draws the frames: Chrome, Edge or Chromium installed on the computer (CHROME_PATH wins), or the
// browser another AI Quest style downloaded (its .remotion folder). No browser is downloaded by this style.
import fs from 'node:fs'
import path from 'node:path'

export function findBrowser(k) {
  const env = process.env
  const list = [env.CHROME_PATH]
  if (process.platform === 'win32') {
    for (const k2 of ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA']) {
      if (!env[k2]) continue
      list.push(path.join(env[k2], 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(env[k2], 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(env[k2], 'Chromium', 'Application', 'chrome.exe'))
    }
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium')
  } else {
    list.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge', '/snap/bin/chromium')
  }
  // Remotion's browser, when another style or AI Quest Studio has put one in a .remotion folder
  const shell = k.findPkg('.remotion')
  if (shell) {
    const walk = (d, depth) => {
      if (depth > 3 || !fs.existsSync(d)) return
      for (const e of fs.readdirSync(d, {withFileTypes: true})) {
        const p = path.join(d, e.name)
        if (e.isDirectory()) walk(p, depth + 1)
        else if (/^chrome-headless-shell(\.exe)?$/.test(e.name)) list.push(p)
      }
    }
    walk(shell, 0)
  }
  return list.find((p) => p && fs.existsSync(p)) ?? null
}
