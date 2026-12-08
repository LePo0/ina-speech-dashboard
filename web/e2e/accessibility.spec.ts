import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/** Attend que les trois graphiques soient dessinés (fin des chargements). */
async function waitForCharts(page: Page) {
  for (const card of await page.locator('section.card').all()) {
    await expect(card.locator('canvas')).toBeVisible()
  }
}

/** Audit axe-core, règles WCAG 2.1 niveaux A et AA ; renvoie les violations lisibles. */
async function wcagViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  return results.violations.map((v) => `${v.id} (${v.nodes.length}) : ${v.help}`)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`aucune violation WCAG 2.1 AA détectée par axe, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('/')
    await waitForCharts(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)

    // Tableaux de données ouverts : leur contenu est audité aussi.
    for (const summary of await page.getByText('Voir les données en tableau').all()) {
      await summary.click()
    }
    expect(await wcagViolations(page)).toEqual([])
  })
}

test('le choix du thème est mémorisé', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const toggle = page.getByRole('button', { name: 'Thème sombre' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')

  await toggle.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await waitForCharts(page)
})

test('chaque graphique a son tableau de données', async ({ page }) => {
  await page.goto('/')
  const ranking = page.locator('section.card').nth(1)
  await ranking.getByText('Voir les données en tableau').click()

  const table = ranking.getByRole('table')
  await expect(table.getByRole('columnheader', { name: 'Part des femmes' })).toBeVisible()
  expect(await table.locator('tbody tr').count()).toBeGreaterThan(10)
})

test('le lien d’évitement mène aux graphiques au clavier', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Aller aux graphiques' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#graphiques')).toBeFocused()
})
