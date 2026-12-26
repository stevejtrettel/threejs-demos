// sRGB swatches. A palette names roles rather than assigning the same
// RGB values to a light print, a dark projection and a shaded 3D object.
export type Palette = {
  stops: [string, string, string]
  ink: string
  edge: string
  curve: string
  probe: string
  accent: string
}

export const palettes = {
  Lagoon: {
    light: {
      stops: ['#143882', '#1ca7a8', '#8ae4c5'],
      ink: '#022e41',
      edge: '#0e4656',
      curve: '#ff5116',
      probe: '#8a36cb',
      accent: '#046e69',
    },
    dark: {
      stops: ['#25559a', '#0cb6b8', '#99f8cf'],
      ink: '#a4ede5',
      edge: '#57b6b1',
      curve: '#ff6529',
      probe: '#f6b4ff',
      accent: '#80dacf',
    },
  },
  Iris: {
    light: {
      stops: ['#452184', '#695dd3', '#8ad1ed'],
      ink: '#201150',
      edge: '#36236d',
      curve: '#ff981c',
      probe: '#039681',
      accent: '#58429e',
    },
    dark: {
      stops: ['#732fad', '#5664ec', '#85efef'],
      ink: '#d1bcff',
      edge: '#afa1fc',
      curve: '#ffb423',
      probe: '#fe8dc7',
      accent: '#beb3ff',
    },
  },
  Ember: {
    light: {
      stops: ['#76194a', '#db5041', '#ffb752'],
      ink: '#511836',
      edge: '#681933',
      curve: '#063e52',
      probe: '#5c24ac',
      accent: '#a13723',
    },
    dark: {
      stops: ['#941451', '#ed4e29', '#ffce61'],
      ink: '#ffcea6',
      edge: '#ff9865',
      curve: '#2af6ed',
      probe: '#e3c2ff',
      accent: '#ffab82',
    },
  },
  Porcelain: {
    light: {
      stops: ['#707c88', '#bbc2c2', '#efe9d7'],
      ink: '#324754',
      edge: '#414f58',
      curve: '#dc2728',
      probe: '#024bba',
      accent: '#903038',
    },
    dark: {
      stops: ['#465574', '#c1c3c4', '#fff2d6'],
      ink: '#29374b',
      edge: '#d1ba97',
      curve: '#ff4027',
      probe: '#4beaff',
      accent: '#ffa18f',
    },
  },
} satisfies Record<string, Record<'light' | 'dark', Palette>>

export type PaletteName = keyof typeof palettes
export type Finish = 'satin' | 'enamel' | 'metal' | 'matcap'
