import { atom, read, update } from 'claude-code'
import type { Register, ThemeSetArgs } from 'claude-code'

import type { Limit } from '../types'
import { makeColors } from './make-colors.js'

// A calm, neutral dark look, forced on whatever the app's own mode is.
const { theme, problems } = makeColors({
  label: 'Dark',
  only: 'dark',
  roles: { accent: '#7aa2f7', danger: '#f7768e', success: '#9ece6a', warning: '#e0af68', pro: '#bb9af7' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#141518',
        'surface-1': '#1b1d21',
        'surface-2': '#22252a',
        'surface-3': '#272a30',
        'text-primary': '#e8e9ec',
        'text-secondary': '#c3c6cc',
        'text-muted': '#9a9ea6',
      },
    },
  },
})

const LOOK: ThemeSetArgs = { colors: theme, overrideColorScheme: 'dark' }

const limits = atom({ plugin: 'dark-usage', key: 'limits' } as const, [] as Limit[])

const NAMES: Record<string, string> = {
  five_hour: '5 Std.',
  seven_day: '7 Tage',
  spend_limit: 'Ausgabelimit',
}

function resetText(iso: string | undefined, now: number): string {
  if (iso === undefined) return ''
  const ms = Date.parse(iso) - now
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h >= 24 ? ` · Reset in ${Math.floor(h / 24)} T ${h % 24} Std.` : ` · Reset in ${h} Std. ${m} Min.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.toast(unpainted)

    const set = await $.theme.set(LOOK)
    if (!set.isDrawn) $.ui.status(set.reason)

    const usage = await $.session.usage()
    await update($, limits, () => usage.rateLimits)

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await update($, limits, () => e.rateLimits)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const list = await read($, limits)
    const { Box, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const now = await $.clock.now()

    if (list.length === 0) {
      return (
        <Box>
          <Text dimColor>Verbrauch: noch kein Messwert (erscheint nach der ersten Antwort)</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="xs">
        {list.map(l => {
          const pct = Math.max(0, Math.min(100, Math.round(l.percentUsed)))
          const color = pct >= 90 ? 'error' : pct >= 70 ? 'warning' : 'success'
          return (
            <Box key={l.kind} flexDirection="column" gap="xs">
              <Text dimColor>
                {NAMES[l.kind] ?? l.kind}: {l.percentUsed}% verbraucht{resetText(l.resetsAt, now)}
              </Text>
              <Box
                width="100%"
                height={isTerminal ? 1 : 0.3}
                backgroundColor={isTerminal ? 'userMessageBackground' : 'promptBorder'}
              >
                <Box width={`${pct}%`} height={isTerminal ? 1 : 0.3} backgroundColor={color} />
              </Box>
            </Box>
          )
        })}
      </Box>
    )
  })
}
