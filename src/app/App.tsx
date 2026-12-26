import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Game } from '@/pages/Game'
import { History } from '@/pages/History'
import { Landing } from '@/pages/Landing'
import { Menu } from '@/pages/Menu'
import { Room } from '@/pages/Room'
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
          <Route path="/" element={<Landing />} />
          <Route path="/play" element={<Menu />} />
          <Route path="/play/new" element={<Setup key="two" />} />
          <Route path="/play/new/computer" element={<Setup key="computer" kind="computer" />} />
          <Route path="/online" element={<Setup key="online" kind="online" />} />
          <Route path="/online/:code" element={<Room />} />
          <Route path="/play/game" element={<Game />} />
          <Route path="/puzzle" element={<Puzzle />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<Replay />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
