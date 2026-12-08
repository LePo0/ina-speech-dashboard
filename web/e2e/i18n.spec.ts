import { expect, test } from '@playwright/test'

test('un lien ?lang=en affiche l’interface en anglais', async ({ page }) => {
  await page.goto('/?lang=en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page).toHaveTitle("Women's speaking time on French TV and radio")
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    "Women's speaking time on French television",
  )
  await expect(page.getByRole('heading', { name: 'Channel ranking in 2018' })).toBeVisible()
  await expect(page.locator('section.card').nth(1).locator('canvas')).toBeVisible()
})

test('changer de langue garde les filtres, changer de filtre garde la langue', async ({ page }) => {
  await page.goto('/?media=radio')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page).toHaveURL(/media=radio/)
  await expect(page).toHaveURL(/lang=en/)
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('radio', { name: 'By month' }).check()
  await expect(page).toHaveURL(/granularity=month/)
  await expect(page).toHaveURL(/lang=en/)

  await page.getByRole('button', { name: 'Français' }).click()
  await expect(page).not.toHaveURL(/lang=/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByRole('radio', { name: 'Par mois' })).toBeChecked()
})
