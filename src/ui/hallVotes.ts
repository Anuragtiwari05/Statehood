import { create } from 'zustand'

/** The vote that is being counted now. The 3D hall shows it too. */
export const useVotes = create<{ votes: boolean[] | null; shown: number; title: string }>(() => ({ votes: null, shown: 0, title: '' }))
