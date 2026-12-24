import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Game } from '@/pages/Game'
import { History } from '@/pages/History'
import { Menu } from '@/pages/Menu'
import { Puzzle } from '@/pages/Puzzle'
import { Replay } from '@/pages/Replay'
import { Settings } from '@/pages/Settings'
import { Setup } from '@/pages/Setup'
import { Stage } from '@/pages/Stage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Stage />}>
          <Route path="/play" element={<Menu />} />
          <Route path="/play/new" element={<Setup key="two" />} />
          <Route path="/play/new/computer" element={<Setup key="computer" computer />} />
          <Route path="/play/game" element={<Game />} />
          <Route path="/puzzle" element={<Puzzle />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<Replay />} />
          <Route path="/settings" element={<Settings />} />
          {/* the landing page takes "/" in phase 8 */}
          <Route path="*" element={<Navigate to="/play" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
