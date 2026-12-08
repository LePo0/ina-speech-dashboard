import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { ChartState } from './ChartState'

afterEach(cleanup)

type QueryFn = () => Promise<number[]>

function Harness({ queryFn, enabled = true }: { queryFn: QueryFn; enabled?: boolean }) {
  const query = useQuery({ queryKey: ['test'], queryFn, enabled, retry: false })
  return (
    <ChartState query={query} idleMessage="Choisissez une chaîne.">
      {(data) => <p>{data.length} valeurs</p>}
    </ChartState>
  )
}

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('ChartState', () => {
  it('affiche le chargement puis les données', async () => {
    renderWithClient(<Harness queryFn={() => Promise.resolve([1, 2, 3])} />)
    expect(screen.getByRole('status').textContent).toContain('Chargement')
    expect(await screen.findByText('3 valeurs')).toBeTruthy()
  })

  it('affiche « aucune donnée » pour une liste vide', async () => {
    renderWithClient(<Harness queryFn={() => Promise.resolve([])} />)
    expect(await screen.findByText('Aucune donnée pour ces filtres.')).toBeTruthy()
  })

  it('affiche l’erreur et un bouton pour réessayer', async () => {
    renderWithClient(<Harness queryFn={() => Promise.reject(new Error('API injoignable'))} />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('API injoignable')
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('affiche le message d’attente si la requête est désactivée', () => {
    renderWithClient(<Harness queryFn={() => Promise.resolve([1])} enabled={false} />)
    expect(screen.getByText('Choisissez une chaîne.')).toBeTruthy()
  })
})

describe('ChartState en anglais', () => {
  it('suit le paramètre lang de l’URL', async () => {
    window.history.replaceState(null, '', '/?lang=en')
    renderWithClient(<Harness queryFn={() => Promise.reject(new Error('boom'))} />)
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Could not load data: boom')
    window.history.replaceState(null, '', '/')
  })
})
