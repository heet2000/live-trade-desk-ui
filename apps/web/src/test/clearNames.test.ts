import { CLEAR_WORDS } from '@desk/config/clear-names'
import { expect, it } from 'vitest'

const clear = (name: string) => new RegExp(CLEAR_WORDS, 'u').test(name)

it('finds a cryptic word or a lone letter inside a longer name', () => {
  const names = ['setQ', 'rMultiple', 'orderMsg', 'tmpPrice', 'saveCfgFile', 'prevClose', 'res2']
  expect(names.filter(clear)).toEqual([])
})

it('lets clear names pass, also those that only contain the letters of a cryptic word', () => {
  const names = [
    'setChosen',
    'riskMultiple',
    'xScale',
    'pointX',
    'PLAN_B',
    'id',
    'response',
    'resume',
    'current',
  ]
  expect(names.filter((name) => !clear(name))).toEqual([])
})
