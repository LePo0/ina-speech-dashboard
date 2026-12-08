import { expect, type Page, test } from '@playwright/test'

/** Les trois graphiques sont dessinés (un canvas ECharts chacun). */
async function expectChartsRendered(page: Page) {
  const cards = page.locator('section.card')
  await expect(cards).toHaveCount(3)
  for (const card of await cards.all()) {
    await expect(card.locator('canvas')).toBeVisible()
  }
}

function channelsInUrl(page: Page): string[] {
  return new URL(page.url()).searchParams.getAll('channels')
}

test('affiche les trois graphiques avec les filtres par défaut', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Temps de parole des femmes à la télévision',
  )
  await expectChartsRendered(page)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'TF1' })).toBeChecked()
})

test('un filtre modifie l’URL et le bouton précédent l’annule', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Radio' }).check()

  await expect(page).toHaveURL(/media=radio/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('à la radio')
  await expectChartsRendered(page)

  await page.goBack()
  await expect(page).not.toHaveURL(/media=radio/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('à la télévision')
})

test('un lien partagé restaure la vue', async ({ page }) => {
  await page.goto('/?media=radio&year=2005&year_from=2000&year_to=2010&granularity=month&channels=rtl')

  await expect(page.getByRole('radio', { name: 'Radio' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Par mois' })).toBeChecked()
  await expect(page.getByRole('heading', { name: /Évolution par mois \(2000-\s*2010\)/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Classement des chaînes en 2005' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'RTL', exact: true })).toBeChecked()
  await expectChartsRendered(page)
})

test('un clic sur une barre du classement ajoute la chaîne aux courbes', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('section.card').nth(1).locator('canvas')).toBeVisible()
  expect(channelsInUrl(page)).toEqual([])

  // Canvas : pas d'élément DOM par barre. On balaie la ligne de la première barre (sous la
  // légende) de gauche à droite ; un clic dans le vide est sans effet. Le tout est réessayé
  // tant que l'animation d'entrée des barres n'est pas finie.
  const canvas = page.locator('section.card').nth(1).locator('canvas')
  await canvas.scrollIntoViewIfNeeded()
  await expect(async () => {
    const box = await canvas.boundingBox()
    if (!box) throw new Error('canvas du classement introuvable')
    for (let x = 0.1; x < 0.9 && channelsInUrl(page).length === 0; x += 0.05) {
      await page.mouse.click(box.x + box.width * x, box.y + 40)
    }
    expect(channelsInUrl(page)).not.toHaveLength(0)
  }).toPass({ timeout: 10_000 })

  // Défauts TV (tf1, france-2) + la première chaîne du classement.
  await expect.poll(() => channelsInUrl(page)).toHaveLength(3)
  expect(channelsInUrl(page).slice(0, 2)).toEqual(['tf1', 'france-2'])
})

test('exporte le classement en CSV', async ({ page }) => {
  await page.goto('/')
  const ranking = page.locator('section.card').nth(1)
  await expect(ranking.locator('canvas')).toBeVisible()

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    ranking.getByRole('button', { name: /CSV/ }).click(),
  ])
  expect(download.suggestedFilename()).toBe('classement-tv-2018.csv')

  const path = await download.path()
  const { readFile } = await import('node:fs/promises')
  const content = await readFile(path, 'utf-8')
  expect(content.startsWith('﻿rank,channel_id,channel_name,')).toBe(true)
  expect(content.split('\r\n').length).toBeGreaterThan(10)
})

test('affiche une erreur et permet de réessayer si l’API échoue', async ({ page }) => {
  // Deux échecs : TanStack Query réessaie une fois (retry: 1, main.tsx) avant d'afficher l'erreur.
  let failures = 2
  await page.route('**/api/v1/ranking?*', (route) =>
    failures-- > 0
      ? route.fulfill({ status: 500, json: { detail: 'panne simulée' } })
      : route.fallback(),
  )

  await page.goto('/')
  const ranking = page.locator('section.card').nth(1)
  await expect(ranking.getByRole('alert')).toContainText('panne simulée')

  await ranking.getByRole('button', { name: 'Réessayer' }).click()
  await expect(ranking.locator('canvas')).toBeVisible()
  await expect(ranking.getByRole('alert')).toHaveCount(0)
})
