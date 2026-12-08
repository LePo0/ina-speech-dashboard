// Couleurs des deux thèmes, partagées par le CSS (variables posées sur <html>) et ECharts.
// Contrastes vérifiés (WCAG 2.1) : texte ≥ 4,5:1 ; barres, courbes et bordures de contrôles
// ≥ 3:1 sur le fond des cartes. Public et privé se distinguent aussi par des hachures.

export type ThemeName = 'light' | 'dark'

export interface Palette {
  bg: string
  card: string
  text: string
  muted: string
  border: string
  /** Bordure des contrôles (select, boutons) : 3:1 minimum, contrairement à `border` */
  control: string
  accent: string
  error: string
  grid: string
  public: string
  private: string
  /** Couleurs des courbes, dans l'ordre des chaînes comparées (5 au plus) */
  series: string[]
}

export const PALETTES: Record<ThemeName, Palette> = {
  light: {
    bg: '#f6f7f9',
    card: '#ffffff',
    text: '#1d2330',
    muted: '#5f6b7a',
    border: '#dde2e8',
    control: '#8a94a3',
    accent: '#4b3fd1',
    error: '#b42318',
    grid: '#e6e9ee',
    public: '#4b3fd1',
    private: '#7b8594',
    series: ['#4b3fd1', '#c2410c', '#0f766e', '#be185d', '#4d7c0f'],
  },
  dark: {
    bg: '#10141b',
    card: '#1a202b',
    text: '#e6e9ef',
    muted: '#a4aebc',
    border: '#2f3747',
    control: '#6b7586',
    accent: '#a49dff',
    error: '#ff8f85',
    grid: '#2f3747',
    public: '#a49dff',
    private: '#6f7a8b',
    series: ['#a49dff', '#fb923c', '#2dd4bf', '#f472b6', '#a3e635'],
  },
}
