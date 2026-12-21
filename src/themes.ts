export type Theme = {
  id: 'A' | 'B' | 'C' | 'E'
  name: string
  sky: [string, string]
  hills: string[]
  grass: string[]
  weather: 'straw' | 'sakura' | 'cedar'
  flap: number
}
export const themes: Theme[] = [
  {
    id: 'E',
    name: 'Windward coast',
    sky: ['#7e97aa', '#d1cfbf'],
    hills: ['#a4acaf','#608399','#344c5c'],
    grass: ['#413a2b','#854f35','#a97448','#d99151','#fae0a6'],
    weather:'cedar',
    flap:1,
  },
  {
    id: 'A',
    name: 'Golden terraces',
    sky: ['#389ec2', '#ffe8ad'],
    hills: ['#8ea6b1', '#616f91', '#31586a'],
    grass: ['#804031', '#be5e28', '#df8b26', '#ffbe3f', '#ffe583'],
    weather: 'straw',
    flap: 1,
  },
  {
    id: 'B',
    name: 'Blossom bend',
    sky: ['#5793c7', '#ffe3d0'],
    hills: ['#b5b5ce', '#867f9f', '#47647e'],
    grass: ['#244853', '#427264', '#79a851', '#aec956', '#ffdf79'],
    weather: 'sakura',
    flap: 1,
  },
  {
    id: 'C',
    name: 'Cedar shrine',
    sky: ['#54a9ab', '#fff3bd'],
    hills: ['#9fbdaa', '#658f83', '#305e64'],
    grass: ['#20443b', '#387059', '#719b42', '#b7c83d', '#ffe277'],
    weather: 'cedar',
    flap: 1,
  },
]
export const themeAt = (id: string | null) => themes.find((t) => t.id === id) ?? themes[0]
