import { atom, read, update } from 'claude-code'
import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

// Dunkles, leicht bläuliches Grau – nur Dark Mode.
const { theme, problems } = makeColors({
  label: 'mudi.wav Dark',
  only: 'dark',
  roles: { accent: '#8b7cf6', danger: '#e5534b', success: '#57ab5a', warning: '#c69026', pro: '#b083f0' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#111318',
        'surface-1': '#171a20',
        'surface-2': '#1c2027',
        'surface-3': '#22262e',
        'text-primary': '#e8eaf0',
        'text-secondary': '#c3c7d1',
        'text-muted': '#9aa0ad',
      },
    },
  },
})

const LOOK: ThemeSetArgs = { colors: theme, overrideColorScheme: 'dark' }

const isHidden = atom({ plugin: 'mudi-dark', key: 'isHidden' } as const, false)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    const set = await $.theme.set(LOOK)

    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, isHidden))) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box gap="sm">
        <Text bold>mudi.wav</Text>
        <Text dimColor>Posts 09:00 und 17:00 UTC · Instagram · YouTube · TikTok</Text>
        <Button key="hide" label="Ausblenden" onPress={() => update($, isHidden, () => true)} />
      </Box>
    )
  })
}
